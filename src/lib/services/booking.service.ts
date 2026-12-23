import { prisma } from "@/lib/db";
import { getAgencySettings, getActiveDbBrand } from "@/lib/brand-context";
import { allocatePublicRef } from "@/lib/booking-ref";
import { logActivity } from "./activity.service";
import { generateBookingDocuments } from "./document.service";
import { sendBookingNotifications } from "./notification.service";
import { sendVisaCaseUpdateWhatsApp } from "./whatsapp-notify.service";
import { notifyHotelExtraServices } from "./hotel-extra-services-notify.service";
import { flightFieldsWithDeparture, maybeSendImmediateCheckInAssistanceAlert } from "./checkin-assistance.service";
import { attachFlightTracking } from "./flight-watch.service";
import { visaTrackingCreateData } from "@/lib/visa-tracking";
import { getFlightProvider } from "./provider/flight-provider";
import { upsertHotelProfile } from "./hotel.service";
import { canonicalizeAirlineName, upsertAirlineProfile } from "./airline.service";
import { getAirlineLogoUrl, resolveAirlineIata } from "@/lib/airline-logo";
import { toDbAddonType, validateAddonBooking } from "@/lib/flight-addon";
import { normalizeFlightSegments } from "@/lib/flight-datetime";
import { normalizeHotelRooms, totalsFromHotelRooms } from "@/lib/hotel-rooms";
import { assertCashBillingAllowed, validateCashBillAmountAndPan } from "@/lib/cash-compliance";
import { upsertCustomerFromBooking, getOrCreateCashWalkInCustomer, updateExistingCustomerFromBooking, createBusinessCustomerFromBooking } from "./customer.service";
import { recordCreditTransaction } from "./credit.service";
import type { CashCustomerSnapshot } from "@/lib/cash-customer";
import { formatCompanyBillingName } from "@/lib/utils";
import type {
  BookingChannel,
  BookingStatus,
  PaymentStatus,
  ProductType,
  Prisma,
} from "@prisma/client";
import type { z } from "zod";
import type {
  offlineBookingSchema,
  offlineFlightBookingSchema,
  offlineHotelBookingSchema,
  offlineVisaBookingSchema,
  offlineActivityBookingSchema,
  webhookLiveBookingSchema,
} from "@/lib/validators/booking";
import { differenceInDays } from "date-fns";
import {
  calculateFlightGst,
  calculateFlightInvoiceTotal,
  FLIGHT_SERVICE_HSN,
  HOTEL_SERVICE_HSN,
  VISA_SERVICE_HSN,
  ACTIVITY_SERVICE_HSN,
  getStateCodeFromGstin,
} from "@/lib/gst-calculator";
import type { FlightPassenger } from "@/types/booking";
import { sumPassengerAncillaryCharges } from "@/lib/flight-fare-breakup";

type OfflineBookingInput = z.infer<typeof offlineBookingSchema>;
type OfflineFlightBookingInput = z.infer<typeof offlineFlightBookingSchema>;
type OfflineHotelBookingInput = z.infer<typeof offlineHotelBookingSchema>;
type OfflineVisaBookingInput = z.infer<typeof offlineVisaBookingSchema>;
type OfflineActivityBookingInput = z.infer<typeof offlineActivityBookingSchema>;
type WebhookBookingInput = z.infer<typeof webhookLiveBookingSchema>;

async function resolveBookingCustomer(input: {
  billingType: "CASH" | "LEDGER";
  cashBillTo?: "INDIVIDUAL" | "COMPANY";
  ledgerBillTo?: "INDIVIDUAL" | "COMPANY";
  ledgerMode?: "EXISTING" | "NEW";
  customerId?: string;
  customer?: {
    name: string;
    email?: string;
    phone: string;
    pan?: string;
    gstin?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    contactPerson?: string;
  };
}) {
  if (input.billingType === "CASH") {
    if (!input.customer) throw new Error("Customer contact is required for cash bill");
    const walkIn = await getOrCreateCashWalkInCustomer();
    const billTo = input.cashBillTo === "COMPANY" ? "COMPANY" : "INDIVIDUAL";
    const cashCustomer: CashCustomerSnapshot = {
      name:
        billTo === "COMPANY"
          ? formatCompanyBillingName(input.customer.name)
          : input.customer.name,
      phone: input.customer.phone,
      email: input.customer.email || null,
      pan: input.customer.pan?.toUpperCase() || null,
      gstin: input.customer.gstin || null,
      address: input.customer.address || null,
      city: input.customer.city || null,
      state: input.customer.state || null,
      pincode: input.customer.pincode || null,
      billTo,
      contactPerson: input.customer.contactPerson?.trim() || null,
    };
    return {
      customer: walkIn,
      billingType: "CASH" as const,
      metadata: { cashCustomer } as Prisma.InputJsonValue,
    };
  }

  if (input.ledgerMode === "EXISTING" && input.customerId) {
    if (input.customer) {
      const customer = await updateExistingCustomerFromBooking(input.customerId, input.customer);
      return {
        customer,
        billingType: "LEDGER" as const,
        metadata: undefined,
      };
    }
    const existing = await prisma.customer.findUnique({ where: { id: input.customerId } });
    if (!existing) throw new Error("Selected customer not found");
    return {
      customer: existing,
      billingType: "LEDGER" as const,
      metadata: undefined,
    };
  }

  if (!input.customer) throw new Error("Customer details are required");
  if (input.ledgerBillTo === "COMPANY") {
    const customer = await createBusinessCustomerFromBooking(input.customer);
    return {
      customer,
      billingType: "LEDGER" as const,
      metadata: undefined,
    };
  }
  const customer = await upsertCustomerFromBooking(input.customer);
  return {
    customer,
    billingType: "LEDGER" as const,
    metadata: undefined,
  };
}

async function getAgencyStateCode() {
  try {
    const agency = await getAgencySettings();
    return getStateCodeFromGstin(agency?.gstin);
  } catch {
    // Do not block booking creation if agency settings query fails.
    return null;
  }
}

