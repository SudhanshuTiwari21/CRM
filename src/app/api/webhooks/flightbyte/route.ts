import { Webhook, WebhookSignatureError } from "flightbyte";
import { prisma } from "@/lib/db";
import { handleFlightWatchWebhookEvent } from "@/lib/services/flight-watch.service";

export const runtime = "nodejs";

/**
 * FlightByte pushes signed webhooks here.
 * FlightByte pushes delay, gate, and status updates for watched booking flights.
 */
export async function POST(request: Request) {
  const subscriptionId = request.headers.get(Webhook.SUBSCRIPTION_ID_HEADER);
  if (!subscriptionId) {
    return new Response("Missing subscription id", { status: 400 });
  }

  const booking = await prisma.flightWatchBooking.findUnique({
    where: { subscriptionId },
    select: { id: true, webhookSecret: true },
  });

  if (!booking?.webhookSecret) {
    return new Response("Unknown subscription", { status: 400 });
  }

  const rawBody = Buffer.from(await request.arrayBuffer());
  const signature = request.headers.get(Webhook.SIGNATURE_HEADER);

  let event;
  try {
    event = await Webhook.constructEvent(rawBody, signature, booking.webhookSecret);
  } catch (error) {
    if (error instanceof WebhookSignatureError) {
      return new Response("Invalid signature", { status: 401 });
    }
    console.error("[flightbyte webhook] construct failed", error);
    return new Response("Invalid event", { status: 400 });
  }

  try {
    await handleFlightWatchWebhookEvent(event);
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("[flightbyte webhook] handler failed", error);
    // 500 so FlightByte retries
    return new Response("Handler error", { status: 500 });
  }
}
