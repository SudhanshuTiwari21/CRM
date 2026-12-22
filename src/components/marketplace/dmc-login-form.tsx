"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CountryMultiSelect,
  type CountryChoice,
} from "@/components/dmcs/country-multi-select";

export function DmcLoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "otp">("email");
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [phone, setPhone] = useState("");
  const [countries, setCountries] = useState<CountryChoice[]>([]);

  async function requestOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/marketplace/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send code");
      toast.success("OTP sent to your email");
      setStep("otp");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/marketplace/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          code,
          ...(isNew
            ? {
                name,
                companyName: companyName || undefined,
                phone: phone || undefined,
                countries: countries.map((c) => ({ code: c.code, name: c.name })),
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (String(data.error || "").toLowerCase().includes("country")) {
          setIsNew(true);
        }
        if (String(data.error || "").toLowerCase().includes("name is required")) {
          setIsNew(true);
        }
        throw new Error(data.error || "Verification failed");
      }
      toast.success("Signed in");
      router.push("/marketplace");
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Verification failed";
      if (
        message.toLowerCase().includes("country") ||
        message.toLowerCase().includes("name is required")
      ) {
        setIsNew(true);
      }
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle>DMC sign in</CardTitle>
        <CardDescription>
          Email OTP only — no password. New partners register countries on first login.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {step === "email" ? (
          <form onSubmit={requestOtp} className="space-y-4">
            <div className="space-y-2">
              <Label>Work email</Label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ops@your-dmc.com"
              />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Sending…" : "Email me a code"}
            </Button>
          </form>
        ) : (
          <form onSubmit={verify} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Code sent to <strong>{email}</strong>
            </p>
            <div className="space-y-2">
              <Label>6-digit code</Label>
              <Input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
              />
            </div>

            {isNew ? (
              <>
                <div className="space-y-2">
                  <Label>Your name</Label>
                  <Input required value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Company (optional)</Label>
                  <Input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Phone (optional)</Label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Countries you operate in</Label>
                  <CountryMultiSelect
                    value={countries}
                    onChange={setCountries}
                  />

                </div>
              </>
            ) : (
              <Button
                type="button"
                variant="link"
                className="h-auto p-0"
                onClick={() => setIsNew(true)}
              >
                First time here? Complete registration fields
              </Button>
            )}

            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setStep("email")}>
                Back
              </Button>
              <Button type="submit" disabled={busy} className="flex-1">
                {busy ? "Verifying…" : "Sign in"}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