function validateFlightInvoice(input: OfflineFlightBookingInput, agencyHasGst: boolean) {
  if (input.tripType === "ADDON_SERVICES") {
    validateAddonBooking(
      input.addonType,
      input.passengers,
      input.addonCustomLabel,
      input.addonCustomValue
    );
    if (agencyHasGst && input.baseFare + input.serviceCharge <= 0) {
      throw new Error("Enter service charge or amount for the add-on");
    }
    if (!agencyHasGst && input.totalAmount <= 0) {
      throw new Error("Total amount must be greater than 0");
    }
    return;
  }

  if (agencyHasGst && input.baseFare + input.serviceCharge <= 0) {
    throw new Error("Enter base fare and/or service charge");
  }
  if (!agencyHasGst && input.totalAmount <= 0) {
    throw new Error("Total amount must be greater than 0");
  }
}

function validateHotelInvoice(input: OfflineHotelBookingInput, agencyHasGst: boolean) {
  if (agencyHasGst && input.baseFare + input.serviceCharge <= 0) {
    throw new Error("Enter hotel charges and/or service charge");
  }
  if (!agencyHasGst && input.totalAmount <= 0) {
    throw new Error("Total amount must be greater than 0");
  }
  if (input.extraServicesOpted && !input.extraServicesReservationsEmail?.trim()) {
    throw new Error("Reservations email is required when Extra Services is Yes");
  }
}

function validateVisaInvoice(input: OfflineVisaBookingInput, agencyHasGst: boolean) {
  if (agencyHasGst && input.baseFare + input.serviceCharge <= 0) {
    throw new Error("Enter visa charges and/or service charge");
  }
  if (!agencyHasGst && input.totalAmount <= 0) {
    throw new Error("Total amount must be greater than 0");
  }
  if (!input.applicants?.length) {
    throw new Error("At least one visa applicant is required");
  }
}

function validateActivityInvoice(input: OfflineActivityBookingInput, agencyHasGst: boolean) {
  if (agencyHasGst && input.baseFare + input.serviceCharge <= 0) {
    throw new Error("Enter activity charges and/or service charge");
  }
  if (!agencyHasGst && input.totalAmount <= 0) {
    throw new Error("Total amount must be greater than 0");
  }
  if (!input.tickets?.length) {
    throw new Error("At least one activity ticket is required");
  }
}

function optionalDate(value?: string | null) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function buildVisaTaxData(
  input: OfflineVisaBookingInput,
  agencyStateCode: string | null,
  customerContact: { gstin?: string | null; state?: string | null }
) {
  const buyerGstin =
    (input.buyerGstin || customerContact.gstin || "").toUpperCase() || null;

  const serviceChargeGstMode = input.serviceChargeGstMode === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA";
  const tax = calculateFlightGst({
    serviceCharge: input.serviceCharge,
    serviceChargeGstMode,
    agencyStateCode,
    buyerGstin,
    buyerState: customerContact.state,
    invoiceTaxType: input.invoiceTaxType,
  });

  const discountAmount = input.discountAmount || 0;
  const totalAmount = calculateFlightInvoiceTotal(
    input.baseFare,
    input.serviceCharge,
    tax,
    discountAmount
  );

  return {
    totalAmount,
    taxFields: {
      baseFare: input.baseFare,
      serviceCharge: input.serviceCharge,
      serviceChargeGstMode,
      discountAmount: discountAmount || null,
      invoiceTaxType: input.invoiceTaxType,
      buyerGstin,
      buyerState: tax.buyerState,
      buyerStateCode: tax.buyerStateCode,
      placeOfSupply: tax.placeOfSupply,
      invoiceNarration: input.invoiceNarration || null,
      msmeNumber: input.msmeNumber || null,
      hsnSac: VISA_SERVICE_HSN,
      cgstRate: tax.cgstRate,
      sgstRate: tax.sgstRate,
      igstRate: tax.igstRate,
      cgstAmount: tax.cgstAmount,
      sgstAmount: tax.sgstAmount,
      igstAmount: tax.igstAmount,
    },
  };
}

function buildActivityTaxData(
  input: OfflineActivityBookingInput,
  agencyStateCode: string | null,
  customerContact: { gstin?: string | null; state?: string | null }
) {
  const buyerGstin =
    (input.buyerGstin || customerContact.gstin || "").toUpperCase() || null;

  const serviceChargeGstMode = input.serviceChargeGstMode === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA";
  const tax = calculateFlightGst({
    serviceCharge: input.serviceCharge,
    serviceChargeGstMode,
    agencyStateCode,
    buyerGstin,
    buyerState: customerContact.state,
    invoiceTaxType: input.invoiceTaxType,
  });

  const discountAmount = input.discountAmount || 0;
  const totalAmount = calculateFlightInvoiceTotal(
    input.baseFare,
    input.serviceCharge,
    tax,
    discountAmount
  );

  return {
    totalAmount,
    taxFields: {
      baseFare: input.baseFare,
      serviceCharge: input.serviceCharge,
      serviceChargeGstMode,
      discountAmount: discountAmount || null,
      invoiceTaxType: input.invoiceTaxType,
      buyerGstin,
      buyerState: tax.buyerState,
      buyerStateCode: tax.buyerStateCode,
      placeOfSupply: tax.placeOfSupply,
      invoiceNarration: input.invoiceNarration || null,
      msmeNumber: input.msmeNumber || null,
      hsnSac: ACTIVITY_SERVICE_HSN,
      cgstRate: tax.cgstRate,
      sgstRate: tax.sgstRate,
      igstRate: tax.igstRate,
      cgstAmount: tax.cgstAmount,
      sgstAmount: tax.sgstAmount,
      igstAmount: tax.igstAmount,
    },
  };
}

function buildHotelTaxData(
  input: OfflineHotelBookingInput,
  agencyStateCode: string | null,
  customerContact: { gstin?: string | null; state?: string | null }
) {
  const buyerGstin =
    (input.buyerGstin || customerContact.gstin || "").toUpperCase() || null;

  const serviceChargeGstMode = input.serviceChargeGstMode === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA";
  const tax = calculateFlightGst({
    serviceCharge: input.serviceCharge,
    serviceChargeGstMode,
    agencyStateCode,
    buyerGstin,
    buyerState: customerContact.state,
    invoiceTaxType: input.invoiceTaxType,
  });

  const discountAmount = input.discountAmount || 0;
  const totalAmount = calculateFlightInvoiceTotal(
    input.baseFare,
    input.serviceCharge,
    tax,
    discountAmount
  );

  return {
    totalAmount,
    taxFields: {
      baseFare: input.baseFare,
      serviceCharge: input.serviceCharge,
      serviceChargeGstMode,
      discountAmount: discountAmount || null,
      invoiceTaxType: input.invoiceTaxType,
      buyerGstin,
      buyerState: tax.buyerState,
      buyerStateCode: tax.buyerStateCode,
      placeOfSupply: tax.placeOfSupply,
      invoiceNarration: input.invoiceNarration || null,
      msmeNumber: input.msmeNumber || null,
      hsnSac: HOTEL_SERVICE_HSN,
      cgstRate: tax.cgstRate,
      sgstRate: tax.sgstRate,
      igstRate: tax.igstRate,
      cgstAmount: tax.cgstAmount,
      sgstAmount: tax.sgstAmount,
      igstAmount: tax.igstAmount,
    },
  };
}

