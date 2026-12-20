"use client";

import { useState } from "react";
import { startAuthentication, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function StepUpChallenge({
  onVerified,
  onCancel,
  description = "This change needs a passkey, or an email code sent to the agency profile email.",
}: {
  onVerified: (ticket: string) => Promise<void> | void;
  onCancel: () => void;
  description?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [challengeId, setChallengeId] = useState("");
  const [hasPasskeys, setHasPasskeys] = useState(false);
  const [otpAvailable, setOtpAvailable] = useState(false);
  const [otpDestination, setOtpDestination] = useState<string | null>(null);
  const [otpMode, setOtpMode] = useState(false);
  const [code, setCode] = useState("");

  async function start() {
    const res = await fetch("/api/crm/two-factor/step-up", { method: "POST" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not start confirmation");
    setChallengeId(data.challengeId);
    setHasPasskeys(Boolean(data.hasPasskeys));
    setOtpAvailable(Boolean(data.otpAvailable));
    setOtpDestination(data.otpDestination || null);
    return data as { challengeId: string; hasPasskeys: boolean };
  }

  async function confirmPasskey() {
    setLoading(true);
    try {
      if (!browserSupportsWebAuthn()) throw new Error("This browser does not support passkeys");
      const started = challengeId ? { challengeId, hasPasskeys } : await start();
      if (!started.hasPasskeys) throw new Error("No passkey is configured. Use an email code instead.");
      const optionsRes = await fetch("/api/crm/two-factor/step-up/passkey/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: started.challengeId }),
      });
      const options = await optionsRes.json();
      if (!optionsRes.ok) throw new Error(options.error || "Could not start passkey confirmation");
      const response = await startAuthentication(options);
      const verifyRes = await fetch("/api/crm/two-factor/step-up/passkey/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: started.challengeId, response }),
      });
      const verified = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(verified.error || "Passkey could not be verified");
      await onVerified(verified.ticket);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Confirmation failed");
    } finally {
      setLoading(false);
    }
  }

  async function sendCode() {
    setLoading(true);
    try {
      const started = challengeId ? { challengeId } : await start();
      const res = await fetch("/api/crm/two-factor/step-up/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: started.challengeId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send the email code");
      setOtpDestination(data.destination || otpDestination);
      setOtpMode(true);
      toast.success(`Code sent to ${data.destination || "the agency email"}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send the email code");
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode() {
    setLoading(true);
    try {
      const res = await fetch("/api/crm/two-factor/step-up/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid email code");
      await onVerified(data.ticket);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Invalid email code");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="text-sm font-medium">Confirm this change</p>
      <p className="text-sm text-muted-foreground">
        {description}
      </p>
      {!otpMode ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void confirmPasskey()} disabled={loading}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Use passkey
          </Button>
          <Button type="button" variant="outline" onClick={() => void sendCode()} disabled={loading}>
            Try another way
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="step-up-code">Email code sent to {otpDestination || "the agency email"}</Label>
          <Input id="step-up-code" value={code} onChange={(event) => setCode(event.target.value)} />
          <div className="flex gap-2">
            <Button type="button" onClick={() => void verifyCode()} disabled={loading || code.trim().length < 6}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm
            </Button>
            <Button type="button" variant="ghost" onClick={onCancel} disabled={loading}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {!otpAvailable && otpMode === false && challengeId && (
        <p className="text-xs text-muted-foreground">Email codes need the agency email in Settings.</p>
      )}
    </div>
  );
}
