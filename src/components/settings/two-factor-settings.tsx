"use client";

import { useEffect, useState } from "react";
import { startRegistration, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StepUpChallenge } from "@/components/auth/step-up-challenge";
import { LoginCredentialsSettings } from "@/components/settings/login-credentials-settings";

interface PasskeyRow {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export function TwoFactorSettings() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [passkeys, setPasskeys] = useState<PasskeyRow[]>([]);
  const [name, setName] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/crm/passkeys");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not load passkeys");
    setPasskeys(data.passkeys || []);
  }

  useEffect(() => {
    load()
      .catch((error) => toast.error(error instanceof Error ? error.message : "Could not load passkeys"))
      .finally(() => setLoading(false));
  }, []);

  async function addPasskey() {
    setBusy(true);
    try {
      if (!browserSupportsWebAuthn()) throw new Error("This browser does not support passkeys");
      const optionsRes = await fetch("/api/crm/passkeys/register/options", { method: "POST" });
      const started = await optionsRes.json();
      if (!optionsRes.ok) throw new Error(started.error || "Could not start passkey setup");
      const response = await startRegistration(started.options);
      const verifyRes = await fetch("/api/crm/passkeys/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: started.challengeId,
          response,
          name: name.trim() || `Passkey ${passkeys.length + 1}`,
        }),
      });
      const verified = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(verified.error || "Passkey could not be saved");
      setName("");
      await load();
      toast.success("Passkey added");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add passkey");
    } finally {
      setBusy(false);
    }
  }

  async function removePasskey(ticket: string) {
    if (!removingId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/crm/passkeys/${removingId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not remove passkey");
      setRemovingId(null);
      await load();
      toast.success("Passkey removed");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove passkey");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
    <LoginCredentialsSettings />
    {loading ? (
      <div className="py-8 text-center text-sm text-muted-foreground">Loading security settings...</div>
    ) : (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Passkeys</CardTitle>
        <CardDescription>
          Passkeys are the primary sign-in check. Add more than one, for example a laptop and a phone. If a passkey is unavailable, sign-in can send a code to the agency email in Settings.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3">
          {passkeys.length === 0 && (
            <p className="text-sm text-muted-foreground">No passkeys yet. Add one here or on the next sign-in.</p>
          )}
          {passkeys.map((passkey) => (
            <div key={passkey.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
              <div>
                <p className="font-medium">{passkey.name}</p>
                <p className="text-xs text-muted-foreground">
                  Added {new Date(passkey.createdAt).toLocaleString()}
                  {passkey.lastUsedAt ? ` · Last used ${new Date(passkey.lastUsedAt).toLocaleString()}` : ""}
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setRemovingId(passkey.id)}>
                Remove
              </Button>
            </div>
          ))}
        </div>

        {removingId && (
          <StepUpChallenge
            onCancel={() => setRemovingId(null)}
            onVerified={(ticket) => removePasskey(ticket)}
          />
        )}

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="passkey-name">Passkey name</Label>
            <Input
              id="passkey-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Office laptop"
            />
          </div>
          <Button type="button" onClick={() => void addPasskey()} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Add passkey
          </Button>
        </div>
      </CardContent>
    </Card>
    )}
    </div>
  );
}