function buildFlightTaxData(
  input: OfflineFlightBookingInput,
  agencyStateCode: string | null,
  customerContact: { gstin?: string | null; state?: string | null }
) {
  const buyerGstin =
    input.invoiceTaxType === "ITC"
      ? (input.buyerGstin || customerContact.gstin || "").toUpperCase() || null
      : (input.buyerGstin || customerContact.gstin || "").toUpperCase() || null;

  const serviceChargeGstMode = input.serviceChargeGstMode === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA";
  const tax = calculateFlightGst({
    serviceCharge: input.serviceCharge,
    serviceChargeGstMode,
    agencyStateCode,
    buyerGstin,
    buyerState: customerContact.state,
    invoiceTaxType: input.invoiceTaxType,
  });

  const discountAmount = input.discountAmount || 0;
  // Seat/food add-on charges are already synced into baseFare — don't add twice.
  const addonFareSynced =
    input.tripType === "ADDON_SERVICES" &&
    (input.addonType === "seat" || input.addonType === "food");
  const ancillaryCharges = addonFareSynced
    ? 0
    : sumPassengerAncillaryCharges(input.passengers || []);
  const invoiceSubtotal = calculateFlightInvoiceTotal(
    input.baseFare + ancillaryCharges,
    input.serviceCharge,
    tax,
    discountAmount
  );
  const paymentGatewayCharge = 0;
  const totalAmount = invoiceSubtotal;

  const airline = canonicalizeAirlineName(input.airline);
  const airlineLogoUrl = getAirlineLogoUrl(airline) || undefined;
  const segments = normalizeFlightSegments(input.segments);

  return {
    totalAmount,
    flightData: flightFieldsWithDeparture({
      airline,
      airlineLogoUrl,
      segments,
      passengers: input.passengers,
      tripType: input.tripType || "ONE_WAY",
      addonType: toDbAddonType(input.addonType),
      addonCustomLabel: input.addonCustomLabel?.trim() || null,
      addonCustomValue: input.addonCustomValue?.trim() || null,
      cabinClass: input.cabinClass || "ECONOMY",
      fareType: input.fareType || "NORMAL",
      paymentGatewayCharge: paymentGatewayCharge || null,
      secondaryPnr: input.secondaryPnr || null,
      showEticket: input.showEticket || false,
      showPassengerName: Boolean(input.showPassengerName),
      showTravelDate: Boolean(input.showTravelDate),
      showJourneyTiming: Boolean(input.showJourneyTiming),
      combineInvoicePassengers: Boolean(input.combineInvoicePassengers),
      checkInAssistance: input.checkInAssistance || false,
      baseFare: input.baseFare,
      serviceCharge: input.serviceCharge,
      serviceChargeGstMode,
      discountAmount: discountAmount || null,
      invoiceTaxType: input.invoiceTaxType,
      buyerGstin,
      buyerState: tax.buyerState,
      buyerStateCode: tax.buyerStateCode,
      placeOfSupply: tax.placeOfSupply,
      invoiceNarration: input.invoiceNarration || null,
      msmeNumber: input.msmeNumber || null,
      hsnSac: FLIGHT_SERVICE_HSN,
      cgstRate: tax.cgstRate,
      sgstRate: tax.sgstRate,
      igstRate: tax.igstRate,
      cgstAmount: tax.cgstAmount,
      sgstAmount: tax.sgstAmount,
      igstAmount: tax.igstAmount,
    }),
  };
}

