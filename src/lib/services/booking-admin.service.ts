import fs from "fs/promises";
import { differenceInDays } from "date-fns";
import { prisma } from "@/lib/db";
import { getAgencySettings } from "@/lib/brand-context";
import type { Prisma } from "@prisma/client";
import { formatPublicRef, parsePublicRef } from "@/lib/booking-ref";
import { getAirlineLogoUrl, resolveAirlineIata } from "@/lib/airline-logo";
import { canonicalizeAirlineName, upsertAirlineProfile } from "./airline.service";
import {
  calculateFlightGst,
  calculateFlightInvoiceTotal,
  FLIGHT_SERVICE_HSN,
  HOTEL_SERVICE_HSN,
  VISA_SERVICE_HSN,
  ACTIVITY_SERVICE_HSN,
  getStateCodeFromGstin,
} from "@/lib/gst-calculator";
import { applyCardGatewayCharge } from "@/lib/payment-gateway";
import type { FlightPassenger, FlightSegment, HotelGuest } from "@/types/booking";
import { sumPassengerAncillaryCharges } from "@/lib/flight-fare-breakup";
import { normalizeFlightSegments } from "@/lib/flight-datetime";
import { normalizeHotelRooms, totalsFromHotelRooms } from "@/lib/hotel-rooms";
import { logActivity } from "./activity.service";
import { generateBookingDocuments } from "./document.service";
import { recordBookingPayment } from "./booking-payment.service";
import { computeAmountDue, sumPaidPayments } from "@/lib/payment-utils";
import { flightFieldsWithDeparture, maybeSendImmediateCheckInAssistanceAlert } from "./checkin-assistance.service";
import { attachFlightTracking, cancelFlightWatchesForBooking } from "./flight-watch.service";
import { visaTrackingUpdateData } from "@/lib/visa-tracking";
import {
  sendVisaCaseUpdateWhatsApp,
  shouldSendVisaCaseWhatsApp,
} from "./whatsapp-notify.service";
import { fromDbAddonType, toDbAddonType } from "@/lib/flight-addon";
import { formatCompanyBillingName, formatCustomerName } from "@/lib/utils";
import {
  createBusinessCustomerFromBooking,
  updateExistingCustomerFromBooking,
  upsertCustomerFromBooking,
} from "./customer.service";
import type { CashCustomerSnapshot, CashBillTo } from "@/lib/cash-customer";
import { parseCashCustomerSnapshot } from "@/lib/cash-customer";
import { upsertHotelProfile } from "./hotel.service";
import { validateCashBillAmountAndPan } from "@/lib/cash-compliance";

import type { z } from "zod";
import type { adminBookingUpdateSchema } from "@/lib/validators/booking-admin";
import type { RecordBookingPaymentInput } from "@/lib/validators/payment";

type AdminBookingUpdateInput = z.infer<typeof adminBookingUpdateSchema>;

function buildCustomerSnapshot(
  input: NonNullable<AdminBookingUpdateInput["customer"]>,
  billTo: CashBillTo = "INDIVIDUAL"
): CashCustomerSnapshot {
  const isCompany = billTo === "COMPANY";
  return {
    name: isCompany
      ? formatCompanyBillingName(input.name)
      : formatCustomerName(input.title, input.name.trim()),
    phone: input.phone,
    email: input.email?.trim() || null,
    pan: input.pan?.trim().toUpperCase() || null,
    gstin: input.gstin?.trim() || null,
    address: input.address?.trim() || null,
    city: input.city?.trim() || null,
    state: input.state?.trim() || null,
    pincode: input.pincode?.trim() || null,
    billTo,
    contactPerson: input.contactPerson?.trim() || null,
  };
}

export type { AdminBookingUpdateInput };

