"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  createColumnHelper,
} from "@tanstack/react-table";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/booking/status-badge";
import { Badge } from "@/components/ui/badge";
import { CHANNEL_LABELS, PRODUCT_LABELS } from "@/lib/constants";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type { BookingStatus, BookingChannel, ProductType } from "@prisma/client";
import type { FlightPassenger } from "@/types/booking";
import { freqFlyerStatusLabel } from "@/lib/frequent-flyer";
import { specialAssistanceStatusLabel } from "@/lib/special-assistance";
import { ChevronLeft, ChevronRight, FileStack, Search } from "lucide-react";
import { parseApiResponse } from "@/lib/parse-api-response";
import { toast } from "sonner";
import { CloneBookingButton } from "@/components/booking/clone-booking-button";
import { usePermissions } from "@/components/auth/permissions-provider";

interface BookingRow {
  id: string;
  publicRef: string;
  pnr: string | null;
  status: BookingStatus;
  channel: BookingChannel;
  productType: ProductType;
  totalAmount: string | number;
  createdAt: string;
  customer: { id?: string; name: string; phone: string };
  assignedAgent?: { name: string } | null;
  flightBooking?: {
    freqFlyerUpdatedToAirline: boolean;
    specialAssistanceUpdatedToAirline: boolean;
    passengers: unknown;
  } | null;
}

const columnHelper = createColumnHelper<BookingRow>();