export async function createOfflineBooking(input: OfflineBookingInput, userId?: string) {
  const { customer, billingType, metadata } = await resolveBookingCustomer({
    billingType: input.billingType,
    cashBillTo: input.cashBillTo,
    ledgerBillTo: input.ledgerBillTo,
    ledgerMode: input.ledgerMode,
    customerId: input.customerId,
    customer: input.customer,
  });

  if (billingType === "CASH") {
    const amountError = validateCashBillAmountAndPan({
      billingType: "CASH",
      totalAmount: input.totalAmount,
      pan: input.customer?.pan,
    });
    if (amountError) throw new Error(amountError);

    const ratioCheck = await assertCashBillingAllowed({ amount: input.totalAmount });
    if (!ratioCheck.ok) throw new Error(ratioCheck.error);
  }

  let assignedAgentId: string | null = null;
  if (userId && userId !== "bypass") {
    const agent = await prisma.user.findFirst({
      where: { id: userId, active: true },
      select: { id: true },
    });
    assignedAgentId = agent?.id ?? null;
  }

  const booking = await prisma.$transaction(async (tx) => {
    const brandId = await getActiveDbBrand();
    const { publicRef, serialYear, serialNumber } = await allocatePublicRef(tx, brandId);

    const baseData = {
      brandId,
      publicRef,
      serialYear,
      serialNumber,
      channel: "OFFLINE" as BookingChannel,
      productType: input.productType as ProductType,
      billingType,
      status: "PROCESSING" as BookingStatus,
      paymentStatus: "PENDING" as PaymentStatus,
      totalAmount: input.totalAmount,
      customerId: customer.id,
      assignedAgentId,
      internalNotes: input.internalNotes,
      metadata,
    };

    let created;

    if (input.productType === "FLIGHT") {
      const agency = await getAgencySettings();
      const agencyStateCode = getStateCodeFromGstin(agency?.gstin);
      const agencyHasGst = Boolean(agency?.gstin?.trim());
      const flightInput = input as OfflineFlightBookingInput;
      validateFlightInvoice(flightInput, agencyHasGst);

      const airline = canonicalizeAirlineName(flightInput.airline);
      let totalAmount = flightInput.totalAmount;
      let flightData: Record<string, unknown> = flightFieldsWithDeparture({
        airline,
        segments: flightInput.segments,
        passengers: flightInput.passengers,
        tripType: flightInput.tripType || "ONE_WAY",
        addonType: toDbAddonType(flightInput.addonType),
        addonCustomLabel: flightInput.addonCustomLabel?.trim() || null,
        addonCustomValue: flightInput.addonCustomValue?.trim() || null,
        cabinClass: flightInput.cabinClass || "ECONOMY",
        fareType: flightInput.fareType || "NORMAL",
        paymentGatewayCharge: flightInput.paymentGatewayCharge || null,
        secondaryPnr: flightInput.secondaryPnr || null,
        showEticket: flightInput.showEticket || false,
        showPassengerName: Boolean(flightInput.showPassengerName),
        showTravelDate: Boolean(flightInput.showTravelDate),
        showJourneyTiming: Boolean(flightInput.showJourneyTiming),
        combineInvoicePassengers: Boolean(flightInput.combineInvoicePassengers),
        checkInAssistance: flightInput.checkInAssistance || false,
        airlineLogoUrl: getAirlineLogoUrl(airline) || undefined,
        invoiceNarration: flightInput.invoiceNarration || null,
        msmeNumber: flightInput.msmeNumber || null,
        invoiceTaxType: flightInput.invoiceTaxType,
        cancellationPolicy: flightInput.cancellationPolicy?.trim() || null,
        includeCancellationPolicy: flightInput.includeCancellationPolicy || false,
      });

      if (agencyHasGst) {
        const built = buildFlightTaxData(flightInput, agencyStateCode, {
          gstin: input.customer?.gstin ?? customer.gstin,
          state: input.customer?.state ?? customer.state,
        });
        totalAmount = built.totalAmount;
        flightData = { ...flightData, ...built.flightData };
      } else if (flightInput.paymentGatewayCharge) {
        totalAmount = flightInput.totalAmount;
        flightData.paymentGatewayCharge = flightInput.paymentGatewayCharge;
      }

      created = await tx.booking.create({
        data: {
          ...baseData,
          totalAmount,
          pnr: flightInput.pnr?.trim().toUpperCase() || null,
          flightBooking: {
            create: flightData as Prisma.FlightBookingUncheckedCreateWithoutBookingInput,
          },
        },
        include: { customer: true, flightBooking: true },
      });
    } else if (input.productType === "HOTEL") {
      const agency = await getAgencySettings();
      const agencyStateCode = getStateCodeFromGstin(agency?.gstin);
      const agencyHasGst = Boolean(agency?.gstin?.trim());
      const hotelInput = input as OfflineHotelBookingInput;
      validateHotelInvoice(hotelInput, agencyHasGst);

      const nights = differenceInDays(new Date(hotelInput.checkOut), new Date(hotelInput.checkIn));
      const hotelProfile = await upsertHotelProfile({
        name: hotelInput.propertyName,
        address: hotelInput.propertyAddress,
        city: hotelInput.city,
        country: hotelInput.country,
        phone: hotelInput.propertyPhone,
        email: hotelInput.propertyEmail,
        checkInTime: hotelInput.checkInTime,
        checkOutTime: hotelInput.checkOutTime,
      });

      const rooms = normalizeHotelRooms({
        rooms: hotelInput.rooms,
        roomsCount: hotelInput.roomsCount,
        adultsCount: hotelInput.adultsCount,
        childrenCount: hotelInput.childrenCount,
        guests: hotelInput.guests,
      });
      const roomTotals = totalsFromHotelRooms(rooms);

      let totalAmount = hotelInput.totalAmount;
      let taxFields: Record<string, unknown> = {
        invoiceTaxType: hotelInput.invoiceTaxType || "NON_ITC",
        buyerGstin: (hotelInput.buyerGstin || "").toUpperCase() || null,
        invoiceNarration: hotelInput.invoiceNarration || null,
        msmeNumber: hotelInput.msmeNumber || null,
        hsnSac: HOTEL_SERVICE_HSN,
      };

      if (agencyHasGst) {
        const built = buildHotelTaxData(hotelInput, agencyStateCode, {
          gstin: input.customer?.gstin ?? customer.gstin,
          state: input.customer?.state ?? customer.state,
        });
        totalAmount = built.totalAmount;
        taxFields = built.taxFields;
      }

      created = await tx.booking.create({
        data: {
          ...baseData,
          totalAmount,
          hotelBooking: {
            create: {
              hotelProfileId: hotelProfile.id,
              propertyName: hotelInput.propertyName,
              propertyAddress: hotelInput.propertyAddress,
              city: hotelInput.city,
              country: hotelInput.country || undefined,
              propertyPhone: hotelInput.propertyPhone,
              propertyEmail: hotelInput.propertyEmail || undefined,
              checkIn: new Date(hotelInput.checkIn),
              checkOut: new Date(hotelInput.checkOut),
              checkInTime: hotelInput.checkInTime || "02:00 PM",
              checkOutTime: hotelInput.checkOutTime || "12:00 PM",
              nights: Math.max(nights, 1),
              roomsCount: roomTotals.roomsCount,
              roomType: hotelInput.roomType,
              mealPlan: hotelInput.mealPlan || "ROOM_ONLY",
              roomAmenities: hotelInput.roomAmenities || [],
              adultsCount: roomTotals.adultsCount,
              childrenCount: roomTotals.childrenCount,
              guests: roomTotals.guests as unknown as Prisma.InputJsonValue,
              rooms: rooms as unknown as Prisma.InputJsonValue,
              inclusions: hotelInput.inclusions,
              cancellationPolicy: hotelInput.cancellationPolicy,
              includeCancellationPolicy: hotelInput.includeCancellationPolicy || false,
              policies: hotelInput.policies,
              agentRemarks: hotelInput.agentRemarks,
              extraServicesOpted: hotelInput.extraServicesOpted || false,
              extraServicesRequestedAtCreate: hotelInput.extraServicesOpted || false,
              extraServicesNotes: hotelInput.extraServicesOpted
                ? hotelInput.extraServicesNotes?.trim() || null
                : null,
              extraServicesReservationsEmail: hotelInput.extraServicesOpted
                ? hotelInput.extraServicesReservationsEmail?.trim() || null
                : null,
              ...taxFields,
            },
          },
        },
        include: { customer: true, hotelBooking: true },
      });
    } else if (input.productType === "VISA") {
      const agency = await getAgencySettings();
      const agencyStateCode = getStateCodeFromGstin(agency?.gstin);
      const agencyHasGst = Boolean(agency?.gstin?.trim());
      const visaInput = input as OfflineVisaBookingInput;
      validateVisaInvoice(visaInput, agencyHasGst);

      let totalAmount = visaInput.totalAmount;
      let taxFields: Record<string, unknown> = {
        invoiceTaxType: visaInput.invoiceTaxType || "NON_ITC",
        buyerGstin: (visaInput.buyerGstin || "").toUpperCase() || null,
        invoiceNarration: visaInput.invoiceNarration || null,
        msmeNumber: visaInput.msmeNumber || null,
        hsnSac: VISA_SERVICE_HSN,
        baseFare: visaInput.baseFare,
        serviceCharge: visaInput.serviceCharge,
        serviceChargeGstMode: visaInput.serviceChargeGstMode === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA",
        discountAmount: visaInput.discountAmount || null,
      };

      if (agencyHasGst) {
        const built = buildVisaTaxData(visaInput, agencyStateCode, {
          gstin: input.customer?.gstin ?? customer.gstin,
          state: input.customer?.state ?? customer.state,
        });
        totalAmount = built.totalAmount;
        taxFields = built.taxFields;
      }

      created = await tx.booking.create({
        data: {
          ...baseData,
          totalAmount,
          pnr: visaInput.applicationRef?.trim() || visaInput.visaNumber?.trim() || null,
          visaBooking: {
            create: {
              destinationCountry: visaInput.destinationCountry.trim(),
              visaType: visaInput.visaType || "TOURIST",
              entryType: visaInput.entryType || "SINGLE",
              processingType: visaInput.processingType || "NORMAL",
              nationality: visaInput.nationality?.trim() || "Indian",
              applicationRef: visaInput.applicationRef?.trim() || null,
              visaNumber: visaInput.visaNumber?.trim() || null,
              travelFrom: optionalDate(visaInput.travelFrom),
              travelTo: optionalDate(visaInput.travelTo),
              appointmentDate: optionalDate(visaInput.appointmentDate),
              stayDuration: visaInput.stayDuration?.trim() || null,
              remarks: visaInput.remarks?.trim() || null,
              ...visaTrackingCreateData(visaInput),
              applicants: visaInput.applicants as unknown as Prisma.InputJsonValue,
              ...taxFields,
            },
          },
        },
        include: { customer: true, visaBooking: true },
      });
    } else if (input.productType === "ACTIVITY") {
      const agency = await getAgencySettings();
      const agencyStateCode = getStateCodeFromGstin(agency?.gstin);
      const agencyHasGst = Boolean(agency?.gstin?.trim());
      const activityInput = input as OfflineActivityBookingInput;
      validateActivityInvoice(activityInput, agencyHasGst);

      let totalAmount = activityInput.totalAmount;
      let taxFields: Record<string, unknown> = {
        invoiceTaxType: activityInput.invoiceTaxType || "NON_ITC",
        buyerGstin: (activityInput.buyerGstin || "").toUpperCase() || null,
        invoiceNarration: activityInput.invoiceNarration || null,
        msmeNumber: activityInput.msmeNumber || null,
        hsnSac: ACTIVITY_SERVICE_HSN,
        baseFare: activityInput.baseFare,
        serviceCharge: activityInput.serviceCharge,
        serviceChargeGstMode: activityInput.serviceChargeGstMode === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA",
        discountAmount: activityInput.discountAmount || null,
      };

      if (agencyHasGst) {
        const built = buildActivityTaxData(activityInput, agencyStateCode, {
          gstin: input.customer?.gstin ?? customer.gstin,
          state: input.customer?.state ?? customer.state,
        });
        totalAmount = built.totalAmount;
        taxFields = built.taxFields;
      }

      const travelDate = optionalDate(activityInput.travelDate);
      if (!travelDate) throw new Error("Travel date is required");

      created = await tx.booking.create({
        data: {
          ...baseData,
          totalAmount,
          pnr: activityInput.bookingReference?.trim() || null,
          supplierRef: activityInput.bookingReference?.trim() || null,
          activityBooking: {
            create: {
              activityName: activityInput.activityName.trim(),
              bookingReference: activityInput.bookingReference?.trim() || null,
              guestTitle: activityInput.guestTitle?.trim() || "Mr",
              guestName: activityInput.guestName.trim(),
              travelDate,
              transferType: activityInput.transferType.trim() || "Without Transfers",
              validTill: optionalDate(activityInput.validTill),
              duration: activityInput.duration?.trim() || null,
              timings: activityInput.timings?.trim() || null,
              venueAddress: activityInput.venueAddress?.trim() || null,
              mapsUrl: activityInput.mapsUrl?.trim() || null,
              terms: activityInput.terms?.trim() || null,
              tickets: activityInput.tickets as unknown as Prisma.InputJsonValue,
              ...taxFields,
            },
          },
        },
        include: { customer: true, activityBooking: true },
      });
    } else {
      created = await tx.booking.create({
        data: {
          ...baseData,
          totalAmount: input.totalAmount,
          busBooking: {
            create: {
              operator: input.operator,
              route: input.route,
              boardingPoint: input.boardingPoint,
              droppingPoint: input.droppingPoint,
              departureAt: new Date(input.departureAt),
              arrivalAt: new Date(input.arrivalAt),
              seats: input.seats,
              passengers: input.passengers,
            },
          },
        },
        include: { customer: true, busBooking: true },
      });
    }

    return created!;
  }, { timeout: 20000, maxWait: 10000 });

  if (billingType === "LEDGER") {
    await recordCreditTransaction({
      customerId: customer.id,
      bookingId: booking.id,
      type: "DEBIT",
      amount: Number(booking.totalAmount),
      note: `Booking ${booking.publicRef}`,
      createdById: userId && userId !== "bypass" ? userId : undefined,
    });
  }

  if (input.productType === "VISA" || input.productType === "ACTIVITY") {
    const documents = await generateBookingDocuments(booking.id, userId);
    await sendBookingNotifications(booking.id, "booking_confirmed", {
      documentPaths: documents.map((doc) => doc.storagePath),
      userId,
    });
    if (input.productType === "VISA" && (input as OfflineVisaBookingInput).trackingEnabled) {
      try {
        await sendVisaCaseUpdateWhatsApp(booking.id);
      } catch (error) {
        console.error("Visa case WhatsApp failed", booking.publicRef, error);
      }
    }
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: "TICKET_SENT" },
    });
    const confirmedBooking = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
      include: { customer: true, visaBooking: true, activityBooking: true },
    });

    try {
      await logActivity({
        bookingId: confirmedBooking.id,
        userId: userId && userId !== "bypass" ? userId : undefined,
        action: "BOOKING_CREATED",
        details: { channel: "OFFLINE", productType: input.productType },
      });
    } catch {
      // Non-critical.
    }

    return confirmedBooking;
  }

  if (input.productType === "HOTEL") {
    const documents = await generateBookingDocuments(booking.id, userId);
    await sendBookingNotifications(booking.id, "booking_confirmed", {
      documentPaths: documents.map((doc) => doc.storagePath),
      userId,
    });
    // Extra-services hotel email waits until supplier confirmation (confirm PNR / confirmation no.).
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: "TICKET_SENT" },
    });
    const hotelBooking = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
      include: { customer: true, hotelBooking: true },
    });

    try {
      await logActivity({
        bookingId: hotelBooking.id,
        userId: userId && userId !== "bypass" ? userId : undefined,
        action: "BOOKING_CREATED",
        details: { channel: "OFFLINE", productType: input.productType },
      });
    } catch {
      // Non-critical.
    }

    return hotelBooking;
  }

  if (input.productType === "FLIGHT") {
    const flightInput = input as OfflineFlightBookingInput;
    const airline = canonicalizeAirlineName(flightInput.airline);
    if (airline) {
      await upsertAirlineProfile({
        name: airline,
        iataCode: resolveAirlineIata(airline) || undefined,
        logoUrl: getAirlineLogoUrl(airline) || undefined,
      });
    }
  }

  try {
    await logActivity({
      bookingId: booking.id,
      userId: userId && userId !== "bypass" ? userId : undefined,
      action: "BOOKING_CREATED",
      details: { channel: "OFFLINE", productType: input.productType },
    });
  } catch {
    // Non-critical. Booking is already created.
  }

  if (input.productType === "FLIGHT") {
    const flightInput = input as OfflineFlightBookingInput;
    try {
      const documents = await generateBookingDocuments(booking.id, userId);
      await sendBookingNotifications(booking.id, "itinerary_voucher", {
        documentPaths: documents.map((doc) => doc.storagePath),
        userId,
      });
      await logActivity({
        bookingId: booking.id,
        userId: userId && userId !== "bypass" ? userId : undefined,
        action: "ITINERARY_VOUCHER_SENT",
        details: { channel: "OFFLINE" },
      });
    } catch (err) {
      console.error("Failed to send itinerary voucher:", err);
    }
    if (flightInput.checkInAssistance) {
      try {
        await maybeSendImmediateCheckInAssistanceAlert(booking.id);
      } catch {
        // Non-critical - cron will retry.
      }
    }
  }

  return booking;
}

