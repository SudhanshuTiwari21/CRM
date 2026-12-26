"use client";

import { useState } from "react";
import { getSession, signIn, signOut } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { startAuthentication, startRegistration, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { dashboardPathForSlug, parseCrmPath, slugFromSessionBrand, type BrandSlug } from "@/lib/crm-path";

function slugFromBrand(brand: string | undefined): BrandSlug {
  return slugFromSessionBrand(brand);
}

function callbackSlug(raw: string | null): BrandSlug | null {
  if (!raw) return null;
  let path = raw;
  if (!(raw.startsWith("/") && !raw.startsWith("//"))) {
    try {
      path = new URL(raw).pathname;
    } catch {
      return null;
    }
  }
  return parseCrmPath(path).slug;
}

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
  if (path.startsWith(`/${slug}/`) && !path.startsWith(`/${slug}/login`)) return path;
  return fallback;
}

type Step = "password" | "setup" | "passkey" | "otp";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [brand, setBrand] = useState<"BOOK_TO_ROAM" | "TECHRECOIL" | "">("");
  const [otp, setOtp] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [otpDestination, setOtpDestination] = useState<string | null>(null);
  const [otpAvailable, setOtpAvailable] = useState(false);

  async function finishSignIn(ticket: string) {
    const result = await signIn("credentials", {
      email,
      password,
      brand,
      ticket,
      redirect: false,
    });
    if (result?.error) {
      toast.error("Could not finish sign-in. Start again.");
      setStep("password");
      return;
    }
    const session = await getSession();
    const slug = slugFromBrand(session?.user?.brandId);
    const callbackUrl = searchParams.get("callbackUrl");
    const requestedSlug = callbackSlug(callbackUrl);
    if (requestedSlug && requestedSlug !== slug) {
      await signOut({ redirect: false });
      toast.error(
        requestedSlug === "tr"
          ? "This account belongs to Book to Roam. Sign in with the TechRecoil login."
          : "This account belongs to TechRecoil. Sign in with the Book to Roam login."
      );
      setStep("password");
      return;
    }
    router.push(safeCallbackPath(callbackUrl, slug));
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
          body: JSON.stringify({ email: nextEmail, password: nextPassword }),
        });
        const data = await precheck.json();
        if (!precheck.ok) {
          toast.error("Invalid email or password");
          return;
        }
        setBrand(data.brand === "TECHRECOIL" ? "TECHRECOIL" : "BOOK_TO_ROAM");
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
          : "Sign in to your travel CRM";

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="space-y-2 text-center">
          <CardTitle className="text-2xl">Sign in</CardTitle>
          <CardDescription>{description}</CardDescription>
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
                    autoComplete="username"
                    placeholder="you@agency.com"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    required
                  />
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
