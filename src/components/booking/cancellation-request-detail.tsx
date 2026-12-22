"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePermissions } from "@/components/auth/permissions-provider";
import {
  cancellationRefundAmount,
  cancellationStageLabel,
  cancellationStagesFor,
  isOpenCancellationStage,
} from "@/lib/cancellation-request";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type { CancellationCategory, CancellationRequestStage } from "@prisma/client";

interface RequestDetail {
  id: string;
  reference: string;
  category: CancellationCategory;
  stage: CancellationRequestStage;
  reason: string;
  notes: string | null;
  airlineRefund: string | number | null;
  supplierCharges: string | number | null;
  agencyCharges: string | number | null;
  customerRefund: string | number | null;
  cancellationFee: string | number | null;
  supplierPenalty: string | number | null;
  refundToCredit: boolean;
  createdAt: string;
  booking: {
    id: string;
    publicRef: string;
    pnr: string | null;
    customer: { name: string; phone: string; email: string | null };
  };
  events: Array<{
    id: string;
    stage: CancellationRequestStage;
    note: string | null;
    notified: boolean;
    createdAt: string;
    user: { name: string } | null;
  }>;
}

export function CancellationRequestDetail({ requestId }: { requestId: string }) {
  const { can } = usePermissions();
  const [request, setRequest] = useState<RequestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [stage, setStage] = useState<CancellationRequestStage>("REQUESTED");
  const [note, setNote] = useState("");
  const [airlineRefund, setAirlineRefund] = useState("");
  const [supplierCharges, setSupplierCharges] = useState("");
  const [agencyCharges, setAgencyCharges] = useState("");
  const [customerRefund, setCustomerRefund] = useState("");
  const [cancellationFee, setCancellationFee] = useState("");
  const [supplierPenalty, setSupplierPenalty] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/crm/cancellation-requests/${requestId}`);
    const data = await res.json();
    if (res.ok) {
      setRequest(data);
      setStage(data.stage);
      setAirlineRefund(data.airlineRefund != null ? String(data.airlineRefund) : "");
      setSupplierCharges(data.supplierCharges != null ? String(data.supplierCharges) : "");
      setAgencyCharges(data.agencyCharges != null ? String(data.agencyCharges) : "");
      setCustomerRefund(data.customerRefund != null ? String(data.customerRefund) : "");
      setCancellationFee(data.cancellationFee != null ? String(data.cancellationFee) : "");
      setSupplierPenalty(data.supplierPenalty != null ? String(data.supplierPenalty) : "");
    } else {
      setRequest(null);
    }
    setLoading(false);
  }, [requestId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveStage() {
    if (!request) return;
    setSaving(true);
    const res = await fetch(`/api/crm/cancellation-requests/${request.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage,
        note,
        airlineRefund: airlineRefund ? Number(airlineRefund) : undefined,
        supplierCharges: supplierCharges ? Number(supplierCharges) : undefined,
        agencyCharges: agencyCharges ? Number(agencyCharges) : undefined,
        customerRefund: customerRefund ? Number(customerRefund) : undefined,
        cancellationFee: cancellationFee ? Number(cancellationFee) : undefined,
        supplierPenalty: supplierPenalty ? Number(supplierPenalty) : undefined,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      toast.error(data.error || "Could not update the refund stage");
      return;
    }
    toast.success("Stage updated. Customer status update sent.");
    setNote("");
    await load();
  }

  if (loading) return <p className="text-sm text-muted-foreground">Loading cancellation request...</p>;
  if (!request) return <p className="text-sm text-destructive">Cancellation request not found.</p>;

  const open = isOpenCancellationStage(request.stage);

  return (
    <div className="space-y-6">
      <Header
        title={request.reference}
        description={`${request.booking.publicRef} · ${request.booking.customer.name}`}
        actions={
          <Link href="/cancellations">
            <Button variant="outline" size="sm"><ArrowLeft className="mr-2 h-4 w-4" />Queue</Button>
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>{cancellationStageLabel(request.stage, request.category)}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">{request.reason}</p>
              </div>
              <Badge variant={request.category === "B2B" ? "default" : "secondary"}>{request.category}</Badge>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p><span className="text-muted-foreground">Booking:</span>{" "}
                <Link href={`/bookings/${request.booking.id}`} className="text-primary hover:underline">{request.booking.publicRef}</Link>
              </p>
              <p><span className="text-muted-foreground">Customer phone:</span> {request.booking.customer.phone}</p>
              <p><span className="text-muted-foreground">Refund amount:</span> {formatCurrency(cancellationRefundAmount(request))}</p>
              {request.category === "B2B" ? (
                <div className="rounded-lg border p-3 space-y-1">
                  <p>Refund from airlines: {formatCurrency(Number(request.airlineRefund || 0))}</p>
                  <p>Supplier charges: {formatCurrency(Number(request.supplierCharges || 0))}</p>
                  <p>Agency charges: {formatCurrency(Number(request.agencyCharges || 0))}</p>
                </div>
              ) : (
                <div className="rounded-lg border p-3 space-y-1">
                  <p>Refund to customer: {formatCurrency(Number(request.customerRefund || 0))}</p>
                  <p>Cancellation fee: {formatCurrency(Number(request.cancellationFee || 0))}</p>
                  <p>Supplier penalty: {formatCurrency(Number(request.supplierPenalty || 0))}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {(can("bookings", "edit") || can("cancellations", "edit")) && open && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Update refund stage</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Saving a stage sends the customer an email and WhatsApp update for this refund.
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  <Label>Stage</Label>
                  <Select value={stage} onValueChange={(value) => setStage(value as CancellationRequestStage)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {cancellationStagesFor(request.category).map((value) => (
                        <SelectItem key={value} value={value}>{cancellationStageLabel(value, request.category)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {request.category === "B2B" ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-2"><Label>Airline refund</Label><Input type="number" min="0" value={airlineRefund} onChange={(e) => setAirlineRefund(e.target.value)} /></div>
                    <div className="space-y-2"><Label>Supplier charges</Label><Input type="number" min="0" value={supplierCharges} onChange={(e) => setSupplierCharges(e.target.value)} /></div>
                    <div className="space-y-2"><Label>Agency charges</Label><Input type="number" min="0" value={agencyCharges} onChange={(e) => setAgencyCharges(e.target.value)} /></div>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-2"><Label>Customer refund</Label><Input type="number" min="0" value={customerRefund} onChange={(e) => setCustomerRefund(e.target.value)} /></div>
                    <div className="space-y-2"><Label>Cancellation fee</Label><Input type="number" min="0" value={cancellationFee} onChange={(e) => setCancellationFee(e.target.value)} /></div>
                    <div className="space-y-2"><Label>Supplier penalty</Label><Input type="number" min="0" value={supplierPenalty} onChange={(e) => setSupplierPenalty(e.target.value)} /></div>
                  </div>
                )}
                <div className="space-y-2">
                  <Label>Update note for the customer</Label>
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Airline has started the refund review" />
                </div>
                <Button onClick={() => void saveStage()} disabled={saving}>
                  {saving ? "Updating..." : "Save stage and notify customer"}
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        <Card>
          <CardHeader><CardTitle className="text-base">Refund history</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {request.events.map((event) => (
              <div key={event.id} className="text-sm">
                <p className="font-medium">{cancellationStageLabel(event.stage, request.category)}</p>
                {event.note && <p>{event.note}</p>}
                <p className="text-xs text-muted-foreground">
                  {event.user?.name ? `${event.user.name} · ` : ""}
                  {formatDateTime(event.createdAt)}
                  {event.notified ? " · Customer notified" : ""}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
