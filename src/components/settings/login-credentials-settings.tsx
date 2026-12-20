"use client";

import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StepUpChallenge } from "@/components/auth/step-up-challenge";
import { loginPathForSlug } from "@/lib/crm-path";

export function LoginCredentialsSettings() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [savedEmail, setSavedEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    fetch("/api/crm/account/credentials")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load login credentials");
        setEmail(data.email || "");
        setSavedEmail(data.email || "");
      })
      .catch((error) => toast.error(error instanceof Error ? error.message : "Could not load login credentials"))
      .finally(() => setLoading(false));
  }, []);

  function startSave() {
    const nextEmail = email.trim().toLowerCase();
    if (!currentPassword) {
      toast.error("Enter your current password");
      return;
    }
    if (password && password !== confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }
    if (nextEmail === savedEmail.toLowerCase() && !password) {
      toast.error("Enter a new email or password");
      return;
    }
    setPending(true);
  }

  async function save(ticket: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/crm/account/credentials", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password: password || undefined,
          currentPassword,
          twoFactorTicket: ticket,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update login credentials");
      toast.success("Login credentials updated. Sign in again.");
      const slug = window.location.pathname.startsWith("/tr") ? "tr" : "btr";
      await signOut({ callbackUrl: loginPathForSlug(slug) });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update login credentials");
    } finally {
      setBusy(false);
      setPending(false);
    }
  }

  if (loading) {
    return <div className="py-6 text-center text-sm text-muted-foreground">Loading login credentials...</div>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Login credentials</CardTitle>
        <CardDescription>
          Change the email and password used to sign in. Saving asks for your current password and a passkey or agency email code.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="login-email">Login email</Label>
            <Input id="login-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="current-password">Current password</Label>
            <Input
              id="current-password"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Leave blank to keep the current password"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input
              id="confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </div>
        </div>
        <Button type="button" onClick={startSave} disabled={busy}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save login credentials
        </Button>
        {pending && (
          <StepUpChallenge
            description="Changing login credentials needs a passkey, or an email code sent to the agency profile email."
            onCancel={() => setPending(false)}
            onVerified={(ticket) => save(ticket)}
          />
        )}
      </CardContent>
    </Card>
  );
}