export async function createHeldBooking(input: WebhookBookingInput) {
  const customer = await upsertCustomerFromBooking(input.customer);
  const { publicRef, serialYear, serialNumber } = await allocatePublicRef();

  const booking = await createBookingFromWebhook({
    input,
    customerId: customer.id,
    publicRef,
    serialYear,
    serialNumber,
    channel: "HELD",
    status: "PROCESSING",
  });

  await sendBookingNotifications(booking.id, "held_processing");
  if (booking.productType === "FLIGHT") {
    await attachFlightTracking(booking.id);
  }
  return booking;
}

export async function createLiveBooking(input: WebhookBookingInput) {
  const customer = await upsertCustomerFromBooking(input.customer);
  const { publicRef, serialYear, serialNumber } = await allocatePublicRef();

  let pnr: string | undefined;
  let supplierRef: string | undefined;
  let metadata: Prisma.InputJsonValue | undefined;

  if (input.productType === "FLIGHT" && input.flight) {
    const provider = getFlightProvider();
    const result = await provider.bookFlight({
      airline: input.flight.airline,
      segments: input.flight.segments,
      passengers: input.flight.passengers,
      totalAmount: input.totalAmount,
    });
    pnr = result.pnr;
    supplierRef = result.supplierRef;
    metadata = { providerResponse: result.rawResponse as Prisma.InputJsonValue };
  } else {
    pnr = `CNF${Date.now().toString().slice(-6)}`;
    supplierRef = `LIVE-${Date.now()}`;
  }

  const booking = await createBookingFromWebhook({
    input,
    customerId: customer.id,
    publicRef,
    serialYear,
    serialNumber,
    channel: "LIVE_API",
    status: "CONFIRMED",
    pnr,
    supplierRef,
    metadata,
  });

  const documents = await generateBookingDocuments(booking.id);
  await prisma.booking.update({
    where: { id: booking.id },
    data: { status: "TICKET_SENT" },
  });
  await sendBookingNotifications(booking.id, "booking_confirmed", {
    documentPaths: documents.map((doc) => doc.storagePath),
  });

  await logActivity({
    bookingId: booking.id,
    action: "LIVE_BOOKING_CONFIRMED",
    details: { pnr, supplierRef },
  });

  if (booking.productType === "FLIGHT") {
    await attachFlightTracking(booking.id);
  }

  return booking;
}