export async function updateBookingAsAdmin(
  bookingId: string,
  input: AdminBookingUpdateInput,
  userId: string
) {
  const { getActiveDbBrand } = await import("@/lib/brand-context");
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, brandId: await getActiveDbBrand() },
    include: { flightBooking: true, hotelBooking: true, visaBooking: true, activityBooking: true, customer: true, payments: true },
  });
  if (!booking) throw new Error("Booking not found");

  const convertingToLedger = input.ledgerMode === "EXISTING" || input.ledgerMode === "NEW";
  if (booking.billingType === "CASH" && !convertingToLedger) {
    const nextAmount =
      input.totalAmount !== undefined ? Number(input.totalAmount) : Number(booking.totalAmount);
    const existingSnap = parseCashCustomerSnapshot(booking.metadata);
    const nextPan = input.customer?.pan ?? existingSnap?.pan;
    const cashError = validateCashBillAmountAndPan({
      billingType: "CASH",
      totalAmount: nextAmount,
      pan: nextPan,
    });
    if (cashError) throw new Error(cashError);
  }

  const bookingData: Record<string, unknown> = {
    lastEditedAt: new Date(),
    lastEditedById: userId,
  };
  if (input.pnr !== undefined) bookingData.pnr = input.pnr || null;
  if (input.internalNotes !== undefined) bookingData.internalNotes = input.internalNotes;

  if (input.customer) {
    const snapshot = buildCustomerSnapshot(input.customer);
    const customerUpdate = {
      name: snapshot.name,
      phone: snapshot.phone,
      email: snapshot.email || undefined,
      pan: snapshot.pan || undefined,
      gstin: snapshot.gstin || undefined,
      address: snapshot.address || undefined,
      city: snapshot.city || undefined,
      state: snapshot.state || undefined,
      pincode: snapshot.pincode || undefined,
    };

    if (input.ledgerMode === "EXISTING" || input.ledgerMode === "NEW") {
      if (booking.paymentStatus === "ON_CREDIT" && input.customerId !== booking.customerId) {
        throw new Error("Customer cannot be changed while this booking is on credit");
      }

      let nextCustomerId = booking.customerId;
      if (input.ledgerMode === "EXISTING") {
        if (!input.customerId) throw new Error("Select a customer");
        const selected = await prisma.customer.findFirst({
          where: { id: input.customerId, brandId: booking.brandId },
        });
        if (!selected) throw new Error("Selected customer not found");
        nextCustomerId = selected.id;
        await updateExistingCustomerFromBooking(nextCustomerId, customerUpdate);
      } else if (input.ledgerBillTo === "COMPANY") {
        const created = await createBusinessCustomerFromBooking({
          ...customerUpdate,
          name: input.customer.name.trim(),
          contactPerson: input.customerContactPerson,
        });
        nextCustomerId = created.id;
      } else {
        const created = await upsertCustomerFromBooking(customerUpdate);
        nextCustomerId = created.id;
      }

      bookingData.customerId = nextCustomerId;
      bookingData.billingType = "LEDGER";
      if (nextCustomerId !== booking.customerId) {
        await prisma.customerCreditTransaction.updateMany({
          where: { bookingId: booking.id },
          data: { customerId: nextCustomerId },
        });
      }
    } else if (booking.billingType === "CASH") {
      const existingMeta =
        booking.metadata && typeof booking.metadata === "object"
          ? (booking.metadata as Record<string, unknown>)
          : {};
      const existingSnap = parseCashCustomerSnapshot(booking.metadata);
      const billTo = existingSnap?.billTo || "INDIVIDUAL";
      bookingData.metadata = { ...existingMeta, cashCustomer: buildCustomerSnapshot(input.customer, billTo) };
    } else {
      await updateExistingCustomerFromBooking(booking.customerId, customerUpdate);
    }
  }

  const markablePaidStatuses = ["PENDING", "FAILED", "ON_CREDIT", "PARTIAL"];
  const markingPaid =
    input.paymentStatus === "PAID" && markablePaidStatuses.includes(booking.paymentStatus);
  if (input.paymentStatus === "PAID" && !markingPaid) {
    throw new Error("Only unpaid or partially paid bookings can be marked as paid");
  }

  const flightData: Record<string, unknown> = {};
  const hasFlightItineraryUpdate =
    input.airline !== undefined ||
    input.segments !== undefined ||
    input.passengers !== undefined ||
    input.tripType !== undefined ||
    input.cabinClass !== undefined ||
    input.fareType !== undefined ||
    input.addonType !== undefined;

  if (booking.flightBooking) {
    const agency = await getAgencySettings();
    const agencyHasGst = Boolean(agency?.gstin?.trim());
    const agencyStateCode = getStateCodeFromGstin(agency?.gstin);

    const airline = canonicalizeAirlineName(input.airline ?? booking.flightBooking.airline);
    const segments = (input.segments ?? booking.flightBooking.segments) as unknown as FlightSegment[];
    const passengers = (input.passengers ?? booking.flightBooking.passengers) as unknown as FlightPassenger[];
    const tripType = input.tripType ?? booking.flightBooking.tripType;
    const cabinClass = input.cabinClass ?? booking.flightBooking.cabinClass;
    const fareType = input.fareType ?? booking.flightBooking.fareType;
    const invoiceTaxType = input.invoiceTaxType ?? booking.flightBooking.invoiceTaxType;
    const buyerGstin =
      input.buyerGstin !== undefined
        ? input.buyerGstin?.toUpperCase() || null
        : booking.flightBooking.buyerGstin;
    const baseFare = input.baseFare ?? Number(booking.flightBooking.baseFare || 0);
    const serviceCharge = input.serviceCharge ?? Number(booking.flightBooking.serviceCharge || 0);
    const serviceChargeGstMode =
      input.serviceChargeGstMode ??
      booking.flightBooking.serviceChargeGstMode ??
      "EXTRA";
    const discountAmount = input.discountAmount ?? Number(booking.flightBooking.discountAmount || 0);

    let totalAmount = input.totalAmount;
    if (
      agencyHasGst &&
      (input.baseFare !== undefined ||
        input.serviceCharge !== undefined ||
        input.serviceChargeGstMode !== undefined ||
        input.discountAmount !== undefined ||
        input.invoiceTaxType !== undefined ||
        input.buyerGstin !== undefined ||
        input.passengers !== undefined)
    ) {
      const tax = calculateFlightGst({
        serviceCharge,
        serviceChargeGstMode,
        agencyStateCode,
        buyerGstin,
        buyerState: booking.flightBooking.buyerState ?? booking.customer.state,
        invoiceTaxType,
      });
      const addonFareSynced =
        tripType === "ADDON_SERVICES" &&
        (fromDbAddonType(booking.flightBooking.addonType) === "seat" ||
          fromDbAddonType(booking.flightBooking.addonType) === "food" ||
          input.addonType === "seat" ||
          input.addonType === "food");
      const ancillaryCharges = addonFareSynced ? 0 : sumPassengerAncillaryCharges(passengers);
      totalAmount = calculateFlightInvoiceTotal(
        baseFare + ancillaryCharges,
        serviceCharge,
        tax,
        discountAmount
      );
      const existingGateway = Number(booking.flightBooking.paymentGatewayCharge || 0);
      const gatewayApplied = applyCardGatewayCharge(
        totalAmount,
        input.paymentGatewayCharge && input.paymentGatewayCharge > 0 ? "Card" : existingGateway > 0 ? "Card" : null
      );
      totalAmount = gatewayApplied.totalAmount;
      flightData.paymentGatewayCharge = gatewayApplied.paymentGatewayCharge || null;
      flightData.cgstRate = tax.cgstRate;
      flightData.sgstRate = tax.sgstRate;
      flightData.igstRate = tax.igstRate;
      flightData.cgstAmount = tax.cgstAmount;
      flightData.sgstAmount = tax.sgstAmount;
      flightData.igstAmount = tax.igstAmount;
      flightData.buyerState = tax.buyerState;
      flightData.buyerStateCode = tax.buyerStateCode;
      flightData.placeOfSupply = tax.placeOfSupply;
      flightData.buyerGstin = buyerGstin;
      flightData.baseFare = baseFare;
      flightData.serviceCharge = serviceCharge;
      flightData.serviceChargeGstMode = serviceChargeGstMode;
      flightData.discountAmount = discountAmount || null;
      flightData.invoiceTaxType = invoiceTaxType;
      flightData.hsnSac = FLIGHT_SERVICE_HSN;
    } else {
      if (input.baseFare !== undefined) flightData.baseFare = input.baseFare;
      if (input.serviceCharge !== undefined) flightData.serviceCharge = input.serviceCharge;
      if (input.serviceChargeGstMode !== undefined) {
        flightData.serviceChargeGstMode = input.serviceChargeGstMode;
      }
      if (input.discountAmount !== undefined) flightData.discountAmount = input.discountAmount;
      if (input.invoiceTaxType !== undefined) flightData.invoiceTaxType = input.invoiceTaxType;
      if (input.buyerGstin !== undefined) flightData.buyerGstin = input.buyerGstin?.toUpperCase() || null;
    }

    if (totalAmount !== undefined) bookingData.totalAmount = totalAmount;

    if (input.invoiceNarration !== undefined) flightData.invoiceNarration = input.invoiceNarration;
    if (input.showPassengerName !== undefined) flightData.showPassengerName = input.showPassengerName;
    if (input.showTravelDate !== undefined) flightData.showTravelDate = input.showTravelDate;
    if (input.showJourneyTiming !== undefined) flightData.showJourneyTiming = input.showJourneyTiming;
    if (input.combineInvoicePassengers !== undefined) {
      flightData.combineInvoicePassengers = input.combineInvoicePassengers;
    }
    if (input.msmeNumber !== undefined) flightData.msmeNumber = input.msmeNumber || null;
    if (input.cancellationPolicy !== undefined) flightData.cancellationPolicy = input.cancellationPolicy || null;
    if (input.includeCancellationPolicy !== undefined) {
      flightData.includeCancellationPolicy = input.includeCancellationPolicy;
    }
    if (input.freqFlyerUpdatedToAirline !== undefined) {
      flightData.freqFlyerUpdatedToAirline = input.freqFlyerUpdatedToAirline;
    }
    if (input.specialAssistanceUpdatedToAirline !== undefined) {
      flightData.specialAssistanceUpdatedToAirline = input.specialAssistanceUpdatedToAirline;
    }
    if (input.showEticket !== undefined) flightData.showEticket = input.showEticket;
    if (input.checkInAssistance !== undefined) flightData.checkInAssistance = input.checkInAssistance;
    if (input.secondaryPnr !== undefined) flightData.secondaryPnr = input.secondaryPnr || null;
    if (input.addonType !== undefined) flightData.addonType = toDbAddonType(input.addonType);
    if (input.addonCustomLabel !== undefined) flightData.addonCustomLabel = input.addonCustomLabel || null;
    if (input.addonCustomValue !== undefined) flightData.addonCustomValue = input.addonCustomValue || null;
    if (input.fareType !== undefined) flightData.fareType = input.fareType;

    if (hasFlightItineraryUpdate) {
      const normalizedSegments = normalizeFlightSegments(segments.map((s) => ({ ...s, airline })));
      const airlineLogoUrl = getAirlineLogoUrl(airline) || undefined;
      Object.assign(
        flightData,
        flightFieldsWithDeparture({
          airline,
          airlineLogoUrl,
          segments: normalizedSegments,
          passengers,
          tripType,
          cabinClass,
          fareType,
          secondaryPnr: input.secondaryPnr ?? booking.flightBooking.secondaryPnr,
          showEticket: input.showEticket ?? booking.flightBooking.showEticket,
          showPassengerName: input.showPassengerName ?? booking.flightBooking.showPassengerName,
          showTravelDate: input.showTravelDate ?? booking.flightBooking.showTravelDate,
          showJourneyTiming: input.showJourneyTiming ?? booking.flightBooking.showJourneyTiming,
          combineInvoicePassengers:
            input.combineInvoicePassengers ?? booking.flightBooking.combineInvoicePassengers,
          checkInAssistance: input.checkInAssistance ?? booking.flightBooking.checkInAssistance,
        })
      );
    }
  }

  let notifyVisaCase = false;
  if (booking.visaBooking) {
    const visaData: Record<string, unknown> = {};
    const previousVisaTracking = {
      trackingEnabled: booking.visaBooking.trackingEnabled,
      caseStatus: booking.visaBooking.caseStatus,
    };
    const agency = await getAgencySettings();
    const agencyHasGst = Boolean(agency?.gstin?.trim());
    const agencyStateCode = getStateCodeFromGstin(agency?.gstin);
    const invoiceTaxType = input.invoiceTaxType ?? booking.visaBooking.invoiceTaxType;
    const buyerGstin =
      input.buyerGstin !== undefined
        ? input.buyerGstin?.toUpperCase() || null
        : booking.visaBooking.buyerGstin;
    const baseFare = input.baseFare ?? Number(booking.visaBooking.baseFare || 0);
    const serviceCharge = input.serviceCharge ?? Number(booking.visaBooking.serviceCharge || 0);
    const serviceChargeGstMode =
      input.serviceChargeGstMode ?? booking.visaBooking.serviceChargeGstMode ?? "EXTRA";
    const discountAmount = input.discountAmount ?? Number(booking.visaBooking.discountAmount || 0);

    if (
      agencyHasGst &&
      (input.baseFare !== undefined ||
        input.serviceCharge !== undefined ||
        input.serviceChargeGstMode !== undefined ||
        input.discountAmount !== undefined ||
        input.invoiceTaxType !== undefined ||
        input.buyerGstin !== undefined)
    ) {
      const tax = calculateFlightGst({
        serviceCharge,
        serviceChargeGstMode,
        agencyStateCode,
        buyerGstin,
        buyerState: booking.visaBooking.buyerState ?? booking.customer.state,
        invoiceTaxType,
      });
      bookingData.totalAmount = calculateFlightInvoiceTotal(
        baseFare,
        serviceCharge,
        tax,
        discountAmount
      );
      visaData.serviceChargeGstMode = serviceChargeGstMode;
      visaData.cgstRate = tax.cgstRate;
      visaData.sgstRate = tax.sgstRate;
      visaData.igstRate = tax.igstRate;
      visaData.cgstAmount = tax.cgstAmount;
      visaData.sgstAmount = tax.sgstAmount;
      visaData.igstAmount = tax.igstAmount;
      visaData.buyerState = tax.buyerState;
      visaData.buyerStateCode = tax.buyerStateCode;
      visaData.placeOfSupply = tax.placeOfSupply;
      visaData.buyerGstin = buyerGstin;
      visaData.baseFare = baseFare;
      visaData.serviceCharge = serviceCharge;
      visaData.discountAmount = discountAmount || null;
      visaData.invoiceTaxType = invoiceTaxType;
      visaData.hsnSac = VISA_SERVICE_HSN;
    } else {
      if (input.baseFare !== undefined) visaData.baseFare = input.baseFare;
      if (input.serviceCharge !== undefined) visaData.serviceCharge = input.serviceCharge;
      if (input.discountAmount !== undefined) visaData.discountAmount = input.discountAmount;
      if (input.invoiceTaxType !== undefined) visaData.invoiceTaxType = input.invoiceTaxType;
      if (input.buyerGstin !== undefined) visaData.buyerGstin = input.buyerGstin?.toUpperCase() || null;
    }

    if (input.invoiceNarration !== undefined) visaData.invoiceNarration = input.invoiceNarration || null;
    if (input.msmeNumber !== undefined) visaData.msmeNumber = input.msmeNumber || null;
    if (input.destinationCountry !== undefined) visaData.destinationCountry = input.destinationCountry;
    if (input.visaType !== undefined) visaData.visaType = input.visaType;
    if (input.entryType !== undefined) visaData.entryType = input.entryType;
    if (input.processingType !== undefined) visaData.processingType = input.processingType;
    if (input.nationality !== undefined) visaData.nationality = input.nationality || "Indian";
    if (input.applicationRef !== undefined) {
      visaData.applicationRef = input.applicationRef || null;
      bookingData.pnr = input.applicationRef || input.visaNumber || booking.pnr;
    }
    if (input.visaNumber !== undefined) visaData.visaNumber = input.visaNumber || null;
    if (input.travelFrom !== undefined) visaData.travelFrom = input.travelFrom ? new Date(input.travelFrom) : null;
    if (input.travelTo !== undefined) visaData.travelTo = input.travelTo ? new Date(input.travelTo) : null;
    if (input.appointmentDate !== undefined) {
      visaData.appointmentDate = input.appointmentDate ? new Date(input.appointmentDate) : null;
    }
    if (input.stayDuration !== undefined) visaData.stayDuration = input.stayDuration || null;
    if (input.remarks !== undefined) visaData.remarks = input.remarks || null;
    if (input.applicants !== undefined) visaData.applicants = input.applicants;
    if (
      input.trackingEnabled !== undefined ||
      input.caseStatus !== undefined ||
      input.trackingNumber !== undefined ||
      input.trackingUrl !== undefined ||
      input.trackingNote !== undefined
    ) {
      Object.assign(
        visaData,
        visaTrackingUpdateData(booking.visaBooking, {
          trackingEnabled: input.trackingEnabled,
          caseStatus: input.caseStatus,
          trackingNumber: input.trackingNumber,
          trackingUrl: input.trackingUrl,
          trackingNote: input.trackingNote,
        })
      );
      notifyVisaCase = shouldSendVisaCaseWhatsApp(previousVisaTracking, {
        trackingEnabled: Boolean(visaData.trackingEnabled),
        caseStatus: String(visaData.caseStatus || previousVisaTracking.caseStatus),
      });
    }

    if (Object.keys(visaData).length) {
      await prisma.visaBooking.update({
        where: { bookingId },
        data: visaData,
      });
    }
  }

  if (booking.activityBooking) {
    const activityData: Record<string, unknown> = {};
    const agency = await getAgencySettings();
    const agencyHasGst = Boolean(agency?.gstin?.trim());
    const agencyStateCode = getStateCodeFromGstin(agency?.gstin);
    const invoiceTaxType = input.invoiceTaxType ?? booking.activityBooking.invoiceTaxType;
    const buyerGstin =
      input.buyerGstin !== undefined
        ? input.buyerGstin?.toUpperCase() || null
        : booking.activityBooking.buyerGstin;
    const baseFare = input.baseFare ?? Number(booking.activityBooking.baseFare || 0);
    const serviceCharge = input.serviceCharge ?? Number(booking.activityBooking.serviceCharge || 0);
    const serviceChargeGstMode =
      input.serviceChargeGstMode ?? booking.activityBooking.serviceChargeGstMode ?? "EXTRA";
    const discountAmount = input.discountAmount ?? Number(booking.activityBooking.discountAmount || 0);

    if (
      agencyHasGst &&
      (input.baseFare !== undefined ||
        input.serviceCharge !== undefined ||
        input.serviceChargeGstMode !== undefined ||
        input.discountAmount !== undefined ||
        input.invoiceTaxType !== undefined ||
        input.buyerGstin !== undefined)
    ) {
      const tax = calculateFlightGst({
        serviceCharge,
        serviceChargeGstMode,
        agencyStateCode,
        buyerGstin,
        buyerState: booking.activityBooking.buyerState ?? booking.customer.state,
        invoiceTaxType,
      });
      bookingData.totalAmount = calculateFlightInvoiceTotal(
        baseFare,
        serviceCharge,
        tax,
        discountAmount
      );
      activityData.serviceChargeGstMode = serviceChargeGstMode;
      activityData.cgstRate = tax.cgstRate;
      activityData.sgstRate = tax.sgstRate;
      activityData.igstRate = tax.igstRate;
      activityData.cgstAmount = tax.cgstAmount;
      activityData.sgstAmount = tax.sgstAmount;
      activityData.igstAmount = tax.igstAmount;
      activityData.buyerState = tax.buyerState;
      activityData.buyerStateCode = tax.buyerStateCode;
      activityData.placeOfSupply = tax.placeOfSupply;
      activityData.buyerGstin = buyerGstin;
      activityData.baseFare = baseFare;
      activityData.serviceCharge = serviceCharge;
      activityData.discountAmount = discountAmount || null;
      activityData.invoiceTaxType = invoiceTaxType;
      activityData.hsnSac = ACTIVITY_SERVICE_HSN;
    } else {
      if (input.baseFare !== undefined) activityData.baseFare = input.baseFare;
      if (input.serviceCharge !== undefined) activityData.serviceCharge = input.serviceCharge;
      if (input.discountAmount !== undefined) activityData.discountAmount = input.discountAmount;
      if (input.invoiceTaxType !== undefined) activityData.invoiceTaxType = input.invoiceTaxType;
      if (input.buyerGstin !== undefined) activityData.buyerGstin = input.buyerGstin?.toUpperCase() || null;
    }

    if (input.invoiceNarration !== undefined) activityData.invoiceNarration = input.invoiceNarration || null;
    if (input.msmeNumber !== undefined) activityData.msmeNumber = input.msmeNumber || null;
    if (input.activityName !== undefined) activityData.activityName = input.activityName;
    if (input.bookingReference !== undefined) {
      activityData.bookingReference = input.bookingReference || null;
      bookingData.pnr = input.bookingReference || booking.pnr;
      bookingData.supplierRef = input.bookingReference || booking.supplierRef;
    }
    if (input.guestTitle !== undefined) activityData.guestTitle = input.guestTitle || "Mr";
    if (input.guestName !== undefined) activityData.guestName = input.guestName;
    if (input.travelDate !== undefined) {
      activityData.travelDate = input.travelDate ? new Date(input.travelDate) : booking.activityBooking.travelDate;
    }
    if (input.transferType !== undefined) activityData.transferType = input.transferType || "Without Transfers";
    if (input.validTill !== undefined) activityData.validTill = input.validTill ? new Date(input.validTill) : null;
    if (input.duration !== undefined) activityData.duration = input.duration || null;
    if (input.timings !== undefined) activityData.timings = input.timings || null;
    if (input.venueAddress !== undefined) activityData.venueAddress = input.venueAddress || null;
    if (input.mapsUrl !== undefined) activityData.mapsUrl = input.mapsUrl || null;
    if (input.terms !== undefined) activityData.terms = input.terms || null;
    if (input.tickets !== undefined) activityData.tickets = input.tickets;

    if (Object.keys(activityData).length) {
      await prisma.activityBooking.update({
        where: { bookingId },
        data: activityData,
      });
    }
  }

  if (booking.hotelBooking) {
    const hotelData: Record<string, unknown> = {};
    const agency = await getAgencySettings();
    const agencyHasGst = Boolean(agency?.gstin?.trim());
    const agencyStateCode = getStateCodeFromGstin(agency?.gstin);
    const invoiceTaxType = input.invoiceTaxType ?? booking.hotelBooking.invoiceTaxType;
    const buyerGstin =
      input.buyerGstin !== undefined
        ? input.buyerGstin?.toUpperCase() || null
        : booking.hotelBooking.buyerGstin;
    const baseFare = input.baseFare ?? Number(booking.hotelBooking.baseFare || 0);
    const serviceCharge = input.serviceCharge ?? Number(booking.hotelBooking.serviceCharge || 0);
    const serviceChargeGstMode =
      input.serviceChargeGstMode ??
      booking.hotelBooking.serviceChargeGstMode ??
      "EXTRA";
    const discountAmount = input.discountAmount ?? Number(booking.hotelBooking.discountAmount || 0);

    if (
      agencyHasGst &&
      (input.baseFare !== undefined ||
        input.serviceCharge !== undefined ||
        input.serviceChargeGstMode !== undefined ||
        input.discountAmount !== undefined ||
        input.invoiceTaxType !== undefined ||
        input.buyerGstin !== undefined)
    ) {
      const tax = calculateFlightGst({
        serviceCharge,
        serviceChargeGstMode,
        agencyStateCode,
        buyerGstin,
        buyerState: booking.hotelBooking.buyerState ?? booking.customer.state,
        invoiceTaxType,
      });
      bookingData.totalAmount = calculateFlightInvoiceTotal(
        baseFare,
        serviceCharge,
        tax,
        discountAmount
      );
      hotelData.serviceChargeGstMode = serviceChargeGstMode;
      hotelData.cgstRate = tax.cgstRate;
      hotelData.sgstRate = tax.sgstRate;
      hotelData.igstRate = tax.igstRate;
      hotelData.cgstAmount = tax.cgstAmount;
      hotelData.sgstAmount = tax.sgstAmount;
      hotelData.igstAmount = tax.igstAmount;
      hotelData.buyerState = tax.buyerState;
      hotelData.buyerStateCode = tax.buyerStateCode;
      hotelData.placeOfSupply = tax.placeOfSupply;
      hotelData.buyerGstin = buyerGstin;
      hotelData.baseFare = baseFare;
      hotelData.serviceCharge = serviceCharge;
      hotelData.discountAmount = discountAmount || null;
      hotelData.invoiceTaxType = invoiceTaxType;
      hotelData.hsnSac = HOTEL_SERVICE_HSN;
    } else {
      if (input.baseFare !== undefined) hotelData.baseFare = input.baseFare;
      if (input.serviceCharge !== undefined) hotelData.serviceCharge = input.serviceCharge;
      if (input.discountAmount !== undefined) hotelData.discountAmount = input.discountAmount;
      if (input.invoiceTaxType !== undefined) hotelData.invoiceTaxType = input.invoiceTaxType;
      if (input.buyerGstin !== undefined) hotelData.buyerGstin = input.buyerGstin?.toUpperCase() || null;
    }

    if (input.invoiceNarration !== undefined) {
      hotelData.invoiceNarration = input.invoiceNarration || null;
    }
    if (input.msmeNumber !== undefined) {
      hotelData.msmeNumber = input.msmeNumber || null;
    }

    const hasHotelStayUpdate =
      input.propertyName !== undefined ||
      input.propertyAddress !== undefined ||
      input.checkIn !== undefined ||
      input.checkOut !== undefined ||
      input.roomType !== undefined ||
      input.guests !== undefined ||
      input.rooms !== undefined ||
      input.mealPlan !== undefined ||
      input.roomsCount !== undefined ||
      input.adultsCount !== undefined ||
      input.childrenCount !== undefined ||
      input.roomAmenities !== undefined ||
      input.inclusions !== undefined ||
      input.agentRemarks !== undefined ||
      input.extraServicesOpted !== undefined ||
      input.extraServicesNotes !== undefined ||
      input.extraServicesReservationsEmail !== undefined ||
      input.extraServicesNotifiedToHotel !== undefined ||
      input.confirmationNo !== undefined ||
      input.cancellationPolicy !== undefined ||
      input.includeCancellationPolicy !== undefined ||
      input.policies !== undefined ||
      input.city !== undefined ||
      input.country !== undefined ||
      input.propertyPhone !== undefined ||
      input.propertyEmail !== undefined ||
      input.checkInTime !== undefined ||
      input.checkOutTime !== undefined;

    if (hasHotelStayUpdate) {
      const propertyName = input.propertyName ?? booking.hotelBooking.propertyName;
      const propertyAddress = input.propertyAddress ?? booking.hotelBooking.propertyAddress;
      const city = input.city !== undefined ? input.city || null : booking.hotelBooking.city;
      const country =
        input.country !== undefined ? input.country || null : booking.hotelBooking.country;
      const propertyPhone =
        input.propertyPhone !== undefined ? input.propertyPhone || null : booking.hotelBooking.propertyPhone;
      const propertyEmail =
        input.propertyEmail !== undefined ? input.propertyEmail || null : booking.hotelBooking.propertyEmail;
      const checkInTime = input.checkInTime ?? booking.hotelBooking.checkInTime;
      const checkOutTime = input.checkOutTime ?? booking.hotelBooking.checkOutTime;
      const checkIn =
        input.checkIn !== undefined ? new Date(input.checkIn) : booking.hotelBooking.checkIn;
      const checkOut =
        input.checkOut !== undefined ? new Date(input.checkOut) : booking.hotelBooking.checkOut;
      const nights = Math.max(differenceInDays(checkOut, checkIn), 1);

      const hotelProfile = await upsertHotelProfile({
        name: propertyName,
        address: propertyAddress,
        city: city || undefined,
        country: country || undefined,
        phone: propertyPhone || undefined,
        email: propertyEmail || undefined,
        checkInTime,
        checkOutTime,
      });

      const rooms = normalizeHotelRooms({
        rooms: input.rooms ?? booking.hotelBooking.rooms,
        roomsCount: input.roomsCount ?? booking.hotelBooking.roomsCount,
        adultsCount: input.adultsCount ?? booking.hotelBooking.adultsCount,
        childrenCount: input.childrenCount ?? booking.hotelBooking.childrenCount,
        guests:
          (input.guests as HotelGuest[] | undefined) ??
          (booking.hotelBooking.guests as unknown as HotelGuest[]),
      });
      const roomTotals = totalsFromHotelRooms(rooms);

      hotelData.hotelProfileId = hotelProfile.id;
      hotelData.propertyName = propertyName;
      hotelData.propertyAddress = propertyAddress;
      hotelData.city = city;
      hotelData.country = country;
      hotelData.propertyPhone = propertyPhone;
      hotelData.propertyEmail = propertyEmail;
      hotelData.checkIn = checkIn;
      hotelData.checkOut = checkOut;
      hotelData.checkInTime = checkInTime || "02:00 PM";
      hotelData.checkOutTime = checkOutTime || "12:00 PM";
      hotelData.nights = nights;
      hotelData.roomType = input.roomType ?? booking.hotelBooking.roomType;
      hotelData.roomsCount = roomTotals.roomsCount;
      hotelData.mealPlan = input.mealPlan ?? booking.hotelBooking.mealPlan;
      hotelData.roomAmenities = input.roomAmenities ?? booking.hotelBooking.roomAmenities;
      hotelData.adultsCount = roomTotals.adultsCount;
      hotelData.childrenCount = roomTotals.childrenCount;
      hotelData.guests = roomTotals.guests;
      hotelData.rooms = rooms;
      hotelData.inclusions =
        input.inclusions !== undefined ? input.inclusions || null : booking.hotelBooking.inclusions;
      hotelData.cancellationPolicy =
        input.cancellationPolicy !== undefined
          ? input.cancellationPolicy || null
          : booking.hotelBooking.cancellationPolicy;
      hotelData.includeCancellationPolicy =
        input.includeCancellationPolicy ?? booking.hotelBooking.includeCancellationPolicy;
      hotelData.policies =
        input.policies !== undefined ? input.policies || null : booking.hotelBooking.policies;
      hotelData.agentRemarks =
        input.agentRemarks !== undefined
          ? input.agentRemarks || null
          : booking.hotelBooking.agentRemarks;
      const extraServicesOpted =
        input.extraServicesOpted ?? booking.hotelBooking.extraServicesOpted;
      hotelData.extraServicesOpted = extraServicesOpted;
      hotelData.extraServicesNotes = extraServicesOpted
        ? input.extraServicesNotes !== undefined
          ? input.extraServicesNotes || null
          : booking.hotelBooking.extraServicesNotes
        : null;
      hotelData.extraServicesReservationsEmail = extraServicesOpted
        ? input.extraServicesReservationsEmail !== undefined
          ? input.extraServicesReservationsEmail?.trim() || null
          : booking.hotelBooking.extraServicesReservationsEmail
        : null;
      // Never promote edit-time opt-in to create-time; clear if services turned off.
      if (!extraServicesOpted) {
        hotelData.extraServicesRequestedAtCreate = false;
        hotelData.extraServicesNotifiedToHotel = false;
        hotelData.extraServicesNotifiedAt = null;
      } else if (input.extraServicesNotifiedToHotel !== undefined) {
        hotelData.extraServicesNotifiedToHotel = input.extraServicesNotifiedToHotel;
        hotelData.extraServicesNotifiedAt = input.extraServicesNotifiedToHotel
          ? new Date()
          : null;
      }
      hotelData.confirmationNo =
        input.confirmationNo !== undefined
          ? input.confirmationNo || null
          : input.pnr !== undefined
            ? input.pnr || null
            : booking.hotelBooking.confirmationNo;
    }

    if (Object.keys(hotelData).length > 0) {
      await prisma.hotelBooking.update({
        where: { bookingId },
        data: hotelData,
      });
    }
  }

  if (input.totalAmount !== undefined && bookingData.totalAmount === undefined) {
    bookingData.totalAmount = input.totalAmount;
  }

  await prisma.booking.update({
    where: { id: bookingId },
    data: bookingData,
  });

  if (booking.flightBooking && Object.keys(flightData).length > 0) {
    await prisma.flightBooking.update({
      where: { bookingId },
      data: flightData,
    });
    const airlineName =
      typeof flightData.airline === "string"
        ? flightData.airline
        : booking.flightBooking.airline;
    if (airlineName) {
      await upsertAirlineProfile({
        name: airlineName,
        iataCode: resolveAirlineIata(airlineName) || undefined,
        logoUrl:
          typeof flightData.airlineLogoUrl === "string"
            ? flightData.airlineLogoUrl
            : booking.flightBooking.airlineLogoUrl || undefined,
      });
    }
  }

  if (markingPaid) {
    const totalAmount =
      input.totalAmount !== undefined
        ? input.totalAmount
        : bookingData.totalAmount !== undefined
          ? Number(bookingData.totalAmount)
          : Number(booking.totalAmount);
    const amountDue = computeAmountDue(totalAmount, sumPaidPayments(booking.payments));
    if (amountDue > 0) {
      await recordBookingPayment(
        bookingId,
        {
          amount: amountDue,
          method: input.paymentMethod!.trim() as RecordBookingPaymentInput["method"],
          note: "Marked as paid from booking edit",
        },
        userId
      );
    }
  }

  await logActivity({
    bookingId,
    userId,
    action: "BOOKING_EDITED",
    details: { ...input } as Prisma.InputJsonValue,
  });

  if (input.regenerateDocuments !== false) {
    await generateBookingDocuments(bookingId, userId);
  }

  if (notifyVisaCase) {
    try {
      await sendVisaCaseUpdateWhatsApp(bookingId);
    } catch (error) {
      console.error("Visa case WhatsApp failed", booking.publicRef, error);
    }
  }

  if (booking.flightBooking && input.checkInAssistance) {
    await maybeSendImmediateCheckInAssistanceAlert(bookingId);
  }

  if (booking.flightBooking) {
    await attachFlightTracking(bookingId, userId);
  }

  if (booking.hotelBooking) {
    const nowOpted =
      input.extraServicesOpted !== undefined
        ? input.extraServicesOpted
        : booking.hotelBooking.extraServicesOpted;
    const nowReservationsEmail =
      input.extraServicesReservationsEmail !== undefined
        ? input.extraServicesReservationsEmail || ""
        : booking.hotelBooking.extraServicesReservationsEmail || "";
    if (nowOpted && !nowReservationsEmail.trim()) {
      throw new Error("Reservations email is required when Extra Services is Yes");
    }
    // Extra-services hotel email is sent only after hotel supplier confirmation (confirm dialog),
    // not on create/edit. Use Within 48 hrs → Email hotel to resend.
  }

  return prisma.booking.findUnique({
    where: { id: bookingId },
    include: { customer: true, flightBooking: true, hotelBooking: true, visaBooking: true, activityBooking: true, documents: true },
  });
}

