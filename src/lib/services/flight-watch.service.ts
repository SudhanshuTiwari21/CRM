import { prisma } from "@/lib/db";
import { BadRequestError } from "flightbyte";
import type { WebhookEvent } from "flightbyte";
import type { CrmBrand } from "@prisma/client";
import {
  getFlightByteApiKey,
  getFlightByteWebhookUrl,
  requireFlightByteClient,
} from "@/lib/flightbyte/client";
import {
  normalizeAirportCode,
  normalizeDepartureDate,
  parseFlightIdentity,
} from "@/lib/flightbyte/parse-flight";
import { parseFlightDateTime } from "@/lib/flight-datetime";
import { getBookingCustomerContact } from "@/lib/cash-customer";
import type { FlightPassenger, FlightSegment } from "@/types/booking";
import type { CreateFlightWatchInput } from "@/lib/validators/flight-watch";
import { sendFlightWatchUpdateEmail } from "@/lib/services/flight-watch-email.service";
import {
  isFlightDelayWhatsAppEvent,
  sendFlightDelayWhatsApp,
} from "@/lib/services/whatsapp-notify.service";

export const FLIGHT_TRACKER_DISABLED_MESSAGE =
  "Flight tracker API key is not configured, so flight tracking for this booking is disabled.";
export const FLIGHT_TRACKER_CONFIGURED_MESSAGE =
  "Flight tracker is now configured for this booking.";

export type FlightTrackingResult = {
  configured: boolean;
  started: boolean;
  message: string;
};

function allocateWatchRef() {
  const year = new Date().getFullYear();
  const serial = Math.floor(Math.random() * 900000) + 100000;
  return `FWT-${year}-${serial}`;
}

const DEFAULT_WATCH_EVENTS = [
  "status.changed",
  "flight.departed",
  "flight.arrived",
  "flight.cancelled",
  "flight.diverted",
  "flight.reinstated",
  "departure.gate.changed",
  "departure.terminal.changed",
  "arrival.gate.changed",
  "arrival.terminal.changed",
  "arrival.baggage.changed",
  "departure.estimated.changed",
  "arrival.estimated.changed",
  "delay.increased",
  "delay.decreased",
] as const;

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function departureDateFromSegment(value: string) {
  const parts = parseFlightDateTime(value);
  if (parts) return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
  return normalizeDepartureDate(value);
}

