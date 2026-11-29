import { prisma } from "@/lib/db";
import { BadRequestError } from "flightbyte";
import type { WebhookEvent } from "flightbyte";
import {
  getFlightByteWebhookUrl,
  requireFlightByteClient,
} from "@/lib/flightbyte/client";
import {
  normalizeAirportCode,
  normalizeDepartureDate,
  parseFlightIdentity,
} from "@/lib/flightbyte/parse-flight";
import type { CreateFlightWatchInput } from "@/lib/validators/flight-watch";
import {
  sendFlightWatchCreatedEmail,
  sendFlightWatchUpdateEmail,
} from "@/lib/services/flight-watch-email.service";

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

export async function lookupFlightForWatch(input: CreateFlightWatchInput) {
  const identity = parseFlightIdentity({
    airline: input.airline,
    flightNumber: input.flightNumber,
  });
  const date = normalizeDepartureDate(input.departureDate);
  const origin = normalizeAirportCode(input.origin);
  const destination = normalizeAirportCode(input.destination);

  const client = requireFlightByteClient();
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

export async function createFlightWatchBooking(
  input: CreateFlightWatchInput,
  createdById?: string
) {
  if (input.dryRunLookup) {
    const preview = await lookupFlightForWatch(input);
    return { preview: true as const, ...preview };
  }

  const { identity, date, origin, destination, flight } =
    await lookupFlightForWatch(input);

  const client = requireFlightByteClient();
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
        },
      },
      { idempotencyKey: `fwt-${publicRef}` }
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

  const booking = await prisma.flightWatchBooking.create({
    data: {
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
      createdById: createdById || null,
    },
  });

  const emailResult = await sendFlightWatchCreatedEmail(booking);

  return {
    preview: false as const,
    booking,
    subscription: {
      id: subscription.id,
      status: subscription.status,
      flightKey: subscription.flightKey,
    },
    welcomeEmailSent: emailResult.success,
    welcomeEmailError: emailResult.success ? undefined : emailResult.error,
  };
}

export async function listFlightWatchBookings() {
  return prisma.flightWatchBooking.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { events: true } },
      createdBy: { select: { id: true, name: true } },
    },
  });
}

export async function getFlightWatchBooking(id: string) {
  return prisma.flightWatchBooking.findUnique({
    where: { id },
    include: {
      events: { orderBy: { createdAt: "desc" }, take: 50 },
      createdBy: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function sendFlightWatchTestEvent(id: string) {
  const booking = await prisma.flightWatchBooking.findUnique({ where: { id } });
  if (!booking?.subscriptionId) {
    throw new Error("No FlightByte subscription on this watch booking");
  }
  const client = requireFlightByteClient();
  const eventId = await client.subscriptions.sendTest(booking.subscriptionId);
  return { eventId };
}

export async function cancelFlightWatchBooking(id: string) {
  const booking = await prisma.flightWatchBooking.findUnique({ where: { id } });
  if (!booking) throw new Error("Watch booking not found");

  if (booking.subscriptionId) {
    try {
      const client = requireFlightByteClient();
      await client.subscriptions.delete(booking.subscriptionId);
    } catch {
      // Subscription may already be completed/deleted upstream
    }
  }

  return prisma.flightWatchBooking.update({
    where: { id },
    data: {
      status: "CANCELLED",
      subscriptionStatus: "deleted",
    },
  });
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

  if (shouldEmailCustomer) {
    // Skip noisy subscription.created welcome (we already email on create)
    const result = await sendFlightWatchUpdateEmail(booking, event);
    emailSent = result.success;
    emailError = result.success ? null : result.error || "Email failed";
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