async function createBookingFromWebhook(params: {
  input: WebhookBookingInput;
  customerId: string;
  publicRef: string;
  serialYear: number;
  serialNumber: number;
  channel: BookingChannel;
  status: BookingStatus;
  pnr?: string;
  supplierRef?: string;
  metadata?: Prisma.InputJsonValue;
}) {
  const { input, customerId, publicRef, serialYear, serialNumber, channel, status, pnr, supplierRef, metadata } = params;
  const brandId = await getActiveDbBrand();

  const base = {
    brandId,
    publicRef,
    serialYear,
    serialNumber,
    channel,
    productType: input.productType as ProductType,
    status,
    paymentStatus: "PAID" as PaymentStatus,
    totalAmount: input.totalAmount,
    customerId,
    pnr,
    supplierRef,
    confirmedAt: status === "CONFIRMED" ? new Date() : undefined,
    metadata,
    payments: {
      create: {
        brandId,
        amount: input.totalAmount,
        method: input.paymentMethod,
        gatewayRef: input.gatewayRef,
        status: "PAID" as PaymentStatus,
      },
    },
  };

  if (input.productType === "FLIGHT" && input.flight) {
    return prisma.booking.create({
      data: {
        ...base,
        flightBooking: {
          create: flightFieldsWithDeparture({
            airline: input.flight.airline,
            segments: input.flight.segments,
            passengers: input.flight.passengers,
            checkInAssistance: false,
          }),
        },
      },
      include: { customer: true, flightBooking: true },
    });
  }

  if (input.productType === "HOTEL" && input.hotel) {
    const nights = differenceInDays(new Date(input.hotel.checkOut), new Date(input.hotel.checkIn));
    return prisma.booking.create({
      data: {
        ...base,
        hotelBooking: {
          create: {
            propertyName: input.hotel.propertyName,
            propertyAddress: input.hotel.propertyAddress,
            checkIn: new Date(input.hotel.checkIn),
            checkOut: new Date(input.hotel.checkOut),
            nights: Math.max(nights, 1),
            roomType: input.hotel.roomType,
            guests: input.hotel.guests || [],
          },
        },
      },
      include: { customer: true, hotelBooking: true },
    });
  }

  if (input.productType === "BUS" && input.bus) {
    return prisma.booking.create({
      data: {
        ...base,
        busBooking: {
          create: {
            operator: input.bus.operator,
            route: input.bus.route,
            boardingPoint: input.bus.boardingPoint,
            droppingPoint: input.bus.droppingPoint,
            departureAt: new Date(input.bus.departureAt),
            arrivalAt: new Date(input.bus.arrivalAt),
            seats: input.bus.seats,
            passengers: input.bus.passengers,
          },
        },
      },
      include: { customer: true, busBooking: true },
    });
  }

  throw new Error("Invalid booking payload for product type");
}

