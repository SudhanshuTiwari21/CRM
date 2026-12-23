"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/components/auth/permissions-provider";
import { formatDateTime } from "@/lib/utils";

interface TicketMessage {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  fromEmail: string;
  toEmail: string;
  subject: string;
  bodyText: string;
  emailError: string | null;
  createdAt: string;
  sentBy: { name: string } | null;
}

interface TicketEvent {
  id: string;
  action: string;
  createdAt: string;
  user: { name: string } | null;
}

interface TicketDetail {
  id: string;
  reference: string;
  status: "OPEN" | "CLOSED";
  subject: string;
  customerName: string;
  customerEmail: string;
  closedAt: string | null;
  reopenedAt: string | null;
  createdAt: string;
  assignedTo: { name: string } | null;
  customer: { id: string; name: string; phone: string } | null;
  messages: TicketMessage[];
  events: TicketEvent[];
}

const EVENT_LABELS: Record<string, string> = {
  CREATED: "Ticket created from customer email",
  CUSTOMER_REPLY: "Customer replied",
  REOPENED: "Ticket reopened by customer reply",
  REPLIED: "Reply emailed to customer",
  CLOSED: "Ticket closed after reply",
};

export function SupportTicketDetail({ ticketId }: { ticketId: string }) {
  const { can } = usePermissions();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTicket = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/crm/support/${ticketId}`);
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Ticket not found");
      setTicket(null);
    } else {
      setTicket(data);
      setError(null);
    }
    setLoading(false);
  }, [ticketId]);

  useEffect(() => {
    void loadTicket();
  }, [loadTicket]);

  async function sendReply() {
    if (!reply.trim()) return;
    setSending(true);
    const res = await fetch(`/api/crm/support/${ticketId}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: reply }),
    });
    const data = await res.json();
    setSending(false);
    if (!res.ok) {
      toast.error(data.error || "Could not send the reply");
      await loadTicket();
      return;
    }
    const whatsapp = data.whatsapp as { success?: boolean; skipped?: boolean; error?: string } | undefined;
    if (whatsapp?.success) {
      toast.success(`Reply sent by email and WhatsApp. Ticket ${ticket?.reference || ""} is closed.`);
    } else if (whatsapp?.skipped) {
      toast.success(`Reply emailed. Ticket ${ticket?.reference || ""} is closed. WhatsApp was skipped: ${whatsapp.error || "no customer phone"}`);
      if ((whatsapp.error || "").toLowerCase().includes("not configured")) {
        toast.warning("Configure WhatsApp in Settings before ticket replies can be sent on WhatsApp.");
      }
    } else {
      toast.success(`Reply emailed. Ticket ${ticket?.reference || ""} is closed. WhatsApp failed: ${whatsapp?.error || "not delivered"}`);
    }
    setReply("");
    await loadTicket();
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading ticket...</p>;
  }

  if (!ticket) {
    return (
      <div className="space-y-4">
        <Link href="/support" className="inline-flex items-center text-sm text-primary hover:underline">
          <ArrowLeft className="mr-2 h-4 w-4" />Back to support
        </Link>
        <p className="text-sm text-destructive">{error || "Ticket not found"}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Header
        title={ticket.reference}
        description={ticket.subject}
        actions={
          <Link href="/support">
            <Button variant="outline" size="sm">
              <ArrowLeft className="mr-2 h-4 w-4" />All tickets
            </Button>
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>{ticket.customerName}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">{ticket.customerEmail}</p>
              </div>
              <Badge variant={ticket.status === "OPEN" ? "warning" : "success"}>{ticket.status}</Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              {ticket.messages.map((message) => (
                <div
                  key={message.id}
                  className={`rounded-lg border p-4 ${message.direction === "OUTBOUND" ? "bg-muted/40" : "bg-background"}`}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {message.direction === "INBOUND" ? "Customer" : message.sentBy?.name || "Support"} · {message.fromEmail}
                    </span>
                    <span>{formatDateTime(message.createdAt)}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{message.bodyText}</p>
                  {message.emailError && (
                    <p className="mt-2 text-xs text-destructive">Email failed: {message.emailError}</p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          {can("support", "edit") && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Reply to customer</CardTitle>
                <p className="text-sm text-muted-foreground">
                  The email includes ticket reference {ticket.reference}. If the customer has a phone number in CRM, the same reply is also sent on WhatsApp. Sending the reply closes this ticket. If the customer replies, the same ticket opens again.
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Write the response the customer should receive"
                  rows={6}
                />
                <Button onClick={() => void sendReply()} disabled={sending || !reply.trim()}>
                  {sending ? "Sending reply..." : "Send reply and close ticket"}
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ticket details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p><span className="text-muted-foreground">Opened:</span> {formatDateTime(ticket.createdAt)}</p>
              <p><span className="text-muted-foreground">Assigned:</span> {ticket.assignedTo?.name || "Unassigned"}</p>
              {ticket.closedAt && <p><span className="text-muted-foreground">Closed:</span> {formatDateTime(ticket.closedAt)}</p>}
              {ticket.reopenedAt && <p><span className="text-muted-foreground">Reopened:</span> {formatDateTime(ticket.reopenedAt)}</p>}
              {ticket.customer && (
                <p>
                  <span className="text-muted-foreground">CRM customer:</span>{" "}
                  <Link href={`/customers/${ticket.customer.id}`} className="text-primary hover:underline">
                    {ticket.customer.name}
                  </Link>
                </p>
              )}
              <p>
                <span className="text-muted-foreground">WhatsApp:</span>{" "}
                {ticket.customer?.phone || "No customer phone on file"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Activity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {ticket.events.map((event) => (
                <div key={event.id} className="text-sm">
                  <p>{EVENT_LABELS[event.action] || event.action}</p>
                  <p className="text-xs text-muted-foreground">
                    {event.user?.name ? `${event.user.name} · ` : ""}
                    {formatDateTime(event.createdAt)}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
