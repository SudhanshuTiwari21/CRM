import { format } from "date-fns";
import { prisma } from "@/lib/db";
import { fromDbBrand, getAgencySettings } from "@/lib/brand-context";
import { getBookingCustomerContact } from "@/lib/cash-customer";
import { sendWhatsAppTemplate } from "@/lib/whatsapp";
import { whatsappTemplateGuestName, whatsappTemplateValue } from "@/lib/whatsapp-messages";
import { computeB2BNetRefund } from "@/lib/cancellation-category";
import {
  WHATSAPP_CANCELLATION_TEMPLATE,
  WHATSAPP_FLIGHT_DELAY_TEMPLATE,
  WHATSAPP_SUPPORT_TICKET_TEMPLATE,
  WHATSAPP_VISA_CASE_TEMPLATE,
} from "@/lib/whatsapp-templates";
import { parseVisaTrackingHistory, visaCaseStatusLabel } from "@/lib/visa-tracking";
import type { FlightSegment } from "@/types/booking";
import type { WebhookEvent } from "flightbyte";
import type { CrmBrand, FlightWatchBooking } from "@prisma/client";

function amountLabel(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function timeLabel(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return format(date, "dd-MMM-yyyy HH:mm");
}

export function shouldSendVisaCaseWhatsApp(
  before: { trackingEnabled: boolean; caseStatus: string } | null,
  after: { trackingEnabled: boolean; caseStatus: string }
) {
  if (!after.trackingEnabled) return false;
  if (!before?.trackingEnabled) return true;
  return before.caseStatus !== after.caseStatus;
}

export async function sendVisaCaseUpdateWhatsApp(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { customer: true, visaBooking: true },
  });
  if (!booking?.visaBooking?.trackingEnabled) {
    return { success: false, skipped: true, error: "Visa tracking is off" };
  }

  const contact = getBookingCustomerContact(booking);
  if (!contact.phone?.trim()) {
    return { success: false, skipped: true, error: "Customer has no phone number" };
  }

  const agency = await getAgencySettings(fromDbBrand(booking.brandId));
  const visa = booking.visaBooking;
  const latest = parseVisaTrackingHistory(visa.trackingHistory).at(-1);

  return sendWhatsAppTemplate({
    to: contact.phone,
    bookingId: booking.id,
    brandId: fromDbBrand(booking.brandId),
    template: WHATSAPP_VISA_CASE_TEMPLATE,
    templateName: WHATSAPP_VISA_CASE_TEMPLATE,
    bodyParams: [
      whatsappTemplateGuestName(contact.name || booking.customer.name),
      agency?.companyName || "Book to Roam",
      booking.publicRef,
      visa.destinationCountry,
      visaCaseStatusLabel(visa.caseStatus),
      visa.trackingNumber || visa.applicationRef || "-",
      latest?.note || `Status updated to ${visaCaseStatusLabel(visa.caseStatus)}`,
    ].map(whatsappTemplateValue),
  });
}

export async function sendCancellationWhatsApp(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      customer: true,
      flightBooking: true,
      hotelBooking: true,
      cancellation: true,
    },
  });
  if (!booking?.cancellation) {
    return { success: false, skipped: true, error: "Cancellation not found" };
  }

  const contact = getBookingCustomerContact(booking);
  if (!contact.phone?.trim()) {
    return { success: false, skipped: true, error: "Customer has no phone number" };
  }

  const agency = await getAgencySettings(fromDbBrand(booking.brandId));
  const segments = (booking.flightBooking?.segments as unknown as FlightSegment[]) || [];
  const route = segments.length
    ? `${segments[0]?.fromAirport || ""}-${segments[segments.length - 1]?.toAirport || ""}`
    : "";
  const product =
    booking.productType === "HOTEL"
      ? `Hotel ${booking.hotelBooking?.propertyName || ""}`.trim()
      : `Flight ${booking.flightBooking?.airline || ""} ${route}`.trim();
  const reference =
    booking.hotelBooking?.confirmationNo || booking.pnr || booking.publicRef;
  const refund =
    booking.cancellation.category === "B2B"
      ? computeB2BNetRefund(
          Number(booking.cancellation.airlineRefund || 0),
          Number(booking.cancellation.supplierCharges || 0),
          Number(booking.cancellation.agencyCharges || 0)
        )
      : Number(booking.cancellation.customerRefund || 0);

  return sendWhatsAppTemplate({
    to: contact.phone,
    bookingId: booking.id,
    brandId: fromDbBrand(booking.brandId),
    template: WHATSAPP_CANCELLATION_TEMPLATE,
    templateName: WHATSAPP_CANCELLATION_TEMPLATE,
    bodyParams: [
      whatsappTemplateGuestName(contact.name || booking.customer.name),
      agency?.companyName || "Book to Roam",
      booking.publicRef,
      product || booking.productType,
      reference,
      booking.cancellation.reason,
      amountLabel(Math.max(refund, 0)),
    ].map(whatsappTemplateValue),
  });
}