export async function deleteBookingWithRenumber(bookingId: string, userId: string) {
  const { getActiveDbBrand } = await import("@/lib/brand-context");
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, brandId: await getActiveDbBrand() },
    include: { documents: true, customer: true },
  });
  if (!booking) throw new Error("Booking not found");

  await cancelFlightWatchesForBooking(bookingId);

  let serialYear = booking.serialYear;
  let serialNumber = booking.serialNumber;
  if (serialYear == null || serialNumber == null) {
    const parsed = parsePublicRef(booking.publicRef);
    if (!parsed) throw new Error("Cannot parse booking serial from public ref");
    serialYear = parsed.year;
    serialNumber = parsed.serialNumber;
    await prisma.booking.update({
      where: { id: bookingId },
      data: { serialYear, serialNumber },
    });
  }

  const deletedRef = booking.publicRef;

  // Remove PDF files from disk
  for (const doc of booking.documents) {
    try {
      await fs.unlink(doc.storagePath);
    } catch {
      // file may already be missing
    }
  }

  const renumberedIds: string[] = [];

  await prisma.$transaction(async (tx) => {
    // Reverse credit if booking was on credit
    if (booking.paymentStatus === "ON_CREDIT") {
      const customer = await tx.customer.findUnique({ where: { id: booking.customerId } });
      if (customer) {
        const amount = Number(booking.totalAmount);
        const balanceAfter = Math.round((Number(customer.creditBalance) - amount) * 100) / 100;
        await tx.customer.update({
          where: { id: booking.customerId },
          data: { creditBalance: Math.max(0, balanceAfter) },
        });
        await tx.customerCreditTransaction.create({
          data: {
            customerId: booking.customerId,
            bookingId: booking.id,
            type: "REFUND",
            amount,
            balanceAfter: Math.max(0, balanceAfter),
            note: `Booking ${deletedRef} deleted`,
            createdById: userId,
          },
        });
      }
    }

    await tx.booking.delete({ where: { id: bookingId } });

    const later = await tx.booking.findMany({
      where: { serialYear, serialNumber: { gt: serialNumber } },
      orderBy: { serialNumber: "asc" },
      include: { documents: true },
    });

    for (const b of later) {
      const newNum = b.serialNumber! - 1;
      const newRef = formatPublicRef(serialYear, newNum);
      await tx.booking.update({
        where: { id: b.id },
        data: { serialNumber: newNum, publicRef: newRef },
      });
      renumberedIds.push(b.id);
    }

    // Keep serial counter aligned with highest remaining booking for this brand+year
    const maxRemaining = await tx.booking.aggregate({
      where: { brandId: booking.brandId, serialYear },
      _max: { serialNumber: true },
    });
    const lastNumber = maxRemaining._max.serialNumber ?? 0;
    await tx.bookingSerialCounter.upsert({
      where: { brandId_year: { brandId: booking.brandId, year: serialYear } },
      create: { brandId: booking.brandId, year: serialYear, lastNumber },
      update: { lastNumber },
    });
  });

  for (const id of renumberedIds) {
    await generateBookingDocuments(id, userId);
  }

  await logActivity({
    userId,
    action: "BOOKING_DELETED",
    details: { deletedRef, serialYear, serialNumber },
  });

  return { deletedRef, renumbered: renumberedIds.length };
}
