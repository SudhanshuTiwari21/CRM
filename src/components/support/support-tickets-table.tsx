"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Search, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";

type TicketStatus = "OPEN" | "CLOSED" | "ALL";

interface TicketRow {
  id: string;
  reference: string;
  status: "OPEN" | "CLOSED";
  subject: string;
  customerName: string;
  customerEmail: string;
  lastMessageAt: string;
  assignedTo: { name: string } | null;
  _count: { messages: number };
}

export function SupportTicketsTable() {
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [openCount, setOpenCount] = useState(0);
  const [closedCount, setClosedCount] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<TicketStatus>("OPEN");
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [mailboxError, setMailboxError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), status });
    if (search) params.set("search", search);
    const res = await fetch(`/api/crm/support?${params}`);
    const data = await res.json();
    setTickets(data.tickets || []);
    setTotal(data.total || 0);
    setTotalPages(data.totalPages || 1);
    setOpenCount(data.openCount || 0);
    setClosedCount(data.closedCount || 0);
    setMailboxError(data.mailbox?.lastError || null);
    setLastSyncedAt(data.mailbox?.lastSyncedAt || null);
    setLoading(false);
  }, [page, search, status]);

  const syncInbox = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/crm/support/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) setMailboxError(data.error || "Could not check the support inbox");
      else if (data.error) setMailboxError(data.error);
      else setMailboxError(null);
    } catch {
      setMailboxError("Could not check the support inbox");
    } finally {
      setSyncing(false);
      await fetchTickets();
    }
  }, [fetchTickets]);

  useEffect(() => {
    void syncInbox();
  }, [syncInbox]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {([
            ["OPEN", `Open ${openCount}`],
            ["CLOSED", `Closed ${closedCount}`],
            ["ALL", "All"],
          ] as const).map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              variant={status === value ? "default" : "outline"}
              onClick={() => { setStatus(value); setPage(1); }}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search reference, customer, or subject"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <Button variant="outline" size="sm" onClick={() => void syncInbox()} disabled={syncing}>
            <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Checking inbox" : "Check inbox"}
          </Button>
        </div>
      </div>

      {mailboxError && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {mailboxError}
        </p>
      )}
      {!mailboxError && lastSyncedAt && (
        <p className="text-sm text-muted-foreground">Inbox last checked {formatDateTime(lastSyncedAt)}</p>
      )}

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Reference</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Messages</TableHead>
              <TableHead>Last activity</TableHead>
              <TableHead>Assigned</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">Loading tickets...</TableCell>
              </TableRow>
            ) : tickets.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                  No support tickets yet. Customer emails to the brand support address appear here.
                </TableCell>
              </TableRow>
            ) : (
              tickets.map((ticket) => (
                <TableRow key={ticket.id}>
                  <TableCell>
                    <Link href={`/support/${ticket.id}`} className="font-medium text-primary hover:underline">
                      {ticket.reference}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{ticket.customerName}</div>
                    <div className="text-xs text-muted-foreground">{ticket.customerEmail}</div>
                  </TableCell>
                  <TableCell className="max-w-xs truncate">{ticket.subject}</TableCell>
                  <TableCell>
                    <Badge variant={ticket.status === "OPEN" ? "warning" : "success"}>{ticket.status}</Badge>
                  </TableCell>
                  <TableCell>{ticket._count.messages}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDateTime(ticket.lastMessageAt)}</TableCell>
                  <TableCell>{ticket.assignedTo?.name || "Unassigned"}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{total} tickets</p>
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