function airportOrUndefined(value?: string | null) {
  const code = value?.trim().toUpperCase() || "";
  if (/^[A-Z]{3}/.test(code)) {
    try {
      return normalizeAirportCode(code.slice(0, 3));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function watchKey(input: {
  carrier: string;
  flightNumber: string;
  departureDate: string;
  origin?: string | null;
  destination?: string | null;
}) {
  return [
    input.carrier,
    input.flightNumber,
    input.departureDate,
    input.origin || "",
    input.destination || "",
  ].join("|");
}

function hasCustomerEmail(email?: string | null) {
  return Boolean(email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()));
}

export async function lookupFlightForWatch(
  input: CreateFlightWatchInput,
  brandId?: CrmBrand
) {
  const identity = parseFlightIdentity({
    airline: input.airline,
    flightNumber: input.flightNumber,
  });
  const date = departureDateFromSegment(input.departureDate);
  const origin = airportOrUndefined(input.origin);
  const destination = airportOrUndefined(input.destination);

  const client = await requireFlightByteClient(brandId);
  try {
    const flight = await client.flights.get({
      carrier: identity.carrier,
      flightNumber: identity.flightNumber,
      date,
      ...(origin ? { origin } : {}),
      ...(destination ? { destination } : {}),
    });
    return { identity, date, origin, destination, flight };
  } catch (error) {
    if (error instanceof BadRequestError && error.legs?.length) {
      throw new Error(
        `Multiple legs for this flight number. Pick origin from: ${error.legs
          .map((l) => `${l.origin}-${l.destination}`)
          .join(", ")}`
      );
    }
    throw error;
  }
}

async function createFlightWatchRecord(params: {
  input: CreateFlightWatchInput;
  brandId: CrmBrand;
  bookingId?: string;
  createdById?: string;
  idempotencyKey?: string;
}) {
  const { input, brandId, bookingId, createdById, idempotencyKey } = params;
  const { identity, date, origin, destination, flight } = await lookupFlightForWatch(input, brandId);

  const client = await requireFlightByteClient(brandId);
  const webhookUrl = getFlightByteWebhookUrl();
  const publicRef = allocateWatchRef();

  let subscription;
  try {
    subscription = await client.subscriptions.create(
      {
        carrier: identity.carrier,
        flightNumber: identity.flightNumber,
        date,
        ...(origin ? { origin } : {}),
        ...(destination ? { destination } : {}),
        webhookUrl,
        delayThresholdMinutes: 5,
        events: [...DEFAULT_WATCH_EVENTS],
        metadata: {
          publicRef,
          customerEmail: input.customerEmail,
          ...(bookingId ? { bookingId } : {}),
        },
      },
      { idempotencyKey: idempotencyKey || `fwt-${publicRef}` }
    );
  } catch (error) {
    if (error instanceof BadRequestError && error.legs?.length) {
      throw new Error(
        `Multiple legs for this flight number. Pick origin from: ${error.legs
          .map((l) => `${l.origin}-${l.destination}`)
          .join(", ")}`
      );
    }
    throw error;
  }

  if (!subscription.secret) {
    throw new Error("FlightByte did not return a webhook signing secret");
  }

  return prisma.flightWatchBooking.create({
    data: {
      brandId,
      bookingId: bookingId || null,
      publicRef,
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail.trim().toLowerCase(),
      customerPhone: input.customerPhone?.trim() || null,
      passengerName: input.passengerName?.trim() || null,
      pnr: input.pnr?.trim() || null,
      carrier: identity.carrier,
      flightNumber: identity.flightNumber,
      departureDate: date,
      origin: origin || flight.departure?.airport?.iata || null,
      destination: destination || flight.arrival?.airport?.iata || null,
      airlineName: identity.airlineName || flight.carrier?.name || null,
      status: "WATCHING",
      subscriptionId: subscription.id,
      webhookSecret: subscription.secret,
      flightKey: subscription.flightKey || flight.flightKey || null,
      subscriptionStatus: subscription.status,
      lastSnapshot: flight as object,
      createdById: createdById && createdById !== "bypass" ? createdById : null,
    },
  });
}

export async function createFlightWatchBooking(
  input: CreateFlightWatchInput,
  createdById?: string
) {
  if (input.dryRunLookup) {
    const preview = await lookupFlightForWatch(input);
    return { preview: true as const, ...preview };
  }

  const booking = await createFlightWatchRecord({
    input,
    brandId: "BOOK_TO_ROAM",
    createdById,
  });

  return {
    preview: false as const,
    booking,
    welcomeEmailSent: false,
  };
}

export async function listFlightWatchBookings(brandId?: CrmBrand) {
  return prisma.flightWatchBooking.findMany({
    where: brandId ? { brandId } : undefined,
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { events: true } },
      createdBy: { select: { id: true, name: true } },
    },
  });
}

