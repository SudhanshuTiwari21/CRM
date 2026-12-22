"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormSettingToggle } from "@/components/booking/edit-form-section";
import { usePermissions } from "@/components/auth/permissions-provider";
import { formatDateTime } from "@/lib/utils";
import {
  VISA_CASE_STATUS_OPTIONS,
  parseVisaTrackingHistory,
  visaCaseStatusLabel,
} from "@/lib/visa-tracking";

export type VisaCaseTrackingValue = {
  trackingEnabled: boolean;
  caseStatus: string;
  trackingNumber: string | null;
  trackingUrl: string | null;
  trackingUpdatedAt: string | Date | null;
  trackingHistory: unknown;
};

export function VisaCaseTracking({
  bookingId,
  visa,
}: {
  bookingId: string;
  visa: VisaCaseTrackingValue;
}) {
  const router = useRouter();
  const { can } = usePermissions();
  const canEdit = can("bookings", "edit");
  const history = parseVisaTrackingHistory(visa.trackingHistory);
  const [enabled, setEnabled] = useState(visa.trackingEnabled);
  const [caseStatus, setCaseStatus] = useState(visa.caseStatus || "DOCUMENTS_PENDING");
  const [trackingNumber, setTrackingNumber] = useState(visa.trackingNumber || "");
  const [trackingUrl, setTrackingUrl] = useState(visa.trackingUrl || "");
  const [trackingNote, setTrackingNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(nextEnabled = enabled) {
    if (nextEnabled && trackingUrl.trim() && !/^https?:\/\//i.test(trackingUrl.trim())) {
      toast.error("Tracking link must start with http:// or https://");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/crm/bookings/${bookingId}/visa-tracking`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trackingEnabled: nextEnabled,
          caseStatus,
          trackingNumber: trackingNumber.trim(),
          trackingUrl: trackingUrl.trim(),
          trackingNote: trackingNote.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not update visa tracking");
      setEnabled(nextEnabled);
      setTrackingNote("");
      toast.success(nextEnabled ? "Visa tracking updated" : "Visa tracking turned off");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update visa tracking");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="text-base">Visa case tracking</CardTitle>
        {visa.trackingEnabled ? (
          <Badge>{visaCaseStatusLabel(visa.caseStatus)}</Badge>
        ) : (
          <Badge variant="outline">Tracking off</Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {visa.trackingEnabled ? (
          <div className="space-y-1">
            {visa.trackingNumber ? <p>Tracking No: {visa.trackingNumber}</p> : null}
            {visa.trackingUrl ? (
              <p>
                Tracking link:{" "}
                <a href={visa.trackingUrl} target="_blank" rel="noreferrer" className="text-primary underline">
                  {visa.trackingUrl}
                </a>
              </p>
            ) : null}
            {visa.trackingUpdatedAt ? (
              <p className="text-xs text-muted-foreground">Last update {formatDateTime(visa.trackingUpdatedAt)}</p>
            ) : null}
          </div>
        ) : (
          <p className="text-muted-foreground">Tracking is off for this visa case.</p>
        )}

        {history.length > 0 && (
          <ul className="space-y-1 text-xs text-muted-foreground">
            {[...history].reverse().map((event) => (
              <li key={`${event.at}-${event.status}-${event.note || ""}`}>
                {formatDateTime(event.at)} · {visaCaseStatusLabel(event.status)}
                {event.note ? ` · ${event.note}` : ""}
              </li>
            ))}
          </ul>
        )}

        {canEdit && (
          <div className="space-y-3 rounded-lg border p-3">
            <FormSettingToggle
              label="Track this visa case"
              description="Keep the application stage, tracking number, and status history on this booking."
              checked={enabled}
              onCheckedChange={setEnabled}
            />
            {enabled && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Case status</Label>
                  <Select value={caseStatus} onValueChange={setCaseStatus}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {VISA_CASE_STATUS_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Tracking number</Label>
                  <Input
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="Embassy or VAC tracking no."
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Tracking link</Label>
                  <Input
                    value={trackingUrl}
                    onChange={(e) => setTrackingUrl(e.target.value)}
                    placeholder="https://"
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Update note</Label>
                  <Textarea
                    value={trackingNote}
                    onChange={(e) => setTrackingNote(e.target.value)}
                    rows={2}
                    placeholder="Passport collected, submitted at VAC..."
                  />
                </div>
              </div>
            )}
            <Button type="button" size="sm" disabled={saving} onClick={() => save(enabled)}>
              {saving ? "Saving…" : enabled ? "Update tracking" : "Save tracking option"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
