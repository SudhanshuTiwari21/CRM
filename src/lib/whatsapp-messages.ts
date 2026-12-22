import { format } from "date-fns";
import type { ActivityBooking, AgencySettings, Booking, Customer, FlightBooking, HotelBooking, BusBooking, VisaBooking } from "@prisma/client";
import type { FlightSegment } from "@/types/booking";
import {
  buildFullRoute,
  buildSectorLegs,
  buildSectorSummary,
  connectionGapText,
  connectionGapTitle,
  itineraryBadgeLabel,
  layoverDisplay,
} from "@/lib/flight-layover";

function firstName(name: string) {
  const part = name.trim().split(/\s+/)[0];
  return part || "Guest";
}

const NAME_TITLES = new Set(["mr", "mrs", "ms", "miss", "dr", "mx", "m/s"]);

/** Name for approved template variable {{1}}. Titles such as Mr are skipped. */
export function whatsappTemplateGuestName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Guest";
  const title = parts[0].replace(/\./g, "").toLowerCase();
  if (title === "m/s" && parts.length > 1) return parts.slice(1).join(" ");
  if (NAME_TITLES.has(title) && parts[1]) return parts[1];
  return parts[0];
}

export function whatsappTemplateValue(value: string | number | null | undefined) {
  const text = String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text || "-";
}

function templateDate(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "-";
  return format(d, "dd-MMM-yyyy");
}