export async function getFlightWatchBooking(id: string, brandId?: CrmBrand) {
  return prisma.flightWatchBooking.findFirst({
    where: { id, ...(brandId ? { brandId } : {}) },
    include: {
      events: { orderBy: { createdAt: "desc" }, take: 50 },
      createdBy: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function sendFlightWatchTestEvent(id: string, brandId?: CrmBrand) {
  const booking = await prisma.flightWatchBooking.findFirst({
    where: { id, ...(brandId ? { brandId } : {}) },
  });
  if (!booking?.subscriptionId) {
    throw new Error("No FlightByte subscription on this watch booking");
  }
  const client = await requireFlightByteClient(booking.brandId);
  const eventId = await client.subscriptions.sendTest(booking.subscriptionId);
  return { eventId };
}

export async function cancelFlightWatchBooking(id: string, brandId?: CrmBrand) {
  const booking = await prisma.flightWatchBooking.findFirst({
    where: { id, ...(brandId ? { brandId } : {}) },
  });
  if (!booking) throw new Error("Watch booking not found");

  if (booking.subscriptionId) {
    try {
      const client = await requireFlightByteClient(booking.brandId);
      await client.subscriptions.delete(booking.subscriptionId);
    } catch {
      // Subscription may already be completed/deleted upstream
    }
  }

  return prisma.flightWatchBooking.update({
    where: { id: booking.id },
    data: {
      status: "CANCELLED",
      subscriptionStatus: "deleted",
    },
  });
}

export async function cancelFlightWatchesForBooking(bookingId: string) {
  const watches = await prisma.flightWatchBooking.findMany({
    where: { bookingId, status: { in: ["WATCHING", "FAILED"] } },
    select: { id: true, brandId: true },
  });
  for (const watch of watches) {
    try {
      await cancelFlightWatchBooking(watch.id, watch.brandId);
    } catch (error) {
      console.error("Failed to cancel flight watch", watch.id, error);
    }
  }
}

export async function startFlightTrackingForBooking(
  bookingId: string,
  createdById?: string
): Promise<FlightTrackingResult | null> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { customer: true, flightBooking: true },
  });
  if (!booking || booking.productType !== "FLIGHT" || !booking.flightBooking) return null;
  if (booking.flightBooking.tripType === "ADDON_SERVICES") return null;

  const configured = Boolean(await getFlightByteApiKey(booking.brandId));
  if (!configured) {
    return {
      configured: false,
      started: false,
      message: FLIGHT_TRACKER_DISABLED_MESSAGE,
    };
  }

  const contact = getBookingCustomerContact(booking);
  const passengers = (booking.flightBooking.passengers as unknown as FlightPassenger[]) || [];
  const firstPassenger = passengers[0];
  const passengerName = firstPassenger
    ? `${firstPassenger.firstName || ""} ${firstPassenger.lastName || ""}`.trim()
    : null;
  const segments = (booking.flightBooking.segments as unknown as FlightSegment[]) || [];

  const existing = await prisma.flightWatchBooking.findMany({
    where: { bookingId: booking.id, status: { not: "CANCELLED" } },
  });

  const wanted = new Map<string, FlightSegment>();
  const errors: string[] = [];

  for (const segment of segments) {
    try {
      const identity = parseFlightIdentity({
        airline: segment.airline || booking.flightBooking.airline,
        flightNumber: segment.flightNumber,
      });
      const departureDate = departureDateFromSegment(segment.departureAt);
      const origin = airportOrUndefined(segment.fromAirport) || null;
      const destination = airportOrUndefined(segment.toAirport) || null;
      wanted.set(
        watchKey({
          carrier: identity.carrier,
          flightNumber: identity.flightNumber,
          departureDate,
          origin,
          destination,
        }),
        segment
      );
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "Could not read a flight segment");
    }
  }

  for (const watch of existing) {
    const key = watchKey(watch);
    if (!wanted.has(key)) {
      try {
        await cancelFlightWatchBooking(watch.id, watch.brandId);
      } catch (error) {
        console.error("Failed to cancel outdated flight watch", watch.id, error);
      }
    }
  }

  const activeKeys = new Set(
    existing
      .filter((watch) => watch.status !== "CANCELLED")
      .map((watch) => watchKey(watch))
  );

  let startedCount = 0;
  for (const [key, segment] of wanted) {
    if (activeKeys.has(key)) {
      startedCount += 1;
      continue;
    }
    try {
      await createFlightWatchRecord({
        brandId: booking.brandId,
        bookingId: booking.id,
        createdById,
        idempotencyKey: `booking-${booking.id}-${key}`,
        input: {
          customerName: contact.name?.trim() || booking.customer.name || "Customer",
          customerEmail: hasCustomerEmail(contact.email) ? contact.email!.trim() : "",
          customerPhone: contact.phone || booking.customer.phone || null,
          passengerName,
          pnr: segment.pnr || booking.pnr || null,
          airline: segment.airline || booking.flightBooking.airline,
          flightNumber: segment.flightNumber,
          departureDate: segment.departureAt,
          origin: segment.fromAirport,
          destination: segment.toAirport,
        },
      });
      startedCount += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Flight tracking could not be started";
      errors.push(message);
      console.error("Failed to start flight tracking", booking.publicRef, message);
    }
  }

  if (startedCount > 0) {
    return {
      configured: true,
      started: true,
      message: FLIGHT_TRACKER_CONFIGURED_MESSAGE,
    };
  }

  return {
    configured: true,
    started: false,
    message: errors[0] || "Flight tracking could not be started for this booking.",
  };
}