const DELAY_CHANGE_TYPES = new Set([
  "delay.increased",
  "delay.decreased",
  "departure.estimated.changed",
  "arrival.estimated.changed",
  "flight.cancelled",
  "flight.diverted",
]);

export function isFlightDelayWhatsAppEvent(event: WebhookEvent) {
  if (event.type === "subscription.test") return false;
  const changeTypes = event.changes?.map((change) => change.type) ?? [];
  if (changeTypes.some((type) => DELAY_CHANGE_TYPES.has(type))) return true;
  if (event.type === "flight.cancelled" || event.type === "flight.diverted") return true;
  return Boolean(event.flight?.status?.delayed);
}

export async function sendFlightDelayWhatsApp(watch: FlightWatchBooking, event: WebhookEvent) {
  let phone = watch.customerPhone?.trim() || "";
  let bookingRef = watch.publicRef;
  let customerName = watch.customerName;

  if (watch.bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: watch.bookingId },
      include: { customer: true },
    });
    if (booking) {
      const contact = getBookingCustomerContact(booking);
      phone = phone || contact.phone?.trim() || "";
      bookingRef = booking.publicRef;
      customerName = contact.name || booking.customer.name || customerName;
    }
  }

  if (!phone) {
    return { success: false, skipped: true, error: "Customer has no phone number" };
  }

  const agency = await getAgencySettings(fromDbBrand(watch.brandId));
  const departure = event.flight?.departure as
    | { delayMinutes?: number | null; estimated?: string | null; scheduled?: string | null }
    | undefined;
  const delayMinutes = departure?.delayMinutes;
  const route =
    watch.origin && watch.destination ? `${watch.origin}-${watch.destination}` : watch.flightKey || "-";

  return sendWhatsAppTemplate({
    to: phone,
    bookingId: watch.bookingId || undefined,
    brandId: fromDbBrand(watch.brandId),
    template: WHATSAPP_FLIGHT_DELAY_TEMPLATE,
    templateName: WHATSAPP_FLIGHT_DELAY_TEMPLATE,
    bodyParams: [
      whatsappTemplateGuestName(customerName),
      agency?.companyName || "Book to Roam",
      bookingRef,
      `${watch.carrier}${watch.flightNumber}`,
      route,
      event.flight?.status?.label || event.changes?.[0]?.message || "Delayed",
      delayMinutes != null ? `${delayMinutes} min` : "Updated",
      timeLabel(departure?.estimated || departure?.scheduled || watch.departureDate),
    ].map(whatsappTemplateValue),
  });
}

function supportReplyPreview(body: string) {
  const text = whatsappTemplateValue(body);
  return text.length > 900 ? `${text.slice(0, 897)}...` : text;
}

export async function sendSupportTicketReplyWhatsApp(params: {
  brandId: CrmBrand;
  customerName: string;
  customerEmail: string;
  customerId?: string | null;
  reference: string;
  subject: string;
  body: string;
}) {
  const customer =
    (params.customerId
      ? await prisma.customer.findFirst({
          where: { id: params.customerId, brandId: params.brandId },
          select: { id: true, name: true, phone: true },
        })
      : null) ||
    (await prisma.customer.findFirst({
      where: { brandId: params.brandId, email: { equals: params.customerEmail, mode: "insensitive" } },
      select: { id: true, name: true, phone: true },
    }));

  const phone = customer?.phone?.trim() || "";
  if (!phone) {
    return { success: false, skipped: true, error: "Customer has no phone number", customerId: customer?.id || null };
  }

  const agency = await getAgencySettings(fromDbBrand(params.brandId));
  const result = await sendWhatsAppTemplate({
    to: phone,
    brandId: fromDbBrand(params.brandId),
    template: WHATSAPP_SUPPORT_TICKET_TEMPLATE,
    templateName: WHATSAPP_SUPPORT_TICKET_TEMPLATE,
    bodyParams: [
      whatsappTemplateGuestName(customer?.name || params.customerName),
      agency?.companyName || "Book to Roam",
      params.reference,
      params.subject,
      supportReplyPreview(params.body),
    ].map(whatsappTemplateValue),
  });

  return { ...result, customerId: customer?.id || null, phone };
}