export function BookingsTable() {
  const { can } = usePermissions();
  const canClone = can("bookings", "create");
  const searchParams = useSearchParams();
  const [data, setData] = useState<BookingRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [combining, setCombining] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [status, setStatus] = useState(searchParams.get("status") || "all");
  const [channel, setChannel] = useState(searchParams.get("channel") || "all");
  const [productType, setProductType] = useState(searchParams.get("productType") || "all");

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: "20" });
    if (search) params.set("search", search);
    if (status !== "all") params.set("status", status);
    if (channel !== "all") params.set("channel", channel);
    if (productType !== "all") params.set("productType", productType);

    const res = await fetch(`/api/crm/bookings?${params}`);
    const { ok, data: json } = await parseApiResponse(res);
    if (ok) {
      setData((json.bookings as BookingRow[]) || []);
      setTotal((json.total as number) || 0);
    } else {
      setData([]);
      setTotal(0);
    }
    setLoading(false);
  }, [page, search, status, channel, productType]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const selectedRows = useMemo(
    () => data.filter((row) => selectedIds.includes(row.id)),
    [data, selectedIds]
  );

  const pageSelectedCount = data.filter((row) => selectedIds.includes(row.id)).length;
  const allPageSelected = data.length > 0 && pageSelectedCount === data.length;

  function toggleRow(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function togglePage() {
    if (allPageSelected) {
      const pageIds = new Set(data.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
      return;
    }
    setSelectedIds((prev) => [...new Set([...prev, ...data.map((r) => r.id)])]);
  }

  async function combineInvoices() {
    if (selectedIds.length < 2) {
      toast.error("Select at least 2 bookings");
      return;
    }
    const customerKeys = new Set(
      selectedRows.map((r) => r.customer.id || r.customer.phone || r.customer.name)
    );
    if (selectedRows.length === selectedIds.length && customerKeys.size > 1) {
      toast.error("Combined invoice requires the same customer on all selected bookings");
      return;
    }

    setCombining(true);
    try {
      const res = await fetch("/api/crm/invoices/combine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingIds: selectedIds }),
      });
      const { ok, data: json, error } = await parseApiResponse(res);
      if (!ok) throw new Error(error || "Failed to combine invoices");

      toast.success(`Combined invoice created for ${(json.publicRefs as string[])?.join(", ")}`);
      if (json.downloadUrl) {
        window.open(String(json.downloadUrl), "_blank", "noopener,noreferrer");
      }
      setSelectedIds([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to combine invoices");
    } finally {
      setCombining(false);
    }
  }

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: "select",
        header: () => (
          <input
            type="checkbox"
            aria-label="Select all on page"
            checked={allPageSelected}
            onChange={togglePage}
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label={`Select ${row.original.publicRef}`}
            checked={selectedIds.includes(row.original.id)}
            onChange={() => toggleRow(row.original.id)}
          />
        ),
      }),
      columnHelper.accessor("publicRef", {
        header: "Booking ID",
        cell: (info) => (
          <div className="flex flex-col items-start gap-1">
            <Link href={`/bookings/${info.row.original.id}`} className="font-medium text-primary hover:underline">
              {info.getValue()}
            </Link>
            {canClone ? <CloneBookingButton bookingId={info.row.original.id} /> : null}
          </div>
        ),
      }),
      columnHelper.accessor("customer.name", { header: "Customer" }),
      columnHelper.accessor("productType", {
        header: "Product",
        cell: (info) => <Badge variant="outline">{PRODUCT_LABELS[info.getValue()]}</Badge>,
      }),
      columnHelper.accessor("channel", {
        header: "Channel",
        cell: (info) => <span className="text-sm text-muted-foreground">{CHANNEL_LABELS[info.getValue()]}</span>,
      }),
      columnHelper.accessor("pnr", {
        header: "PNR",
        cell: (info) => info.getValue() || <span className="text-muted-foreground">-</span>,
      }),
      columnHelper.accessor("status", {
        header: "Status",
        cell: (info) => <StatusBadge status={info.getValue()} />,
      }),
      columnHelper.display({
        id: "freqFlyerUpdated",
        header: "FF Updated to Airline",
        cell: ({ row }) => {
          const fb = row.original.flightBooking;
          if (!fb || row.original.productType !== "FLIGHT") {
            return <span className="text-muted-foreground">-</span>;
          }
          const passengers = (fb.passengers as FlightPassenger[]) || [];
          const status = freqFlyerStatusLabel("FLIGHT", passengers, fb.freqFlyerUpdatedToAirline);
          if (status === "na") return <span className="text-muted-foreground">-</span>;
          return (
            <Badge variant={status === "yes" ? "success" : "warning"} className="font-normal">
              {status === "yes" ? "Yes" : "No"}
            </Badge>
          );
        },
      }),
      columnHelper.display({
        id: "specialAssistanceUpdated",
        header: "Assistance Updated",
        cell: ({ row }) => {
          const fb = row.original.flightBooking;
          if (!fb || row.original.productType !== "FLIGHT") {
            return <span className="text-muted-foreground">-</span>;
          }
          const passengers = (fb.passengers as FlightPassenger[]) || [];
          const status = specialAssistanceStatusLabel(
            "FLIGHT",
            passengers,
            fb.specialAssistanceUpdatedToAirline
          );
          if (status === "na") return <span className="text-muted-foreground">-</span>;
          return (
            <Badge variant={status === "yes" ? "success" : "warning"} className="font-normal">
              {status === "yes" ? "Yes" : "No"}
            </Badge>
          );
        },
      }),
      columnHelper.accessor("totalAmount", {
        header: "Amount",
        cell: (info) => formatCurrency(info.getValue()),
      }),
      columnHelper.accessor("createdAt", {
        header: "Created",
        cell: (info) => <span className="text-sm text-muted-foreground">{formatDateTime(info.getValue())}</span>,
      }),
    ],
    [allPageSelected, selectedIds, canClone]
  );

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const totalPages = Math.ceil(total / 20);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by ID, PNR, name, phone..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-40"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="PROCESSING">Processing</SelectItem>
            <SelectItem value="CONFIRMED">Confirmed</SelectItem>
            <SelectItem value="TICKET_SENT">Ticket Sent</SelectItem>
            <SelectItem value="DRAFT">Draft</SelectItem>
            <SelectItem value="FAILED">Failed</SelectItem>
            <SelectItem value="CANCELLED">Cancelled</SelectItem>
          </SelectContent>
        </Select>
        <Select value={channel} onValueChange={(v) => { setChannel(v); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-40"><SelectValue placeholder="Channel" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Channels</SelectItem>
            <SelectItem value="LIVE_API">Live API</SelectItem>
            <SelectItem value="HELD">Held</SelectItem>
            <SelectItem value="OFFLINE">Offline</SelectItem>
          </SelectContent>
        </Select>
        <Select value={productType} onValueChange={(v) => { setProductType(v); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-36"><SelectValue placeholder="Product" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Products</SelectItem>
            <SelectItem value="FLIGHT">Flight</SelectItem>
            <SelectItem value="HOTEL">Hotel</SelectItem>
            <SelectItem value="BUS">Bus</SelectItem>
            <SelectItem value="VISA">Visa</SelectItem>
            <SelectItem value="ACTIVITY">Activities</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 dark:border-sky-900 dark:bg-sky-950/30">
          <p className="text-sm text-sky-950 dark:text-sky-100">
            {selectedIds.length} booking{selectedIds.length === 1 ? "" : "s"} selected for combined invoice
            {selectedRows.length > 0
              ? ` · ${[...new Set(selectedRows.map((r) => r.customer.name))].join(", ")}`
              : ""}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setSelectedIds([])}>
              Clear
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={selectedIds.length < 2 || combining}
              onClick={combineInvoices}
            >
              <FileStack className="mr-1.5 h-4 w-4" />
              {combining ? "Combining…" : "Combine into one invoice"}
            </Button>
          </div>
        </div>
      )}

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((h) => (
                  <TableHead key={h.id}>
                    {flexRender(h.column.columnDef.header, h.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  Loading...
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  No bookings found
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} data-state={selectedIds.includes(row.original.id) ? "selected" : undefined}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Showing {data.length} of {total} bookings
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="flex items-center px-2 text-sm">Page {page} of {totalPages || 1}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