async function applyFlightPassengerTicketNumbers(
  bookingId: string,
  ticketNumbers?: string[]
) {
  const flight = await prisma.flightBooking.findUnique({ where: { bookingId } });
  if (!flight) return;

  const passengers = flight.passengers as unknown as FlightPassenger[];
  const hasIncoming = Boolean(ticketNumbers?.length);

  const merged = passengers.map((p, i) => ({
    ...p,
    ticketNumber: hasIncoming
      ? ticketNumbers?.[i]?.trim() || p.ticketNumber?.trim() || ""
      : p.ticketNumber?.trim() || "",
  }));

  if (flight.showEticket) {
    const missing = merged.find((p) => !p.ticketNumber);
    if (missing) {
      throw new Error("E-ticket number is required for all passengers on international e-ticket bookings");
    }
  }

  if (hasIncoming) {
    await prisma.flightBooking.update({
      where: { bookingId },
      data: { passengers: merged },
    });
  }
}

export async function confirmBookingPnr(
  bookingId: string,
  pnr: string,
  supplierRef: string | undefined,
  userId: string,
  secondaryPnr?: string,
  ticketNumbers?: string[]
) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { documents: true, hotelBooking: true, flightBooking: true },
  });
  if (!booking) throw new Error("Booking not found");

  const isInitialConfirm = ["PROCESSING", "FAILED"].includes(booking.status);
  const isResume =
    booking.status === "CONFIRMED" && booking.documents.length === 0;
  const isHotelSupplierConfirm =
    booking.productType === "HOTEL" &&
    booking.status === "TICKET_SENT" &&
    !booking.hotelBooking?.confirmationNo;

  if (!isInitialConfirm && !isResume && !isHotelSupplierConfirm) {
    if (booking.status === "TICKET_SENT" && booking.productType !== "HOTEL") {
      throw new Error("Ticket already sent for this booking");
    }
    if (booking.status === "TICKET_SENT" && booking.hotelBooking?.confirmationNo) {
      throw new Error("Supplier confirmation already added for this booking");
    }
    throw new Error("Booking cannot be confirmed in current status");
  }

  let updated = booking;

  if (isInitialConfirm || isHotelSupplierConfirm) {
    updated = await prisma.booking.update({
      where: { id: bookingId },
      data: {
        pnr,
        supplierRef,
        status: booking.productType === "HOTEL" ? "TICKET_SENT" : "CONFIRMED",
        confirmedAt: new Date(),
      },
      include: { customer: true, documents: true, hotelBooking: true, flightBooking: true },
    });

    if (booking.productType === "HOTEL") {
      await prisma.hotelBooking.updateMany({
        where: { bookingId },
        data: { confirmationNo: pnr },
      });
    }

    if (booking.productType === "FLIGHT" && booking.flightBooking) {
      await upsertAirlineProfile({
        name: booking.flightBooking.airline,
        iataCode: resolveAirlineIata(booking.flightBooking.airline) || undefined,
        logoUrl: booking.flightBooking.airlineLogoUrl || undefined,
      });
      if (secondaryPnr) {
        await prisma.flightBooking.update({
          where: { bookingId },
          data: { secondaryPnr },
        });
      }
    }

    await logActivity({
      bookingId,
      userId,
      action: "PNR_CONFIRMED",
      details: { pnr, supplierRef },
    });
  }

  if (booking.productType === "FLIGHT") {
    await applyFlightPassengerTicketNumbers(bookingId, ticketNumbers);
  }

  const documents = await generateBookingDocuments(bookingId, userId);
  await prisma.booking.update({
    where: { id: bookingId },
    data: { status: "TICKET_SENT" },
  });
  await sendBookingNotifications(bookingId, "booking_confirmed", {
    documentPaths: documents.map((doc) => doc.storagePath),
    userId,
  });

  if (booking.productType === "HOTEL") {
    try {
      // Auto-send only when Extra Services was opted at booking create (not if added later via edit).
      await notifyHotelExtraServices(bookingId, {
        userId,
        force: true,
        requireRequestedAtCreate: true,
      });
    } catch (error) {
      console.error("[hotel-extra-services] notify failed after hotel confirm", error);
    }
  }

  return prisma.booking.findUnique({
    where: { id: bookingId },
    include: { customer: true },
  });
}

