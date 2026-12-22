"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Account = {
  id: string;
  email: string;
  name: string;
  companyName: string | null;
  countries: string[];
  countryCodes: string[];
};

type Listing = {
  id: string;
  publicRef: string;
  title: string;
  destinations: string | null;
  countries: string[];
  travelDate: string | null;
  returnDate: string | null;
  durationDays: number | null;
  adultCount: number | null;
  childCount: number | null;
  currency: string;
  closesAt: string | null;
};

export function PublicListings() {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [biddingId, setBiddingId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [inclusions, setInclusions] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await fetch("/api/marketplace/auth/me");
        if (me.status === 401) {
          if (!cancelled) setAccount(null);
          return;
        }
        const meJson = await me.json();
        if (!me.ok) throw new Error(meJson.error || "Auth failed");
        if (cancelled) return;
        setAccount(meJson.account);

        const listRes = await fetch("/api/marketplace/listings");
        const listJson = await listRes.json();
        if (!listRes.ok) throw new Error(listJson.error || "Failed to load");
        if (!cancelled) setListings(listJson.listings || []);
      } catch (e) {
        if (!cancelled) toast.error(e instanceof Error ? e.message : "Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function logout() {
    await fetch("/api/marketplace/auth/me", { method: "DELETE" });
    router.push("/marketplace/login");
    router.refresh();
  }

  async function submitBid(listingId: string) {
    setSaving(true);
    try {
      const res = await fetch(`/api/marketplace/listings/${listingId}/bid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(amount),
          message: message || undefined,
          inclusions: inclusions || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bid failed");
      toast.success("Bid submitted");
      setBiddingId(null);
      setAmount("");
      setMessage("");
      setInclusions("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Bid failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-muted-foreground">Loading…</p>;

  if (!account) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Sign in to browse packages</CardTitle>
          <CardDescription>
            Open proposals are filtered to the countries on your DMC profile.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/marketplace/login">DMC sign in (email OTP)</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-medium">{account.companyName || account.name}</p>
          <p className="text-sm text-muted-foreground">{account.email}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {account.countries.map((c) => (
              <Badge key={c} variant="outline">
                {c}
              </Badge>
            ))}
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={logout}>
          Sign out
        </Button>
      </div>

      {!listings.length ? (
        <Card>
          <CardContent className="py-8 text-sm text-muted-foreground">
            No open packages for your countries right now. When agencies send proposals for your
            markets, they appear here — and invite emails include a direct bid link.
          </CardContent>
        </Card>
      ) : (
        listings.map((listing) => (
          <Card key={listing.id}>
            <CardHeader>
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{listing.publicRef}</Badge>
                {listing.countries.map((c) => (
                  <Badge key={c} variant="outline">
                    {c}
                  </Badge>
                ))}
              </div>
              <CardTitle className="text-lg">{listing.title}</CardTitle>
              <CardDescription>{listing.destinations || "—"}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p>
                Travel:{" "}
                {[listing.travelDate, listing.returnDate]
                  .filter(Boolean)
                  .map((d) => new Date(d as string).toLocaleDateString())
                  .join(" – ") || "TBC"}
                {listing.durationDays ? ` · ${listing.durationDays} days` : ""}
                {listing.adultCount != null ? ` · ${listing.adultCount} adults` : ""}
              </p>

              {biddingId === listing.id ? (
                <div className="space-y-3 rounded-md border p-4">
                  <div className="space-y-2">
                    <Label>Bid amount ({listing.currency})</Label>
                    <Input
                      type="number"
                      min={1}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Inclusions</Label>
                    <Textarea
                      rows={2}
                      value={inclusions}
                      onChange={(e) => setInclusions(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Message</Label>
                    <Textarea
                      rows={2}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => submitBid(listing.id)}
                      disabled={saving || !amount}
                    >
                      {saving ? "Submitting…" : "Submit bid"}
                    </Button>
                    <Button variant="ghost" onClick={() => setBiddingId(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button size="sm" onClick={() => setBiddingId(listing.id)}>
                  Bid on this package
                </Button>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
