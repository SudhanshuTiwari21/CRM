"use client";

import { useState } from "react";
import { getSession, signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { startAuthentication, startRegistration, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { VoyndraMark } from "@/components/marketing/voyndra-logo";
import { dashboardPathForSlug, type BrandSlug } from "@/lib/crm-path";

function slugFromBrand(brand: string | undefined): BrandSlug {
  return brand === "TECHRECOIL" ? "tr" : "btr";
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
    router.push(safeCallbackPath(searchParams.get("callbackUrl"), slug));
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
          : "Use your work email. You will land on the desk that belongs to this account.";

  return (
    <section className="mx-auto flex max-w-md flex-col px-4 py-12 sm:px-6">
      <div className="v-card p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <VoyndraMark />
          <div>
            <h1 className="text-2xl font-semibold">Sign in</h1>
            <p className="mt-1 text-sm text-[#0C2230]/65">{description}</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          {step === "password" && (
            <>
              <label className="block text-sm font-medium" htmlFor="email">
                Email
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="you@agency.com"
                  required
                  className="mt-2 h-11 w-full rounded-xl border border-[#0C2230]/15 bg-white px-3 text-sm outline-none focus:border-[#1EC8B8]"
                />
              </label>
              <label className="block text-sm font-medium" htmlFor="password">
                Password
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  required
                  className="mt-2 h-11 w-full rounded-xl border border-[#0C2230]/15 bg-white px-3 text-sm outline-none focus:border-[#1EC8B8]"
                />
              </label>
              <button type="submit" className="v-btn h-11 w-full text-sm" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Sign in
              </button>
            </>
          )}

          {step === "setup" && (
            <div className="space-y-3">
              <p className="text-sm text-[#0C2230]/70">
                A passkey uses this device, fingerprint, or screen lock. You can add more passkeys later in Settings.
              </p>
              <button type="button" className="v-btn h-11 w-full text-sm" onClick={() => void setupPasskey()} disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Set up passkey
              </button>
            </div>
          )}

          {step === "passkey" && (
            <button type="button" className="v-btn h-11 w-full text-sm" onClick={() => void completePasskey()} disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Use passkey
            </button>
          )}

          {step === "otp" && (
            <label className="block text-sm font-medium" htmlFor="otp">
              Email code
              <input
                id="otp"
                name="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6-digit code"
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                required
                className="mt-2 h-11 w-full rounded-xl border border-[#0C2230]/15 bg-white px-3 text-sm outline-none focus:border-[#1EC8B8]"
              />
              <button type="submit" className="v-btn mt-4 h-11 w-full text-sm" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Verify and sign in
              </button>
            </label>
          )}

          {(step === "setup" || step === "passkey") && (
            <button
              type="button"
              className="h-11 w-full rounded-full border border-[#0C2230]/15 text-sm font-medium"
              disabled={loading || !otpAvailable}
              onClick={() => void sendOtp()}
            >
              Try another way
            </button>
          )}
          {(step === "setup" || step === "passkey") && !otpAvailable && (
            <p className="text-xs text-[#0C2230]/60">
              Email codes need the agency email in Settings. Use a passkey for this sign-in.
            </p>
          )}
          {step !== "password" && (
            <button
              type="button"
              className="h-11 w-full text-sm font-medium text-[#0C2230]/70"
              onClick={() => {
                setStep("password");
                setOtp("");
              }}
            >
              Back
            </button>
          )}
        </form>
      </div>
    </section>
  );
}
