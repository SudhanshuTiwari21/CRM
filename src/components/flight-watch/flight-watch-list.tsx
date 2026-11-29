"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type WatchRow = {
  id: string;
  publicRef: string;
  customerName: string;
  customerEmail: string;
  carrier: string;
  flightNumber: string;
  departureDate: string;
  origin: string | null;
  destination: string | null;
  status: string;
  subscriptionStatus: string | null;
  lastEventAt: string | null;
  _count: { events: number };
};

export function FlightWatchList() {
  const [rows, setRows] = useState<WatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/crm/flight-watch");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load");
        if (!cancelled) setRows(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <div className="py-8 text-center text-muted-foreground">Loading…</div>;
  }
  if (error) {
    return <div className="py-8 text-center text-destructive">{error}</div>;
  }
  if (!rows.length) {
    return (
      <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
        No test flight watches yet.{" "}
        <Button asChild variant="link" className="px-1">
          <Link href="/flight-tracking/new">Create one</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Ref</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Flight</TableHead>
            <TableHead>Route</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Events</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="font-medium">{row.publicRef}</TableCell>
              <TableCell>
                <div>{row.customerName}</div>
                <div className="text-xs text-muted-foreground">{row.customerEmail}</div>
              </TableCell>
              <TableCell>
                {row.carrier}
                {row.flightNumber}
                <div className="text-xs text-muted-foreground">{row.departureDate}</div>
              </TableCell>
              <TableCell>
                {row.origin || "—"} → {row.destination || "—"}
              </TableCell>
              <TableCell>
                <Badge variant="secondary">{row.status}</Badge>
                {row.subscriptionStatus ? (
                  <div className="mt-1 text-xs text-muted-foreground">{row.subscriptionStatus}</div>
                ) : null}
              </TableCell>
              <TableCell>{row._count.events}</TableCell>
              <TableCell className="text-right">
                <Button asChild size="sm" variant="outline">
                  <Link href={`/flight-tracking/${row.id}`}>Open</Link>
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
