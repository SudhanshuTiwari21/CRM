import { fromDbAddonType } from "@/lib/flight-addon";
import { getReturnLegStartIndex, inferMultiCityConnections } from "@/lib/flight-layover";
import { migrateLegacyPassengerSeatsToSegments } from "@/lib/flight-seats";
import { toDatetimeLocalValue } from "@/lib/flight-datetime";
import { normalizeHotelRooms, totalsFromHotelRooms } from "@/lib/hotel-rooms";
import { BAGGAGE_PRESETS, CABIN_BAGGAGE_PRESETS } from "@/lib/constants/flight";
import { getBookingCustomerContact, isCashWalkInPhone } from "@/lib/cash-customer";
import { splitCustomerName } from "@/lib/utils";
import type { ActivityTicket, FlightPassenger, FlightSegment, HotelGuest, VisaApplicant } from "@/types/booking";
import { ACTIVITY_DEFAULT_TERMS } from "@/lib/constants";

export type CloneProductType = "FLIGHT" | "HOTEL" | "BUS" | "VISA" | "ACTIVITY";

type CloneCustomer = {
  id?: string;
  type?: string | null;
  name: string;
  phone: string;
  email?: string | null;
  pan?: string | null;
  gstin?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
};

export type CloneBookingSource = {
  id: string;
  publicRef: string;
  productType: CloneProductType;
  billingType: string;
  totalAmount: unknown;
  internalNotes?: string | null;
  pnr?: string | null;
  metadata?: unknown;
  customerId: string;
  customer: CloneCustomer;
  flightBooking?: Record<string, unknown> | null;
  hotelBooking?: Record<string, unknown> | null;
  busBooking?: Record<string, unknown> | null;
  visaBooking?: Record<string, unknown> | null;
  activityBooking?: Record<string, unknown> | null;
};

