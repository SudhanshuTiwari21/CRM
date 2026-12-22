"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type InvitePayload = {
  expired: boolean;
  closed: boolean;
  invite: { email: string; dmcName: string | null; salesPerson: string | null };
  listing: {
    publicRef: string;
    title: string;
    destinations: string | null;
    countries: string[];
    travelDate: string | null;
    returnDate: string | null;
    adultCount: number | null;
    childCount: number | null;
    durationDays: number | null;
    currency: string;
    requirement: string | null;
    status: string;
    closesAt: string | null;
  };
  existingBid: {
    amount: number;
    currency: string;
    message: string | null;
    inclusions: string | null;
    contactName: string | null;
    contactPhone: string | null;
    companyName: string;
  } | null;
};

export function InviteBidForm({ token }: { token: string }) {
  const [data, setData] = useState<InvitePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    amount: "",
    companyName: "",
    contactName: "",
    contactPhone: "",
    message: "",
    inclusions: "",
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/marketplace/invite/${token}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Invite not found");
        if (cancelled) return;
        setData(json);
        if (json.existingBid) {
          setForm({
            amount: String(json.existingBid.amount),
            companyName: json.existingBid.companyName || "",
            contactName: json.existingBid.contactName || "",
            contactPhone: json.existingBid.contactPhone || "",
            message: json.existingBid.message || "",
            inclusions: json.existingBid.inclusions || "",
          });
        } else {
          setForm((f) => ({
            ...f,
            companyName: json.invite.dmcName || "",
            contactName: json.invite.salesPerson || "",
          }));
        }
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Failed to load invite");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/marketplace/invite/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(form.amount),
          companyName: form.companyName || undefined,
          contactName: form.contactName || undefined,
          contactPhone: form.contactPhone || undefined,
          message: form.message || undefined,
          inclusions: form.inclusions || undefined,
          currency: data?.listing.currency,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Bid failed");
      toast.success("Bid submitted successfully");
      setData((prev) =>
        prev
          ? {
              ...prev,
              existingBid: {
                amount: json.amount,
                currency: json.currency,
                message: form.message || null,
                inclusions: form.inclusions || null,
                contactName: form.contactName || null,
                contactPhone: form.contactPhone || null,
                companyName: form.companyName || "DMC Partner",
              },
            }
          : prev
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bid failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-muted-foreground">Loading proposal…</p>;
  }
  if (!data) {
    return <p className="text-destructive">This invite link is invalid.</p>;
  }

  const blocked = data.expired || data.closed;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{data.listing.publicRef}</Badge>
            <Badge>{data.listing.status}</Badge>
            {data.expired ? <Badge variant="destructive">Expired</Badge> : null}
            {data.closed ? <Badge variant="destructive">Closed</Badge> : null}
          </div>
          <CardTitle className="text-xl">{data.listing.title}</CardTitle>
          <CardDescription>
            Private invite for {data.invite.email}
            {data.invite.dmcName ? ` · ${data.invite.dmcName}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <span className="text-muted-foreground">Destinations:</span>{" "}
            {data.listing.destinations || data.listing.countries.join(", ") || "—"}
          </p>
          <p>
            <span className="text-muted-foreground">Travel:</span>{" "}
            {[data.listing.travelDate, data.listing.returnDate]
              .filter(Boolean)
              .map((d) => new Date(d as string).toLocaleDateString())
              .join(" – ") || "TBC"}
          </p>
          <p>
            <span className="text-muted-foreground">Pax:</span>{" "}
            {data.listing.adultCount ?? "—"} adults
            {data.listing.childCount ? `, ${data.listing.childCount} children` : ""}
            {data.listing.durationDays ? ` · ${data.listing.durationDays} days` : ""}
          </p>
          {data.listing.requirement ? (
            <p className="whitespace-pre-wrap text-muted-foreground">{data.listing.requirement}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {data.existingBid ? "Update your bid" : "Submit your bid"}
          </CardTitle>
          <CardDescription>
            We would like to hear from you with your best package rate for this proposal.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Bid amount ({data.listing.currency})</Label>
                <Input
                  required
                  type="number"
                  min={1}
                  step="1"
                  disabled={blocked}
                  value={form.amount}
                  onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Company name</Label>
                <Input
                  disabled={blocked}
                  value={form.companyName}
                  onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Contact name</Label>
                <Input
                  disabled={blocked}
                  value={form.contactName}
                  onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Contact phone</Label>
                <Input
                  disabled={blocked}
                  value={form.contactPhone}
                  onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Inclusions / notes for the package</Label>
              <Textarea
                disabled={blocked}
                rows={3}
                value={form.inclusions}
                onChange={(e) => setForm((f) => ({ ...f, inclusions: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Message</Label>
              <Textarea
                disabled={blocked}
                rows={3}
                value={form.message}
                onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                placeholder="We would be delighted to support this itinerary…"
              />
            </div>
            <Button type="submit" disabled={blocked || saving}>
              {saving ? "Submitting…" : data.existingBid ? "Update bid" : "Submit bid"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