export async function attachFlightTracking(bookingId: string, createdById?: string) {
  try {
    return await startFlightTrackingForBooking(bookingId, createdById);
  } catch (error) {
    console.error("Flight tracking failed after booking save", bookingId, error);
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: { brandId: true, productType: true },
    });
    if (!booking || booking.productType !== "FLIGHT") return null;
    const configured = Boolean(await getFlightByteApiKey(booking.brandId).catch(() => ""));
    return {
      configured,
      started: false,
      message: configured
        ? "Flight tracking could not be started for this booking."
        : FLIGHT_TRACKER_DISABLED_MESSAGE,
    };
  }
}

export async function handleFlightWatchWebhookEvent(event: WebhookEvent) {
  const bySub = event.subscriptionId
    ? await prisma.flightWatchBooking.findUnique({
        where: { subscriptionId: event.subscriptionId },
      })
    : null;

  const byMetaRef =
    !bySub && event.metadata?.publicRef
      ? await prisma.flightWatchBooking.findUnique({
          where: { publicRef: event.metadata.publicRef },
        })
      : null;

  const booking = bySub || byMetaRef;
  if (!booking) {
    throw new Error(`No flight watch booking for subscription ${event.subscriptionId}`);
  }

  const existing = await prisma.flightWatchEvent.findUnique({
    where: { eventId: event.id },
  });
  if (existing) {
    return { booking, duplicate: true as const, eventLog: existing };
  }

  const changeTypes = event.changes?.map((c) => c.type) ?? [];
  const summary =
    event.changes?.map((c) => c.message).join("; ") ||
    event.type ||
    "Flight update";

  const shouldEmailCustomer =
    event.type === "flight.updated" ||
    event.type === "subscription.test" ||
    event.type === "subscription.completed" ||
    event.type === "subscription.suspended";

  let emailSent = false;
  let emailError: string | null = null;

  if (shouldEmailCustomer && hasCustomerEmail(booking.customerEmail)) {
    const result = await sendFlightWatchUpdateEmail(booking, event);
    emailSent = result.success;
    emailError = result.success ? null : result.error || "Email failed";
  }

  if (isFlightDelayWhatsAppEvent(event)) {
    try {
      await sendFlightDelayWhatsApp(booking, event);
    } catch (error) {
      console.error("Flight delay WhatsApp failed", booking.publicRef, error);
    }
  }

  const eventLog = await prisma.flightWatchEvent.create({
    data: {
      flightWatchBookingId: booking.id,
      eventId: event.id,
      eventType: event.type,
      changeTypes,
      summary,
      payload: event as object,
      emailSent,
      emailError,
    },
  });

  const nextStatus =
    event.type === "subscription.completed"
      ? ("COMPLETED" as const)
      : event.type === "subscription.suspended"
        ? ("FAILED" as const)
        : undefined;

  await prisma.flightWatchBooking.update({
    where: { id: booking.id },
    data: {
      lastEventAt: new Date(),
      lastSnapshot: (event.flight as object) || undefined,
      subscriptionStatus:
        event.type === "subscription.completed"
          ? "completed"
          : event.type === "subscription.suspended"
            ? "suspended"
            : event.type === "subscription.activated"
              ? "active"
              : booking.subscriptionStatus,
      ...(nextStatus ? { status: nextStatus } : {}),
    },
  });

  return { booking, duplicate: false as const, eventLog, emailSent, emailError };
}
