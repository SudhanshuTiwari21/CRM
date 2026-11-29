"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type LookupPreview = {
  carrier: string;
  flightNumber: string;
  date: string;
  flightKey?: string;
  status?: { label?: string; delayed?: boolean };
  departure?: {
    airport?: { iata?: string; city?: string };
    gate?: string | null;
    delayMinutes?: number | null;
  };
  arrival?: { airport?: { iata?: string; city?: string }; gate?: string | null };
  carrierName?: string;
};

export function FlightWatchForm() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [preview, setPreview] = useState<LookupPreview | null>(null);

  const [form, setForm] = useState({
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    passengerName: "",
    pnr: "",
    airline: "",
    flightNumber: "",
    departureDate: "",
    origin: "",
    destination: "",
  });

  function update<K extends keyof typeof form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onLookup() {
    setLookingUp(true);
    setPreview(null);
    try {
      const res = await fetch("/api/crm/flight-watch/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          airline: form.airline || undefined,
          flightNumber: form.flightNumber,
          departureDate: form.departureDate,
          origin: form.origin || undefined,
          destination: form.destination || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lookup failed");
      setPreview(data);
      if (data.departure?.airport?.iata && !form.origin) {
        update("origin", data.departure.airport.iata);
      }
      if (data.arrival?.airport?.iata && !form.destination) {
        update("destination", data.arrival.airport.iata);
      }
      if (data.carrierName && !form.airline) {
        update("airline", data.carrierName);
      }
      toast.success("Flight found");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Lookup failed");
    } finally {
      setLookingUp(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/crm/flight-watch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          airline: form.airline || undefined,
          customerPhone: form.customerPhone || undefined,
          passengerName: form.passengerName || undefined,
          pnr: form.pnr || undefined,
          origin: form.origin || undefined,
          destination: form.destination || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start watch");

      if (data.welcomeEmailSent === false) {
        toast.warning("Watch created, but welcome email failed to send");
      } else {
        toast.success("Flight watch created — customer will get email updates");
      }
      router.push(`/flight-tracking/${data.booking.id}`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Create failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Customer</CardTitle>
          <CardDescription>
            Updates are emailed automatically to this address when FlightByte reports a change.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="customerName">Name</Label>
            <Input
              id="customerName"
              required
              value={form.customerName}
              onChange={(e) => update("customerName", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="customerEmail">Email</Label>
            <Input
              id="customerEmail"
              type="email"
              required
              value={form.customerEmail}
              onChange={(e) => update("customerEmail", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="customerPhone">Phone (optional)</Label>
            <Input
              id="customerPhone"
              value={form.customerPhone}
              onChange={(e) => update("customerPhone", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="passengerName">Passenger name (optional)</Label>
            <Input
              id="passengerName"
              value={form.passengerName}
              onChange={(e) => update("passengerName", e.target.value)}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="pnr">PNR (optional)</Label>
            <Input id="pnr" value={form.pnr} onChange={(e) => update("pnr", e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Flight</CardTitle>
          <CardDescription>
            Use IATA carrier + number (e.g. IndiGo / 6E and 234, or flight 6E234). Origin helps when a
            number flies multiple legs.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="airline">Airline name or IATA</Label>
            <Input
              id="airline"
              placeholder="IndiGo or 6E"
              value={form.airline}
              onChange={(e) => update("airline", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="flightNumber">Flight number</Label>
            <Input
              id="flightNumber"
              required
              placeholder="234 or 6E234"
              value={form.flightNumber}
              onChange={(e) => update("flightNumber", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="departureDate">Departure date (local)</Label>
            <Input
              id="departureDate"
              type="date"
              required
              value={form.departureDate}
              onChange={(e) => update("departureDate", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="origin">Origin airport (IATA)</Label>
            <Input
              id="origin"
              placeholder="DEL"
              value={form.origin}
              onChange={(e) => update("origin", e.target.value.toUpperCase())}
              maxLength={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="destination">Destination airport (IATA)</Label>
            <Input
              id="destination"
              placeholder="BOM"
              value={form.destination}
              onChange={(e) => update("destination", e.target.value.toUpperCase())}
              maxLength={3}
            />
          </div>
          <div className="flex items-end">
            <Button type="button" variant="outline" onClick={onLookup} disabled={lookingUp}>
              {lookingUp ? "Looking up…" : "Preview flight"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {preview && (
        <Card>
          <CardHeader>
            <CardTitle>Preview</CardTitle>
            <CardDescription>{preview.flightKey || `${preview.carrier}${preview.flightNumber}`}</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-1">
            <p>
              {preview.carrierName || preview.carrier} · Status: {preview.status?.label || "—"}
              {preview.status?.delayed ? " (delayed)" : ""}
            </p>
            <p>
              {preview.departure?.airport?.iata || "—"} → {preview.arrival?.airport?.iata || "—"}
              {preview.departure?.gate ? ` · Gate ${preview.departure.gate}` : ""}
            </p>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Starting watch…" : "Create watch booking"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.push("/flight-tracking")}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
