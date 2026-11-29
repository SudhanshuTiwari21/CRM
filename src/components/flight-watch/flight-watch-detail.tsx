"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type EventRow = {
  id: string;
  eventId: string;
  eventType: string;
  summary: string | null;
  emailSent: boolean;
  emailError: string | null;
  createdAt: string;
};

type Detail = {
  id: string;
  publicRef: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  passengerName: string | null;
  pnr: string | null;
  carrier: string;
  flightNumber: string;
  departureDate: string;
  origin: string | null;
  destination: string | null;
  airlineName: string | null;
  status: string;
  subscriptionId: string | null;
  flightKey: string | null;
  subscriptionStatus: string | null;
  lastEventAt: string | null;
  errorMessage: string | null;
  events: EventRow[];
};

export function FlightWatchDetail({ booking }: { booking: Detail }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"test" | "cancel" | null>(null);

  async function sendTest() {
    setBusy("test");
    try {
      const res = await fetch(`/api/crm/flight-watch/${booking.id}/test`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Test failed");
      toast.success(`Test event queued (${data.eventId}). Check customer email shortly.`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Test failed");
    } finally {
      setBusy(null);
    }
  }

  async function cancelWatch() {
    if (!confirm("Stop watching this flight and cancel the FlightByte subscription?")) return;
    setBusy("cancel");
    try {
      const res = await fetch(`/api/crm/flight-watch/${booking.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Cancel failed");
      toast.success("Watch cancelled");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Cancel failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Badge>{booking.status}</Badge>
        {booking.subscriptionStatus ? (
          <Badge variant="outline">sub: {booking.subscriptionStatus}</Badge>
        ) : null}
        <div className="ml-auto flex gap-2">
          <Button
            variant="outline"
            onClick={sendTest}
            disabled={busy !== null || !booking.subscriptionId || booking.status === "CANCELLED"}
          >
            {busy === "test" ? "Sending…" : "Send test webhook"}
          </Button>
          <Button
            variant="destructive"
            onClick={cancelWatch}
            disabled={busy !== null || booking.status === "CANCELLED"}
          >
            {busy === "cancel" ? "Cancelling…" : "Cancel watch"}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Customer</CardTitle>
            <CardDescription>{booking.publicRef}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>
              <strong>{booking.customerName}</strong>
            </p>
            <p>{booking.customerEmail}</p>
            {booking.customerPhone ? <p>{booking.customerPhone}</p> : null}
            {booking.passengerName ? <p>Passenger: {booking.passengerName}</p> : null}
            {booking.pnr ? <p>PNR: {booking.pnr}</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Flight watch</CardTitle>
            <CardDescription>{booking.flightKey || "—"}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>
              {booking.airlineName || booking.carrier} {booking.carrier}
              {booking.flightNumber}
            </p>
            <p>
              {booking.origin || "—"} → {booking.destination || "—"} · {booking.departureDate}
            </p>
            <p className="text-muted-foreground break-all">
              Subscription: {booking.subscriptionId || "—"}
            </p>
            {booking.lastEventAt ? (
              <p className="text-muted-foreground">
                Last event: {new Date(booking.lastEventAt).toLocaleString()}
              </p>
            ) : null}
            {booking.errorMessage ? (
              <p className="text-destructive">{booking.errorMessage}</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Events</CardTitle>
          <CardDescription>
            Webhook deliveries from FlightByte. Email column shows whether the customer was notified.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!booking.events.length ? (
            <p className="text-sm text-muted-foreground">
              No events yet. Use “Send test webhook” (needs a public webhook URL) or wait for a real
              flight change.
            </p>
          ) : (
            <ul className="space-y-3">
              {booking.events.map((ev) => (
                <li key={ev.id} className="rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{ev.eventType}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {new Date(ev.createdAt).toLocaleString()}
                    </span>
                    <span className="ml-auto text-xs">
                      {ev.emailSent ? (
                        <span className="text-emerald-600">Email sent</span>
                      ) : ev.emailError ? (
                        <span className="text-destructive">Email: {ev.emailError}</span>
                      ) : (
                        <span className="text-muted-foreground">No email</span>
                      )}
                    </span>
                  </div>
                  {ev.summary ? <p className="mt-2 text-muted-foreground">{ev.summary}</p> : null}
                  <p className="mt-1 text-xs text-muted-foreground break-all">{ev.eventId}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
