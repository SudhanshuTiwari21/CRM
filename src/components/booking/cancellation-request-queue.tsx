"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cancellationRefundAmount, cancellationStageLabel } from "@/lib/cancellation-request";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type { CancellationCategory, CancellationRequestStage, ProductType } from "@prisma/client";

interface RequestRow {
  id: string;
  reference: string;
  category: CancellationCategory;
  stage: CancellationRequestStage;
  reason: string;
  airlineRefund: string | number | null;
  supplierCharges: string | number | null;
  agencyCharges: string | number | null;
  customerRefund: string | number | null;
  stageUpdatedAt: string;
  assignedTo: { name: string } | null;
  booking: {
    id: string;
    publicRef: string;
    pnr: string | null;
    productType: ProductType;
    customer: { name: string };
  };
}

export function CancellationRequestQueue() {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [total, setTotal] = useState(0);
  const [openCount, setOpenCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState<"OPEN" | "ALL" | "REFUND_COMPLETED" | "REJECTED">("OPEN");
  const [loading, setLoading] = useState(true);

  const fetchRows = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), stage });
    if (search) params.set("search", search);
    const res = await fetch(`/api/crm/cancellation-requests?${params}`);
    const data = await res.json();
    setRows(data.requests || []);
    setTotal(data.total || 0);
    setOpenCount(data.openCount || 0);
    setTotalPages(data.totalPages || 1);
    setLoading(false);
  }, [page, search, stage]);

  useEffect(() => {
    void fetchRows();
  }, [fetchRows]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {([
            ["OPEN", `Open ${openCount}`],
            ["REFUND_COMPLETED", "Completed"],
            ["REJECTED", "Rejected"],
            ["ALL", "All"],
          ] as const).map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              variant={stage === value ? "default" : "outline"}
              onClick={() => { setStage(value); setPage(1); }}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="relative lg:w-80">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search request, booking, or customer"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Request</TableHead>
              <TableHead>Booking</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Stage</TableHead>
              <TableHead>Refund</TableHead>
              <TableHead>Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">Loading queue...</TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                  No cancellation requests in this queue.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <Link href={`/cancellations/requests/${row.id}`} className="font-medium text-primary hover:underline">
                      {row.reference}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/bookings/${row.booking.id}`} className="hover:underline">{row.booking.publicRef}</Link>
                    {row.booking.pnr && <p className="text-xs text-muted-foreground">PNR: {row.booking.pnr}</p>}
                  </TableCell>
                  <TableCell>{row.booking.customer.name}</TableCell>
                  <TableCell>
                    <Badge variant={row.category === "B2B" ? "default" : "secondary"}>{row.category}</Badge>
                  </TableCell>
                  <TableCell>{cancellationStageLabel(row.stage, row.category)}</TableCell>
                  <TableCell>{formatCurrency(cancellationRefundAmount(row))}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {formatDateTime(row.stageUpdatedAt)}
                    {row.assignedTo && <p className="text-xs">{row.assignedTo.name}</p>}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{total} requests</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="flex items-center px-2 text-sm">Page {page} of {totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
