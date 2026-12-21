"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { parseApiResponse } from "@/lib/parse-api-response";
import { PRODUCT_LABELS } from "@/lib/constants";
import { formatCurrency } from "@/lib/utils";
import { getBookingCustomerContact } from "@/lib/cash-customer";
import type { ProductType } from "@prisma/client";

interface CloneCandidate {
  id: string;
  publicRef: string;
  productType: ProductType;
  billingType: string;
  totalAmount: string | number;
  pnr: string | null;
  metadata?: unknown;
  customer: { name: string; phone: string };
}

function candidateContact(booking: CloneCandidate) {
  return getBookingCustomerContact({
    billingType: booking.billingType,
    metadata: booking.metadata,
    customer: booking.customer,
  });
}

export function CloneBookingPicker({ activeRef }: { activeRef?: string | null }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<CloneCandidate[]>([]);

  useEffect(() => {
    const query = search.trim();
    if (query.length < 2) {
      setResults([]);
      return;
    }

    const handle = window.setTimeout(async () => {
      setLoading(true);
      const params = new URLSearchParams({ page: "1", limit: "8", search: query });
      const res = await fetch(`/api/crm/bookings?${params}`);
      const { ok, data } = await parseApiResponse(res);
      setResults(ok ? ((data.bookings as CloneCandidate[]) || []) : []);
      setLoading(false);
    }, 250);

    return () => window.clearTimeout(handle);
  }, [search]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Copy className="h-4 w-4" />
          Clone an existing booking
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Search by booking ID, PNR, name, or phone. The new booking form is filled from the selected booking.
          {activeRef ? ` Currently filled from ${activeRef}.` : ""}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search bookings to clone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {loading && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Searching...
          </p>
        )}
        {results.length > 0 && (
          <div className="divide-y rounded-lg border">
            {results.map((booking) => (
              <button
                key={booking.id}
                type="button"
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted"
                onClick={() => {
                  setSearch("");
                  setResults([]);
                  router.replace(`/bookings/new?cloneFrom=${booking.id}`);
                }}
              >
                <div>
                  <p className="text-sm font-medium">{booking.publicRef}</p>
                  <p className="text-xs text-muted-foreground">
                    {candidateContact(booking).name} · {candidateContact(booking).phone}
                    {booking.pnr ? ` · ${booking.pnr}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{PRODUCT_LABELS[booking.productType]}</Badge>
                  <span className="text-sm">{formatCurrency(booking.totalAmount)}</span>
                </div>
              </button>
            ))}
          </div>
        )}
        {!loading && search.trim().length >= 2 && results.length === 0 && (
          <p className="text-sm text-muted-foreground">No bookings match that search.</p>
        )}
        {activeRef && (
          <Button type="button" variant="ghost" size="sm" onClick={() => router.replace("/bookings/new")}>
            Clear cloned details
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