export async function sendItineraryWithPnr(
  bookingId: string,
  pnr: string,
  userId: string,
  secondaryPnr?: string,
  ticketNumbers?: string[]
) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { flightBooking: true },
  });
  if (!booking) throw new Error("Booking not found");
  if (booking.productType !== "FLIGHT") {
    throw new Error("Itinerary send is only available for flight bookings");
  }

  await prisma.booking.update({
    where: { id: bookingId },
    data: { pnr, supplierRef: booking.supplierRef },
  });

  if (secondaryPnr && booking.flightBooking) {
    await prisma.flightBooking.update({
      where: { bookingId },
      data: { secondaryPnr },
    });
  }

  if (booking.flightBooking) {
    await upsertAirlineProfile({
      name: booking.flightBooking.airline,
      iataCode: resolveAirlineIata(booking.flightBooking.airline) || undefined,
    });
  }

  await applyFlightPassengerTicketNumbers(bookingId, ticketNumbers);

  const documents = await generateBookingDocuments(bookingId, userId);
  await prisma.booking.update({
    where: { id: bookingId },
    data: { status: "TICKET_SENT", confirmedAt: new Date() },
  });
  const notifications = await sendBookingNotifications(bookingId, "booking_confirmed", {
    documentPaths: documents.map((doc) => doc.storagePath),
    userId,
  });

  await logActivity({
    bookingId,
    userId,
    action: "ITINERARY_SENT",
    details: { pnr, secondaryPnr },
  });

  return notifications;
}

export async function resendBookingWhatsApp(bookingId: string, userId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, status: true, pnr: true, productType: true },
  });
  if (!booking) throw new Error("Booking not found");

  await generateBookingDocuments(bookingId, userId);

  const mode =
    ["CONFIRMED", "TICKET_SENT"].includes(booking.status) || booking.pnr
      ? "confirmed"
      : "itinerary";

  const { sendBookingWhatsApp } = await import("./notification.service");
  const result = await sendBookingWhatsApp(bookingId, mode, userId);

  await logActivity({
    bookingId,
    userId,
    action: "WHATSAPP_RESENT",
    details: {
      mode,
      success: Boolean(result && "success" in result ? result.success : false),
      error: result && "error" in result ? result.error : undefined,
    },
  });

  if (result && "skipped" in result && result.skipped) {
    throw new Error(result.error || "WhatsApp was not sent");
  }
  if (!result || result.success === false) {
    throw new Error(result?.error || "Failed to send WhatsApp message");
  }

  return result;
}

export async function resendBookingEmail(bookingId: string, userId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { documents: true },
  });
  if (!booking) throw new Error("Booking not found");

  const documents = await generateBookingDocuments(bookingId, userId);

  const templateKey =
    ["CONFIRMED", "TICKET_SENT"].includes(booking.status) || booking.pnr
      ? "booking_confirmed"
      : booking.productType === "FLIGHT"
        ? "itinerary_voucher"
        : "held_processing";

  const results = await sendBookingNotifications(bookingId, templateKey, {
    documentPaths: documents.map((doc) => doc.storagePath),
    userId,
  });

  const email = results.email as { success?: boolean; skipped?: boolean; error?: string } | undefined;
  if (email?.skipped) {
    throw new Error("Customer has no email address - add an email on the customer profile.");
  }
  if (email && email.success === false) {
    throw new Error(email.error || "Failed to send email");
  }

  await logActivity({
    bookingId,
    userId,
    action: "NOTIFICATIONS_RESENT",
    details: { template: templateKey, channels: ["email", "whatsapp"] },
  });

  return results;
}

export async function getDashboardStats() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);

  const brandId = await getActiveDbBrand();
  const brandFilter = { brandId };

  const [
    todayBookings,
    yesterdayBookings,
    processingCount,
    pendingPnr,
    revenue,
    weekRevenue,
    confirmedCount,
    ticketSentCount,
    totalBookings,
    byChannel,
    byProduct,
    byStatus,
    processingQueue,
    recentBookings,
    recentActivity,
    weekBookings,
  ] = await Promise.all([
    prisma.booking.count({ where: { ...brandFilter, createdAt: { gte: today } } }),
    prisma.booking.count({
      where: { ...brandFilter, createdAt: { gte: yesterday, lt: today } },
    }),
    prisma.booking.count({ where: { ...brandFilter, status: "PROCESSING" } }),
    prisma.booking.count({ where: { ...brandFilter, status: "PROCESSING", pnr: null } }),
    prisma.booking.aggregate({
      where: { ...brandFilter, paymentStatus: "PAID" },
      _sum: { totalAmount: true },
    }),
    prisma.booking.aggregate({
      where: { ...brandFilter, paymentStatus: "PAID", createdAt: { gte: weekAgo } },
      _sum: { totalAmount: true },
    }),
    prisma.booking.count({ where: { ...brandFilter, status: "CONFIRMED" } }),
    prisma.booking.count({ where: { ...brandFilter, status: "TICKET_SENT" } }),
    prisma.booking.count({ where: brandFilter }),
    prisma.booking.groupBy({ by: ["channel"], where: brandFilter, _count: true }),
    prisma.booking.groupBy({ by: ["productType"], where: brandFilter, _count: true }),
    prisma.booking.groupBy({ by: ["status"], where: brandFilter, _count: true }),
    prisma.booking.findMany({
      where: { ...brandFilter, status: "PROCESSING" },
      include: { customer: true },
      orderBy: { createdAt: "asc" },
      take: 8,
    }),
    prisma.booking.findMany({
      where: brandFilter,
      include: { customer: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.activityLog.findMany({
      where: { booking: brandFilter },
      include: {
        user: { select: { name: true } },
        booking: { select: { id: true, publicRef: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.booking.findMany({
      where: { ...brandFilter, createdAt: { gte: weekAgo }, paymentStatus: "PAID" },
      select: { createdAt: true, totalAmount: true },
    }),
  ]);

  const revenueByDay: { date: string; label: string; revenue: number; bookings: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];
    const dayBookings = weekBookings.filter(
      (b) => b.createdAt.toISOString().split("T")[0] === dateStr
    );
    revenueByDay.push({
      date: dateStr,
      label: d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }),
      revenue: dayBookings.reduce((s, b) => s + Number(b.totalAmount), 0),
      bookings: dayBookings.length,
    });
  }

  return {
    todayBookings,
    yesterdayBookings,
    processingCount,
    pendingPnr,
    totalRevenue: Number(revenue._sum.totalAmount || 0),
    weekRevenue: Number(weekRevenue._sum.totalAmount || 0),
    confirmedCount,
    ticketSentCount,
    totalBookings,
    byChannel: byChannel.map((c) => ({ name: c.channel, value: c._count })),
    byProduct: byProduct.map((p) => ({ name: p.productType, value: p._count })),
    byStatus: byStatus.map((s) => ({ name: s.status, value: s._count })),
    processingQueue,
    recentBookings,
    recentActivity,
    revenueByDay,
  };
}
