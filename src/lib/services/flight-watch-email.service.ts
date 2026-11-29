import { sendEmail, wrapHtmlEmail } from "@/lib/mailer";
import { getAgencySettings } from "@/lib/brand-context";
import type { FlightWatchBooking } from "@prisma/client";
import type { FlightChange, WebhookEvent } from "flightbyte";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function flightLabel(booking: FlightWatchBooking) {
  return `${booking.carrier}${booking.flightNumber} · ${booking.departureDate}`;
}

function routeLabel(booking: FlightWatchBooking) {
  if (booking.origin && booking.destination) {
    return `${booking.origin} → ${booking.destination}`;
  }
  return booking.flightKey || "—";
}

function changesListHtml(changes: FlightChange[] | undefined) {
  if (!changes?.length) return "<p>No field-level changes in this update.</p>";
  return `<ul>${changes
    .map((c) => `<li><strong>${escapeHtml(c.type)}</strong> — ${escapeHtml(c.message)}</li>`)
    .join("")}</ul>`;
}

export async function sendFlightWatchCreatedEmail(booking: FlightWatchBooking) {
  const agency = await getAgencySettings();
  const companyName = agency?.companyName || "Book to Roam";

  const body = `
    <p>Hi ${escapeHtml(booking.customerName)},</p>
    <p>We are watching your flight and will email you automatically when there is a delay, gate change, departure, or arrival update.</p>
    <p>
      <strong>Ref:</strong> ${escapeHtml(booking.publicRef)}<br/>
      <strong>Flight:</strong> ${escapeHtml(flightLabel(booking))}<br/>
      <strong>Route:</strong> ${escapeHtml(routeLabel(booking))}<br/>
      ${booking.passengerName ? `<strong>Passenger:</strong> ${escapeHtml(booking.passengerName)}<br/>` : ""}
      ${booking.pnr ? `<strong>PNR:</strong> ${escapeHtml(booking.pnr)}<br/>` : ""}
    </p>
    <p>This is a test tracking notification from ${escapeHtml(companyName)}.</p>
  `;

  return sendEmail({
    to: booking.customerEmail,
    subject: `${companyName}: Flight watch started — ${flightLabel(booking)}`,
    html: wrapHtmlEmail(body, companyName),
    template: "flight_watch_created",
  });
}

export async function sendFlightWatchUpdateEmail(
  booking: FlightWatchBooking,
  event: WebhookEvent
) {
  const agency = await getAgencySettings();
  const companyName = agency?.companyName || "Book to Roam";

  const statusLabel = event.flight?.status?.label || event.type;
  const delayed = event.flight?.status?.delayed ? "Yes" : "No";
  const depDelay =
    event.flight?.departure?.delayMinutes != null
      ? `${event.flight.departure.delayMinutes} min`
      : "—";
  const gate = event.flight?.departure?.gate || "—";
  const arrGate = event.flight?.arrival?.gate || "—";
  const baggage = event.flight?.arrival?.baggage || "—";

  const subjectSuffix =
    event.type === "subscription.test"
      ? "Test alert"
      : event.type === "subscription.completed"
        ? "Watch completed"
        : event.changes?.[0]?.message || statusLabel;

  const body = `
    <p>Hi ${escapeHtml(booking.customerName)},</p>
    <p>Update for your flight <strong>${escapeHtml(flightLabel(booking))}</strong> (${escapeHtml(routeLabel(booking))}):</p>
    <p>
      <strong>Event:</strong> ${escapeHtml(event.type)}<br/>
      <strong>Status:</strong> ${escapeHtml(String(statusLabel))}<br/>
      <strong>Delayed:</strong> ${delayed}<br/>
      <strong>Departure delay:</strong> ${escapeHtml(depDelay)}<br/>
      <strong>Departure gate:</strong> ${escapeHtml(String(gate))}<br/>
      <strong>Arrival gate:</strong> ${escapeHtml(String(arrGate))}<br/>
      <strong>Baggage:</strong> ${escapeHtml(String(baggage))}
    </p>
    ${changesListHtml(event.changes)}
    <p><strong>Ref:</strong> ${escapeHtml(booking.publicRef)}</p>
    <p>— ${escapeHtml(companyName)}</p>
  `;

  return sendEmail({
    to: booking.customerEmail,
    subject: `${companyName}: ${flightLabel(booking)} — ${subjectSuffix}`.slice(0, 180),
    html: wrapHtmlEmail(body, companyName),
    template: "flight_watch_update",
  });
}