function num(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function text(value: unknown) {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function toDateInput(value: unknown) {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function inferPreset(value: string | undefined, presets: readonly string[]) {
  if (!value?.trim()) return presets.includes("7 KG") ? "7 KG" : "";
  return presets.includes(value) ? value : "Custom";
}

function companyNameForForm(name: string) {
  return name.replace(/^(m\/s|messrs)\.?\s+/i, "").trim() || name.trim();
}

function invoiceFields(product: Record<string, unknown> | null | undefined, totalAmount: unknown) {
  return {
    invoiceTaxType: product?.invoiceTaxType === "ITC" ? "ITC" : "NON_ITC",
    buyerGstin: text(product?.buyerGstin),
    baseFare: product?.baseFare != null ? num(product.baseFare) : num(totalAmount),
    serviceCharge: num(product?.serviceCharge),
    serviceChargeGstMode: product?.serviceChargeGstMode === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA",
    discountAmount: num(product?.discountAmount),
    invoiceNarration: text(product?.invoiceNarration),
    msmeNumber: text(product?.msmeNumber),
  };
}

function cloneCustomer(booking: CloneBookingSource) {
  const contact = getBookingCustomerContact({
    billingType: booking.billingType,
    metadata: booking.metadata,
    customer: booking.customer,
  });
  const cash = booking.billingType === "CASH";
  const company = contact.billTo === "COMPANY" || booking.customer.type === "BUSINESS";

  if (cash) {
    const split = company
      ? { title: "Mr", name: companyNameForForm(contact.name) }
      : splitCustomerName(contact.name);
    return {
      billingType: "CASH" as const,
      cashBillTo: company ? ("COMPANY" as const) : ("INDIVIDUAL" as const),
      ledgerBillTo: "INDIVIDUAL" as const,
      ledgerMode: undefined,
      customerId: undefined,
      customer: {
        title: split.title,
        name: split.name,
        contactPerson: contact.contactPerson || "",
        email: contact.email || "",
        phone: contact.phone || "",
        pan: contact.pan || "",
        gstin: contact.gstin || "",
        address: contact.address || "",
        city: contact.city || "",
        state: contact.state || "",
        pincode: contact.pincode || "",
      },
    };
  }

  const existing = Boolean(booking.customerId) && !isCashWalkInPhone(booking.customer.phone);
  const split = company
    ? { title: "Mr", name: companyNameForForm(contact.name) }
    : splitCustomerName(contact.name);

  return {
    billingType: "LEDGER" as const,
    cashBillTo: "INDIVIDUAL" as const,
    ledgerBillTo: company ? ("COMPANY" as const) : ("INDIVIDUAL" as const),
    ledgerMode: existing ? ("EXISTING" as const) : ("NEW" as const),
    customerId: existing ? booking.customerId : undefined,
    customer: {
      title: split.title,
      name: split.name,
      contactPerson: "",
      email: contact.email || "",
      phone: contact.phone || "",
      pan: contact.pan || "",
      gstin: contact.gstin || "",
      address: contact.address || "",
      city: contact.city || "",
      state: contact.state || "",
      pincode: contact.pincode || "",
    },
  };
}

function cloneFlight(booking: CloneBookingSource) {
  const flight = booking.flightBooking || {};
  const rawSegments = (Array.isArray(flight.segments) ? flight.segments : []) as FlightSegment[];
  const passengers = (Array.isArray(flight.passengers) ? flight.passengers : []) as FlightPassenger[];
  const migrated = migrateLegacyPassengerSeatsToSegments(passengers, rawSegments);
  const tripType = (text(flight.tripType) || "ONE_WAY") as
    | "ONE_WAY"
    | "ROUND_TRIP"
    | "MULTI_CITY"
    | "ADDON_SERVICES";
  const segments = tripType === "MULTI_CITY" ? inferMultiCityConnections(migrated) : migrated;
  const airline = text(flight.airline) || "IndiGo";
  const addon = tripType === "ADDON_SERVICES";
  const splitAt = tripType === "ROUND_TRIP" ? getReturnLegStartIndex(segments) : segments.length;

  return {
    ...invoiceFields(flight, booking.totalAmount),
    tripType,
    addonType: fromDbAddonType(
      flight.addonType === "SEAT" || flight.addonType === "FOOD" || flight.addonType === "CUSTOM"
        ? flight.addonType
        : null
    ) || "seat",
    addonCustomLabel: text(flight.addonCustomLabel),
    addonCustomValue: text(flight.addonCustomValue),
    addonFlightNumber:
      segments[0]?.flightNumber && segments[0].flightNumber !== "ADDON" ? segments[0].flightNumber : "",
    addonTravelDate: segments[0]?.departureAt ? toDatetimeLocalValue(segments[0].departureAt) : "",
    cabinClass: (text(flight.cabinClass) || "ECONOMY") as "ECONOMY" | "PREMIUM_ECONOMY" | "BUSINESS",
    fareType: (text(flight.fareType) || "NORMAL") as "NORMAL" | "CORP" | "FLEXI" | "UPFRONT",
    paymentGatewayCharge: num(flight.paymentGatewayCharge),
    // Seat add-ons keep the original ticket PNR. A new ticket booking starts without one.
    pnr: addon ? text(booking.pnr) : "",
    secondaryPnr: "",
    showEticket: Boolean(flight.showEticket),
    showPassengerName: flight.showPassengerName !== false,
    showTravelDate: flight.showTravelDate !== false,
    showJourneyTiming: flight.showJourneyTiming !== false,
    combineInvoicePassengers: Boolean(flight.combineInvoicePassengers),
    checkInAssistance: Boolean(flight.checkInAssistance),
    stopCount: tripType === "ROUND_TRIP" ? Math.max(0, splitAt - 1) : Math.max(0, segments.length - 1),
    returnStopCount: tripType === "ROUND_TRIP" ? Math.max(0, segments.length - splitAt - 1) : 0,
    airline,
    segments: (segments.length ? segments : [{
      flightNumber: "",
      airline,
      fromAirport: "",
      fromCity: "",
      toAirport: "",
      toCity: "",
      departureAt: "",
      arrivalAt: "",
    }]).map((segment, index) => ({
      ...segment,
      airline: airline || segment.airline,
      flightNumber: segment.flightNumber || "",
      fromAirport: segment.fromAirport || "",
      fromCity: segment.fromCity || "",
      toAirport: segment.toAirport || "",
      toCity: segment.toCity || "",
      departureAt: toDatetimeLocalValue(segment.departureAt),
      arrivalAt: toDatetimeLocalValue(segment.arrivalAt),
      pnr: undefined,
      direction: tripType === "ROUND_TRIP" ? (index < splitAt ? "outbound" : "return") : segment.direction,
      seats: segment.seats || [],
    })),
    passengers: (passengers.length ? passengers : [{
      title: "Mr",
      firstName: "",
      lastName: "",
      gender: "Male",
      paxType: "adult" as const,
    }]).map((passenger) => ({
      ...passenger,
      title: passenger.title || "Mr",
      firstName: passenger.firstName || "",
      lastName: passenger.lastName || "",
      gender: passenger.gender || "Male",
      paxType: passenger.paxType || "adult",
      ticketNumber: "",
      baseFare: passenger.baseFare != null ? num(passenger.baseFare) : undefined,
      outboundBaseFare: passenger.outboundBaseFare != null ? num(passenger.outboundBaseFare) : undefined,
      returnBaseFare: passenger.returnBaseFare != null ? num(passenger.returnBaseFare) : undefined,
      seatCharge: passenger.seatCharge != null ? num(passenger.seatCharge) : undefined,
      mealCharge: passenger.mealCharge != null ? num(passenger.mealCharge) : undefined,
      handBaggage: passenger.handBaggage || "7 KG",
      baggagePreset: inferPreset(passenger.checkInBaggage, BAGGAGE_PRESETS),
      cabinBaggagePreset: inferPreset(passenger.handBaggage, CABIN_BAGGAGE_PRESETS),
      dateOfBirth: passenger.dateOfBirth || "",
      passportNumber: passenger.passportNumber || "",
      passportIssuingCountry: passenger.passportIssuingCountry || "",
      passportIssueDate: passenger.passportIssueDate || "",
      passportExpiryDate: passenger.passportExpiryDate || "",
    })),
    cancellationPolicy: text(flight.cancellationPolicy),
    includeCancellationPolicy: Boolean(flight.includeCancellationPolicy),
  };
}

function cloneHotel(booking: CloneBookingSource) {
  const hotel = booking.hotelBooking || {};
  const rooms = normalizeHotelRooms({
    rooms: hotel.rooms,
    roomsCount: num(hotel.roomsCount, 1),
    adultsCount: num(hotel.adultsCount, 1),
    childrenCount: num(hotel.childrenCount),
    guests: hotel.guests,
  });
  const totals = totalsFromHotelRooms(rooms);

  return {
    ...invoiceFields(hotel, booking.totalAmount),
    propertyName: text(hotel.propertyName),
    propertyAddress: text(hotel.propertyAddress),
    city: text(hotel.city),
    country: text(hotel.country),
    propertyPhone: text(hotel.propertyPhone),
    propertyEmail: text(hotel.propertyEmail),
    checkIn: toDateInput(hotel.checkIn),
    checkOut: toDateInput(hotel.checkOut),
    checkInTime: text(hotel.checkInTime) || "02:00 PM",
    checkOutTime: text(hotel.checkOutTime) || "12:00 PM",
    roomType: text(hotel.roomType),
    roomsCount: totals.roomsCount,
    mealPlan: text(hotel.mealPlan) || "ROOM_ONLY",
    roomAmenities: Array.isArray(hotel.roomAmenities) ? hotel.roomAmenities.map(String) : [],
    adultsCount: totals.adultsCount,
    childrenCount: totals.childrenCount,
    guests: totals.guests as HotelGuest[],
    rooms,
    inclusions: text(hotel.inclusions),
    cancellationPolicy: text(hotel.cancellationPolicy),
    includeCancellationPolicy: Boolean(hotel.includeCancellationPolicy),
    agentRemarks: text(hotel.agentRemarks),
    extraServicesOpted: Boolean(hotel.extraServicesOpted),
    extraServicesNotes: text(hotel.extraServicesNotes),
    extraServicesReservationsEmail: text(hotel.extraServicesReservationsEmail),
  };
}

function cloneBus(booking: CloneBookingSource) {
  const bus = booking.busBooking || {};
  const passengers = Array.isArray(bus.passengers)
    ? (bus.passengers as Array<{ name?: string; seat?: string; gender?: string }>)
    : [];
  const seats = Array.isArray(bus.seats)
    ? (bus.seats as Array<{ seatNumber?: string }>)
    : [];

  return {
    operator: text(bus.operator),
    route: text(bus.route),
    boardingPoint: text(bus.boardingPoint),
    droppingPoint: text(bus.droppingPoint),
    departureAt: toDatetimeLocalValue(text(bus.departureAt) || (bus.departureAt instanceof Date ? bus.departureAt.toISOString() : "")),
    arrivalAt: toDatetimeLocalValue(text(bus.arrivalAt) || (bus.arrivalAt instanceof Date ? bus.arrivalAt.toISOString() : "")),
    busPassengers: passengers.length
      ? passengers.map((p) => ({ name: p.name || "", seat: p.seat || "", gender: p.gender }))
      : [{ name: "", seat: "" }],
    seats: seats.length ? seats.map((s) => ({ seatNumber: s.seatNumber || "" })) : [{ seatNumber: "" }],
  };
}

function cloneVisa(booking: CloneBookingSource) {
  const visa = booking.visaBooking || {};
  const applicants = Array.isArray(visa.applicants) ? (visa.applicants as VisaApplicant[]) : [];

  return {
    ...invoiceFields(visa, booking.totalAmount),
    destinationCountry: text(visa.destinationCountry),
    visaType: text(visa.visaType) || "TOURIST",
    entryType: text(visa.entryType) || "SINGLE",
    processingType: text(visa.processingType) || "NORMAL",
    visaNationality: text(visa.nationality) || "Indian",
    applicationRef: "",
    visaNumber: "",
    travelFrom: toDateInput(visa.travelFrom),
    travelTo: toDateInput(visa.travelTo),
    appointmentDate: toDateInput(visa.appointmentDate),
    stayDuration: text(visa.stayDuration),
    visaRemarks: text(visa.remarks),
    trackingEnabled: false,
    caseStatus: "DOCUMENTS_PENDING",
    trackingNumber: "",
    trackingUrl: "",
    trackingNote: "",
    visaApplicants: applicants.length
      ? applicants.map((applicant) => ({
          title: applicant.title || "Mr",
          firstName: applicant.firstName || "",
          lastName: applicant.lastName || "",
          passportNumber: applicant.passportNumber || "",
          dateOfBirth: toDateInput(applicant.dateOfBirth) || applicant.dateOfBirth || "",
          nationality: applicant.nationality || text(visa.nationality) || "Indian",
        }))
      : [{
          title: "Mr",
          firstName: "",
          lastName: "",
          passportNumber: "",
          dateOfBirth: "",
          nationality: "Indian",
        }],
  };
}

function cloneActivity(booking: CloneBookingSource) {
  const activity = booking.activityBooking || {};
  const tickets = Array.isArray(activity.tickets) ? (activity.tickets as ActivityTicket[]) : [];

  return {
    ...invoiceFields(activity, booking.totalAmount),
    activityName: text(activity.activityName),
    bookingReference: "",
    guestTitle: text(activity.guestTitle) || "Mr",
    guestName: text(activity.guestName),
    travelDate: toDateInput(activity.travelDate),
    transferType: text(activity.transferType) || "Without Transfers",
    validTill: toDateInput(activity.validTill),
    duration: text(activity.duration),
    timings: text(activity.timings),
    venueAddress: text(activity.venueAddress),
    mapsUrl: text(activity.mapsUrl),
    terms: text(activity.terms) || ACTIVITY_DEFAULT_TERMS,
    activityTickets: tickets.length
      ? tickets.map((ticket) => ({
          guestName: ticket.guestName || "",
          type: ticket.type || "Adult",
          scanCode: "",
        }))
      : [{ guestName: "", type: "Adult" as const, scanCode: "" }],
  };
}

export function buildCloneWizardPatch(booking: CloneBookingSource) {
  const customer = cloneCustomer(booking);
  const product =
    booking.productType === "HOTEL"
      ? cloneHotel(booking)
      : booking.productType === "BUS"
        ? cloneBus(booking)
        : booking.productType === "VISA"
          ? cloneVisa(booking)
          : booking.productType === "ACTIVITY"
            ? cloneActivity(booking)
            : cloneFlight(booking);

  return {
    productType: booking.productType,
    publicRef: booking.publicRef,
    values: {
      productType: booking.productType,
      ...customer,
      totalAmount: num(booking.totalAmount),
      internalNotes: booking.internalNotes || "",
      ...product,
    },
  };
}
