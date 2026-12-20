"use client";

import { useEffect, useState } from "react";
import { usePermissions } from "@/components/auth/permissions-provider";
import { toast } from "sonner";
import { CheckCircle2, Radar, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface FlightTrackerStatus {
  configured: boolean;
  hasSettingsKey: boolean;
  hasEnvKey: boolean;
  keyHint: string | null;
}

export function FlightTrackerSettings() {
  const { can } = usePermissions();
  const [status, setStatus] = useState<FlightTrackerStatus | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [loading, setLoading] = useState(false);

  async function loadStatus() {
    const res = await fetch("/api/crm/flight-tracker");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load flight tracker settings");
    setStatus(data);
  }

  useEffect(() => {
    loadStatus().catch(() => setStatus(null));
  }, []);

  async function saveKey() {
    setLoading(true);
    try {
      const res = await fetch("/api/crm/flight-tracker", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      setStatus(data);
      setApiKey("");
      toast.success("Flight tracker API key saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save flight tracker API key");
    } finally {
      setLoading(false);
    }
  }

  async function clearKey() {
    setLoading(true);
    try {
      const res = await fetch("/api/crm/flight-tracker", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clear: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to clear");
      setStatus(data);
      toast.success("Flight tracker API key removed");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to remove flight tracker API key");
    } finally {
      setLoading(false);
    }
  }

  if (!can("settings", "edit")) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          Only admins can configure the flight tracker.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Radar className="h-5 w-5" />
          Flight tracker
        </CardTitle>
        <CardDescription>
          Used when a flight booking is created. Customers get delay, gate, and status updates by email.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {status && (
          <div className="flex flex-wrap items-center gap-2">
            {status.configured ? (
              <Badge variant="default" className="gap-1">
                <CheckCircle2 className="h-3 w-3" /> Configured
              </Badge>
            ) : (
              <Badge variant="destructive" className="gap-1">
                <XCircle className="h-3 w-3" /> Not configured
              </Badge>
            )}
            {status.keyHint && <Badge variant="outline">{status.keyHint}</Badge>}
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="flight-tracker-key">FlightByte API key</Label>
          <Input
            id="flight-tracker-key"
            type="password"
            autoComplete="off"
            placeholder={status?.hasSettingsKey ? "Enter a new key to replace the saved key" : "Paste the FlightByte API key"}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            The key is stored for this CRM only and is never shown again after saving.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={saveKey} disabled={loading || apiKey.trim().length < 8}>
            Save API key
          </Button>
          {status?.hasSettingsKey && (
            <Button type="button" variant="outline" onClick={clearKey} disabled={loading}>
              Remove saved key
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