function templateAmount(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function flightRoute(segments: FlightSegment[], tripType?: string | null) {
  return buildSector(segments, tripType) || buildFullRoute(segments) || "-";
}

function flightTravelDate(segments: FlightSegment[]) {
  const first = segments[0];
  if (!first?.departureAt) return "-";
  return templateDate(first.departureAt);
}

/** Body variables {{1}}..{{8}} for the approved booking_confirmation template. */
export function buildFlightTemplateParams(params: {
  booking: Booking;
  customer: Customer;
  flight: FlightBooking;
  itinerary?: boolean;
}) {
  const { booking, customer, flight } = params;
  const segments = flight.segments as unknown as FlightSegment[];
  const passengers = flight.passengers as unknown as { firstName: string; lastName: string }[];
  const pnr = params.itinerary
    ? "Pending"
    : [booking.pnr, flight.secondaryPnr].filter(Boolean).join(" / ") || "Pending";

  return [
    whatsappTemplateGuestName(customer.name),
    booking.publicRef,
    pnr,
    flight.airline || "-",
    flightRoute(segments, flight.tripType),
    flightTravelDate(segments),
    String(passengers.length || 1),
    templateAmount(Number(booking.totalAmount)),
  ].map(whatsappTemplateValue);
}

export function buildHotelTemplateParams(params: {
  booking: Booking;
  customer: Customer;
  hotel: HotelBooking;
}) {
  const { booking, customer, hotel } = params;
  const guests = Array.isArray(hotel.guests) ? hotel.guests.length : hotel.adultsCount + hotel.childrenCount;
  return [
    whatsappTemplateGuestName(customer.name),
    booking.publicRef,
    hotel.confirmationNo || booking.pnr || "Pending",
    hotel.propertyName,
    hotel.city || hotel.propertyAddress,
    templateDate(hotel.checkIn),
    String(guests || 1),
    templateAmount(Number(booking.totalAmount)),
  ].map(whatsappTemplateValue);
}

export function buildBusTemplateParams(params: {
  booking: Booking;
  customer: Customer;
  bus: BusBooking;
}) {
  const { booking, customer, bus } = params;
  const passengers = Array.isArray(bus.passengers) ? bus.passengers.length : 1;
  return [
    whatsappTemplateGuestName(customer.name),
    booking.publicRef,
    booking.pnr || "Pending",
    bus.operator,
    bus.route,
    templateDate(bus.departureAt),
    String(passengers || 1),
    templateAmount(Number(booking.totalAmount)),
  ].map(whatsappTemplateValue);
}

export function buildVisaTemplateParams(params: {
  booking: Booking;
  customer: Customer;
  visa: VisaBooking;
}) {
  const { booking, customer, visa } = params;
  const applicants = Array.isArray(visa.applicants) ? visa.applicants.length : 1;
  return [
    whatsappTemplateGuestName(customer.name),
    booking.publicRef,
    visa.applicationRef || booking.pnr || "Pending",
    visa.destinationCountry,
    visa.visaType,
    visa.travelFrom ? templateDate(visa.travelFrom) : "-",
    String(applicants || 1),
    templateAmount(Number(booking.totalAmount)),
  ].map(whatsappTemplateValue);
}

export function buildActivityTemplateParams(params: {
  booking: Booking;
  customer: Customer;
  activity: ActivityBooking;
}) {
  const { booking, customer, activity } = params;
  const tickets = Array.isArray(activity.tickets) ? activity.tickets.length : 1;
  return [
    whatsappTemplateGuestName(customer.name),
    booking.publicRef,
    activity.bookingReference || booking.pnr || "Pending",
    activity.activityName,
    activity.transferType,
    templateDate(activity.travelDate),
    String(tickets || 1),
    templateAmount(Number(booking.totalAmount)),
  ].map(whatsappTemplateValue);
}

export function buildGenericTemplateParams(params: {
  booking: Booking;
  customer: Customer;
}) {
  const { booking, customer } = params;
  return [
    whatsappTemplateGuestName(customer.name),
    booking.publicRef,
    booking.pnr || "Pending",
    booking.productType,
    "-",
    templateDate(booking.createdAt),
    "1",
    templateAmount(Number(booking.totalAmount)),
  ].map(whatsappTemplateValue);
}

export function formatTemplateLogBody(templateName: string, values: string[], filename?: string) {
  if (templateName !== "booking_confirmation" && templateName !== "booking_confirmed" && templateName !== "itinerary_voucher") {
    return [
      `Template: ${templateName}`,
      filename ? `Document: ${filename}` : null,
      ...values.map((value, index) => `{{${index + 1}}}: ${value}`),
    ]
      .filter((line) => line !== null)
      .join("\n");
  }

  const lines = [
    `Template: ${templateName}`,
    filename ? `Document: ${filename}` : null,
    `Dear ${values[0]},`,
    `Booking ID: ${values[1]}`,
    `PNR: ${values[2]}`,
    `Airline: ${values[3]}`,
    `Route: ${values[4]}`,
    `Travel Date: ${values[5]}`,
    `Passengers: ${values[6]}`,
    `Amount: ${values[7]}`,
  ];
  return lines.filter((line) => line !== null).join("\n");
}

function formatWhatsAppDate(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date;
  return format(d, "dd-MMM-yyyy, EEEE");
}

function mapsDirectionsUrl(address: string, city?: string | null) {
  const query = [address, city].filter(Boolean).join(", ");
  return `http://maps.google.com/maps?q=${encodeURIComponent(query)}`;
}

function formatInr(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function buildSector(segments: FlightSegment[], tripType?: string | null) {
  return buildSectorSummary(segments, tripType);
}

function buildTravelDate(segments: FlightSegment[]) {
  const first = segments[0];
  if (!first?.departureAt) return "-";
  return formatWhatsAppDate(first.departureAt);
}

export function buildHotelConfirmedMessage(params: {
  agency: AgencySettings;
  booking: Booking;
  customer: Customer;
  hotel: HotelBooking;
}) {
  const { agency, booking, customer, hotel } = params;
  const propertyLabel = hotel.city ? `${hotel.propertyName}, ${hotel.city}` : hotel.propertyName;
  const directions = mapsDirectionsUrl(hotel.propertyAddress, hotel.city);
  const propertyPhone = hotel.propertyPhone?.trim() || "-";

  const cancellation =
    hotel.includeCancellationPolicy && hotel.cancellationPolicy
      ? hotel.cancellationPolicy
      : hotel.cancellationPolicy || "Please contact us for cancellation terms.";

  const lines = [
    `*Dear ${firstName(customer.name)}*,`,
    "",
    `Thank you for choosing ${agency.companyName}. Your booking for ${propertyLabel} is *confirmed* 👍`,
    "",
    `*Booking ID*: ${booking.publicRef}`,
    "",
    `*Property Name*: ${propertyLabel}`,
    "",
    `*Check-in Date & Time*: ${formatWhatsAppDate(hotel.checkIn)}, ${hotel.checkInTime} (Destination Time)`,
    "",
    `*Check-out Date & Time*: ${formatWhatsAppDate(hotel.checkOut)}, ${hotel.checkOutTime} (Destination Time)`,
    "",
    `*Room Type*: ${hotel.roomType} • ${hotel.nights} night(s) • ${hotel.roomsCount} room(s)`,
    "",
    `*Property Directions*: ${directions}`,
    "",
    `*Property Phone Number*: ${propertyPhone}`,
    "",
    `*Cancellation Policy*: ${cancellation}`,
    "",
    hotel.inclusions ? `*Inclusions*: ${hotel.inclusions}` : null,
    "",
    `*Amount*: ${formatInr(Number(booking.totalAmount))}`,
    "",
    "Your voucher and invoice have been sent to your email.",
    "",
    "We wish you a comfortable stay",
    "",
    `Team ${agency.companyName}`,
  ];

  return lines.filter((l) => l !== null).join("\n");
}

export function buildFlightConfirmedMessage(params: {
  agency: AgencySettings;
  booking: Booking;
  customer: Customer;
  flight: FlightBooking;
}) {
  const { agency, booking, customer, flight } = params;
  const segments = flight.segments as unknown as FlightSegment[];
  const passengers = flight.passengers as unknown as { firstName: string; lastName: string }[];
  const paxCount = passengers.length;

  const lines = [
    `*Dear ${firstName(customer.name)}*,`,
    "",
    `Thank you for choosing ${agency.companyName}. Your flight booking is *confirmed* 👍`,
    "",
    `*Booking ID*: ${booking.publicRef}`,
    "",
    `*PNR*: ${booking.pnr || "-"}`,
    flight.secondaryPnr ? `*Return PNR*: ${flight.secondaryPnr}` : null,
    "",
    `*Airline*: ${flight.airline}`,
    "",
    `*Route*: ${buildFullRoute(segments)} (${itineraryBadgeLabel(flight.tripType, segments)})`,
    "",
    `*Sector*: ${buildSector(segments, flight.tripType)}`,
    "",
    ...buildSectorLegs(segments, flight.tripType).map(
      (leg) => `*${leg.label}*: ${leg.sector} - ${leg.cities}${leg.date ? ` (${leg.date})` : ""}`
    ),
    "",
    `*Travel Date*: ${buildTravelDate(segments)}`,
    (() => {
      if (flight.tripType === "ROUND_TRIP" || segments.length < 2) return null;
      const connectionIndex = segments.findIndex((segment, index) =>
        index < segments.length - 1 &&
        (flight.tripType !== "MULTI_CITY" ||
          typeof segment.connectionAfter !== "boolean" ||
          segment.connectionAfter)
      );
      if (connectionIndex < 0) return null;
      return `*Layover*: ${layoverDisplay(segments[connectionIndex], segments[connectionIndex + 1]) || "See e-ticket for connection details"}`;
    })(),
    "",
    `*Passengers*: ${paxCount}`,
    "",
    `*Amount*: ${formatInr(Number(booking.totalAmount))}`,
    "",
    "Your e-ticket and invoice have been sent to your email.",
    "",
    "We wish you a pleasant journey",
    "",
    `Team ${agency.companyName}`,
  ];

  return lines.filter((l) => l !== null).join("\n");
}

export function buildFlightItineraryMessage(params: {
  agency: AgencySettings;
  booking: Booking;
  customer: Customer;
  flight: FlightBooking;
}) {
  const { agency, booking, customer, flight } = params;
  const segments = flight.segments as unknown as FlightSegment[];
  const passengers = flight.passengers as unknown as { firstName: string; lastName: string }[];
  const paxCount = passengers.length;

  const lines = [
    `*Dear ${firstName(customer.name)}*,`,
    "",
    `Thank you for choosing ${agency.companyName}. Your flight *itinerary* is ready ✈️`,
    "",
    `*Booking ID*: ${booking.publicRef}`,
    "",
    `*PNR*: Pending - will be shared once confirmed`,
    "",
    `*Airline*: ${flight.airline}`,
    "",
    `*Route*: ${buildFullRoute(segments)} (${itineraryBadgeLabel(flight.tripType, segments)})`,
    "",
    `*Sector*: ${buildSector(segments, flight.tripType)}`,
    "",
    `*Travel Date*: ${buildTravelDate(segments)}`,
    "",
    `*Passengers*: ${paxCount}`,
    "",
    `*Amount*: ${formatInr(Number(booking.totalAmount))}`,
    "",
    ...(flight.includeCancellationPolicy && flight.cancellationPolicy
      ? [`*Cancellation Policy*: ${flight.cancellationPolicy}`, ""]
      : []),
    "Your booking voucher and invoice have been sent to your email.",
    "",
    "We will send a separate confirmation with your PNR once the airline confirms.",
    "",
    `Team ${agency.companyName}`,
  ];

  return lines.join("\n");
}

export function buildBusConfirmedMessage(params: {
  agency: AgencySettings;
  booking: Booking;
  customer: Customer;
  bus: BusBooking;
}) {
  const { agency, booking, customer, bus } = params;
  const passengers = bus.passengers as unknown as { name: string; seat: string }[];

  const lines = [
    `*Dear ${firstName(customer.name)}*,`,
    "",
    `Thank you for choosing ${agency.companyName}. Your bus booking is *confirmed* 👍`,
    "",
    `*Booking ID*: ${booking.publicRef}`,
    "",
    `*Operator*: ${bus.operator}`,
    "",
    `*Route*: ${bus.route}`,
    "",
    `*Boarding*: ${bus.boardingPoint}`,
    "",
    `*Dropping*: ${bus.droppingPoint}`,
    "",
    `*Departure*: ${formatWhatsAppDate(bus.departureAt)}`,
    "",
    `*Passengers*: ${passengers.map((p) => `${p.name} (Seat ${p.seat})`).join(", ")}`,
    "",
    `*Amount*: ${formatInr(Number(booking.totalAmount))}`,
    "",
    "Your ticket and invoice have been sent to your email.",
    "",
    "We wish you a safe journey",
    "",
    `Team ${agency.companyName}`,
  ];

  return lines.join("\n");
}

export function buildVisaConfirmedMessage(params: {
  agency: AgencySettings;
  booking: Booking;
  customer: Customer;
  visa: VisaBooking;
}) {
  const { agency, booking, customer, visa } = params;
  const applicants = visa.applicants as unknown as { firstName: string; lastName?: string }[];

  return [
    `*Dear ${firstName(customer.name)}*,`,
    "",
    `Thank you for choosing ${agency.companyName}. Your visa application is *booked* 👍`,
    "",
    `*Booking ID*: ${booking.publicRef}`,
    "",
    `*Destination*: ${visa.destinationCountry}`,
    "",
    `*Visa Type*: ${visa.visaType}`,
    "",
    `*Applicants*: ${applicants.map((p) => [p.firstName, p.lastName].filter(Boolean).join(" ")).join(", ") || "-"}`,
    visa.applicationRef ? `*Application Ref*: ${visa.applicationRef}` : null,
    "",
    `*Amount*: ${formatInr(Number(booking.totalAmount))}`,
    "",
    "Your visa voucher and invoice have been sent to your email.",
    "",
    `Team ${agency.companyName}`,
  ]
    .filter((l) => l !== null)
    .join("\n");
}

export function buildGenericConfirmedMessage(params: {
  agency: AgencySettings;
  booking: Booking;
  customer: Customer;
}) {
  const { agency, booking, customer } = params;

  return [
    `*Dear ${firstName(customer.name)}*,`,
    "",
    `Thank you for choosing ${agency.companyName}. Your ${booking.productType.toLowerCase()} booking is *confirmed* 👍`,
    "",
    `*Booking ID*: ${booking.publicRef}`,
    booking.pnr ? `*PNR / Confirmation*: ${booking.pnr}` : null,
    "",
    `*Amount*: ${formatInr(Number(booking.totalAmount))}`,
    "",
    "Your documents have been sent to your email.",
    "",
    `Team ${agency.companyName}`,
  ]
    .filter((l) => l !== null)
    .join("\n");
}
