"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { startAuthentication, startRegistration, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { useBranding } from "@/components/branding/branding-provider";
import { cn } from "@/lib/utils";
import { brandIdFromSlug, dashboardPathForSlug, withCrmPrefix, type BrandSlug } from "@/lib/crm-path";

function safeCallbackPath(raw: string | null, slug: BrandSlug) {
  const fallback = dashboardPathForSlug(slug);
  if (!raw) return fallback;
  let path = raw;
  if (!(raw.startsWith("/") && !raw.startsWith("//"))) {
    try {
      const url = new URL(raw);
      path = url.pathname + url.search;
    } catch {
      return fallback;
    }
  }
  if (path.startsWith(`/${slug}/`)) return path;
  if (path.startsWith("/btr/") || path.startsWith("/tr/")) return fallback;
  return withCrmPrefix(slug, path);
}

type Step = "password" | "setup" | "passkey" | "otp";

export function LoginForm({ brandSlug }: { brandSlug: BrandSlug }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = safeCallbackPath(searchParams.get("callbackUrl"), brandSlug);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [otpDestination, setOtpDestination] = useState<string | null>(null);
  const [otpAvailable, setOtpAvailable] = useState(false);
  const { brand } = useBranding();
  const isTechrecoil = brandSlug === "tr";
  const dbBrand = brandIdFromSlug(brandSlug) === "techrecoil" ? "TECHRECOIL" : "BOOK_TO_ROAM";

  async function finishSignIn(ticket: string) {
    const result = await signIn("credentials", {
      email,
      password,
      brand: dbBrand,
      ticket,
      redirect: false,
    });
    if (result?.error) {
      toast.error("Could not finish sign-in. Start again.");
      setStep("password");
      return;
    }
    router.push(callbackUrl);
    router.refresh();
  }

  async function completePasskey() {
    setLoading(true);
    try {
      if (!browserSupportsWebAuthn()) throw new Error("This browser does not support passkeys");
      const optionsRes = await fetch("/api/auth/passkey/login/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId }),
      });
      const options = await optionsRes.json();
      if (!optionsRes.ok) throw new Error(options.error || "Could not start passkey sign-in");
      const response = await startAuthentication(options);
      const verifyRes = await fetch("/api/auth/passkey/login/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, response }),
      });
      const verified = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(verified.error || "Passkey could not be verified");
      await finishSignIn(verified.ticket);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Passkey sign-in failed");
    } finally {
      setLoading(false);
    }
  }

  async function setupPasskey() {
    setLoading(true);
    try {
      if (!browserSupportsWebAuthn()) throw new Error("This browser does not support passkeys");
      const optionsRes = await fetch("/api/auth/passkey/register/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId }),
      });
      const options = await optionsRes.json();
      if (!optionsRes.ok) throw new Error(options.error || "Could not start passkey setup");
      const response = await startRegistration(options);
      const verifyRes = await fetch("/api/auth/passkey/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, response, name: "First passkey" }),
      });
      const verified = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(verified.error || "Passkey could not be saved");
      await finishSignIn(verified.ticket);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Passkey setup failed");
    } finally {
      setLoading(false);
    }
  }

  async function sendOtp() {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send the email code");
      setOtpDestination(data.destination || otpDestination);
      setStep("otp");
      toast.success(`Code sent to ${data.destination || "the agency email"}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send the email code");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    try {
      if (step === "password") {
        const formData = new FormData(e.currentTarget);
        const nextEmail = String(formData.get("email") || "");
        const nextPassword = String(formData.get("password") || "");
        setEmail(nextEmail);
        setPassword(nextPassword);

        const precheck = await fetch("/api/auth/precheck", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: nextEmail, password: nextPassword, brand: dbBrand }),
        });
        const data = await precheck.json();
        if (!precheck.ok) {
          toast.error("Invalid email or password");
          return;
        }
        setChallengeId(data.challengeId);
        setOtpAvailable(Boolean(data.otpAvailable));
        setOtpDestination(data.otpDestination || null);
        setStep(data.needsPasskeySetup ? "setup" : "passkey");
        return;
      }

      if (step === "otp") {
        const verifyRes = await fetch("/api/auth/otp/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ challengeId, code: otp }),
        });
        const verified = await verifyRes.json();
        if (!verifyRes.ok) {
          toast.error(verified.error || "Invalid email code");
          return;
        }
        await finishSignIn(verified.ticket);
      }
    } finally {
      setLoading(false);
    }
  }

  const description =
    step === "setup"
      ? "Set up a passkey for this login"
      : step === "passkey"
        ? "Confirm with your passkey"
        : step === "otp"
          ? `Enter the code sent to ${otpDestination || "the agency email"}`
          : isTechrecoil
            ? brand.heroTagline
            : "Sign in to your travel CRM";

  return (
    <div
      className={cn(
        "flex min-h-screen items-center justify-center p-4",
        isTechrecoil
          ? "bg-[#f15a22]"
          : "bg-gradient-to-br from-background via-background to-primary/5"
      )}
    >
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="space-y-4 text-center">
          <div className="mx-auto flex h-16 items-center justify-center">
            <img
              src={brand.logoSrc}
              alt={brand.label}
              className="max-h-16 w-auto max-w-[220px] object-contain"
            />
          </div>
          <div>
            <CardTitle className="text-2xl">{brand.label}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {step === "password" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder={isTechrecoil ? "you@techrecoil.com" : "you@booktoroam.com"}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" name="password" type="password" placeholder="••••••••" required />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Sign in
                </Button>
              </>
            )}

            {step === "setup" && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  A passkey uses this device, fingerprint, or screen lock. You can add more passkeys later in Settings.
                </p>
                <Button type="button" className="w-full" onClick={() => void setupPasskey()} disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Set up passkey
                </Button>
              </div>
            )}

            {step === "passkey" && (
              <Button type="button" className="w-full" onClick={() => void completePasskey()} disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Use passkey
              </Button>
            )}

            {step === "otp" && (
              <div className="space-y-2">
                <Label htmlFor="otp">Email code</Label>
                <Input
                  id="otp"
                  name="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="6-digit code"
                  value={otp}
                  onChange={(event) => setOtp(event.target.value)}
                  required
                />
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Verify and sign in
                </Button>
              </div>
            )}

            {(step === "setup" || step === "passkey") && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={loading || !otpAvailable}
                onClick={() => void sendOtp()}
              >
                Try another way
              </Button>
            )}
            {(step === "setup" || step === "passkey") && !otpAvailable && (
              <p className="text-xs text-muted-foreground">
                Email codes need the agency email in Settings. Use a passkey for this sign-in.
              </p>
            )}
            {step !== "password" && (
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setStep("password");
                  setOtp("");
                }}
              >
                Back
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
