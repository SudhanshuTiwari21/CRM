"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { SmtpSettings } from "@/components/settings/smtp-settings";
import { WhatsAppSettings } from "@/components/settings/whatsapp-settings";
import { FlightTrackerSettings } from "@/components/settings/flight-tracker-settings";
import { RoleAccessSettings } from "@/components/settings/role-access-settings";
import { TwoFactorSettings } from "@/components/settings/two-factor-settings";
import { StepUpChallenge } from "@/components/auth/step-up-challenge";
import { usePermissions } from "@/components/auth/permissions-provider";
import { useBranding } from "@/components/branding/branding-provider";
import { BRANDING_UPDATED_EVENT } from "@/lib/branding";

interface SettingsData {
  agency: {
    companyName: string;
    logoUrl?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
    gstin?: string | null;
    pan?: string | null;
    tan?: string | null;
    phone?: string | null;
    email?: string | null;
    supportEmail?: string | null;
    invoicePrefix: string;
    bankName?: string | null;
    bankAccount?: string | null;
    bankIfsc?: string | null;
    bankBranch?: string | null;
    msmeRegistered?: boolean;
    msmeNumber?: string | null;
    webhookApiKey?: string | null;
    holdModeEnabled: boolean;
    smtpHost?: string | null;
    smtpPort?: number | null;
    smtpUser?: string | null;
    smtpFrom?: string | null;
    smtpPassSet?: boolean;
    whatsappEnabled?: boolean;
    whatsappPhoneNumberId?: string | null;
    whatsappApiVersion?: string | null;
  };
  templates: { key: string; subject: string; body: string }[];
  users: { id: string; name: string; email: string; role: string; active: boolean }[];
}

export function SettingsForm() {
  const { data: session } = useSession();
  const { can } = usePermissions();
  const { brand, refreshBranding } = useBranding();
  const [logoBusy, setLogoBusy] = useState(false);
  const [data, setData] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [agency, setAgency] = useState<SettingsData["agency"] | null>(null);
  const [savedAgency, setSavedAgency] = useState<SettingsData["agency"] | null>(null);
  const [pendingEmailSave, setPendingEmailSave] = useState<null | { kind: "agency" } | { kind: "smtp"; smtp: { smtpHost: string; smtpPort: number; smtpUser: string; smtpFrom: string; smtpPass: string } }>(null);
  const [templates, setTemplates] = useState<SettingsData["templates"]>([]);
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "AGENT" });
  const [msmes, setMsmes] = useState<{ id: string; label: string; number: string }[]>([]);
  const [newMsme, setNewMsme] = useState({ label: "", number: "" });

  useEffect(() => {
    fetch("/api/crm/settings")
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        setAgency(d.agency);
        setSavedAgency(d.agency);
        setTemplates(d.templates);
      });
    fetch("/api/crm/msme")
      .then((r) => r.json())
      .then((d) => setMsmes(d.msmes || []))
      .catch(() => setMsmes([]));
  }, []);

  async function uploadLogo(file: File) {
    setLogoBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/crm/settings/logo", { method: "POST", body });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Failed to upload logo");
      setAgency((current) => (current ? { ...current, logoUrl: result.logoUrl } : current));
      refreshBranding();
      window.dispatchEvent(new Event(BRANDING_UPDATED_EVENT));
      toast.success("Logo updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to upload logo");
    } finally {
      setLogoBusy(false);
    }
  }

  async function resetLogo() {
    setLogoBusy(true);
    try {
      const res = await fetch("/api/crm/settings/logo", { method: "DELETE" });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Failed to reset logo");
      setAgency((current) => (current ? { ...current, logoUrl: result.logoUrl } : current));
      refreshBranding();
      window.dispatchEvent(new Event(BRANDING_UPDATED_EVENT));
      toast.success("Logo reset");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to reset logo");
    } finally {
      setLogoBusy(false);
    }
  }

  function emailChanged(next: { email?: string | null; smtpUser?: string | null; smtpFrom?: string | null; supportEmail?: string | null }) {
    if (!savedAgency) return false;
    return (["email", "smtpUser", "smtpFrom", "supportEmail"] as const).some(
      (field) => String(next[field] ?? "").trim() !== String(savedAgency[field] ?? "").trim()
    );
  }

  async function saveAgency(ticket?: string) {
    if (!agency) return;
    if (!ticket && emailChanged(agency)) {
      setPendingEmailSave({ kind: "agency" });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/crm/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agency, twoFactorTicket: ticket }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || "Failed to save");
      setSavedAgency(agency);
      setPendingEmailSave(null);
      toast.success("Agency settings saved");
      refreshBranding();
      window.dispatchEvent(new Event(BRANDING_UPDATED_EVENT));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save settings");
    } finally {
      setLoading(false);
    }
  }

  async function saveTemplates() {
    setLoading(true);
    try {
      const res = await fetch("/api/crm/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templates }),
      });
      if (!res.ok) throw new Error("Failed to save");
      toast.success("Email templates saved");
    } catch {
      toast.error("Failed to save templates");
    } finally {
      setLoading(false);
    }
  }

  async function addMsme() {
    if (!newMsme.label.trim() || !newMsme.number.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/crm/msme", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newMsme),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setMsmes((prev) => [...prev, data.msme]);
      setNewMsme({ label: "", number: "" });
      toast.success("MSME added");
    } catch {
      toast.error("Failed to add MSME");
    } finally {
      setLoading(false);
    }
  }

  async function createUser() {
    setLoading(true);
    try {
      const res = await fetch("/api/crm/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newUser),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      toast.success("User created");
      setNewUser({ name: "", email: "", password: "", role: "AGENT" });
      const settings = await fetch("/api/crm/settings").then((r) => r.json());
      setData(settings);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  const canViewSettings = can("settings", "view");
  const canViewUsers = can("users", "view");
  if (!data || !agency) return <div className="py-8 text-center text-muted-foreground">Loading...</div>;

  return (
    <Tabs defaultValue={canViewSettings ? "agency" : canViewUsers ? "users" : "security"}>
      <TabsList>
        {canViewSettings && <TabsTrigger value="agency">Agency</TabsTrigger>}
        {canViewSettings && <TabsTrigger value="smtp">Gmail SMTP</TabsTrigger>}
        {canViewSettings && <TabsTrigger value="whatsapp">WhatsApp</TabsTrigger>}
        {canViewSettings && <TabsTrigger value="flight-tracker">Flight tracker</TabsTrigger>}
        {canViewSettings && <TabsTrigger value="email">Email Templates</TabsTrigger>}
        {canViewSettings && <TabsTrigger value="webhooks">Webhooks</TabsTrigger>}
        {canViewUsers && <TabsTrigger value="users">Users & Roles</TabsTrigger>}
        <TabsTrigger value="security">Security</TabsTrigger>
      </TabsList>

      <TabsContent value="agency">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Agency Profile</CardTitle>
            <CardDescription>Used on all PDF documents and emails</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-3 sm:col-span-2">
              <div>
                <Label>Agency logo</Label>
                <p className="text-xs text-muted-foreground">
                  Used in the sidebar, login screen, invoices, and emails.
                </p>
              </div>
              <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3 lg:flex-row lg:items-center">
                <div className="flex h-16 w-full max-w-[240px] items-center justify-center rounded-md bg-slate-950 px-3">
                  <img
                    src={brand.logoSrc}
                    alt={agency.companyName || brand.label}
                    className="max-h-12 w-auto max-w-full object-contain"
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    disabled={!can("settings", "edit") || logoBusy}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void uploadLogo(file);
                    }}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!can("settings", "edit") || logoBusy}
                      onClick={() => void resetLogo()}
                    >
                      {logoBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Reset to default
                    </Button>
                  </div>
                </div>
              </div>
            </div>
            {(["companyName", "address", "city", "state", "pincode", "gstin", "pan", "tan", "phone", "email", "supportEmail", "invoicePrefix"] as const).map((field) => (
              <div key={field} className="space-y-2">
                <Label className="capitalize">{field === "supportEmail" ? "Support email" : field.replace(/([A-Z])/g, " $1")}</Label>
                <Input
                  value={agency[field] || ""}
                  onChange={(e) => setAgency({ ...agency, [field]: e.target.value })}
                />
                {field === "supportEmail" && (
                  <p className="text-xs text-muted-foreground">
                    Customer emails to this address create support tickets. Leave blank to use the agency email. Changing this address requires 2FA.
                  </p>
                )}
              </div>
            ))}
            <div className="sm:col-span-2">
              <p className="mb-2 text-sm font-medium">Bank Details (shown on invoices)</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {(["bankName", "bankAccount", "bankBranch", "bankIfsc"] as const).map((field) => (
                  <div key={field} className="space-y-2">
                    <Label className="capitalize">{field.replace(/([A-Z])/g, " $1")}</Label>
                    <Input
                      value={agency[field] || ""}
                      onChange={(e) => setAgency({ ...agency, [field]: e.target.value })}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3 sm:col-span-2">
              <div>
                <Label>MSME Registered</Label>
                <p className="text-xs text-muted-foreground">Show Udyam registration on tax invoices (optional)</p>
              </div>
              <Button
                type="button"
                variant={agency.msmeRegistered ? "default" : "outline"}
                size="sm"
                onClick={() => setAgency({ ...agency, msmeRegistered: !agency.msmeRegistered })}
              >
                {agency.msmeRegistered ? "Yes" : "No"}
              </Button>
            </div>
            {agency.msmeRegistered && (
              <div className="space-y-2 sm:col-span-2">
                <Label>MSME / Udyam Number</Label>
                <Input
                  value={agency.msmeNumber || ""}
                  onChange={(e) => setAgency({ ...agency, msmeNumber: e.target.value })}
                  placeholder="UDYAM-XX-00-0000000"
                />
              </div>
            )}
            <div className="space-y-3 sm:col-span-2">
              <Label>MSME Registry (per-booking selection)</Label>
              {msmes.map((m) => (
                <div key={m.id} className="rounded border px-3 py-2 text-sm">
                  {m.label} - <span className="font-mono">{m.number}</span>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Input
                  placeholder="Label"
                  value={newMsme.label}
                  onChange={(e) => setNewMsme({ ...newMsme, label: e.target.value })}
                />
                <Input
                  placeholder="UDYAM number"
                  value={newMsme.number}
                  onChange={(e) => setNewMsme({ ...newMsme, number: e.target.value })}
                />
                <Button type="button" variant="outline" onClick={addMsme} disabled={loading}>
                  Add MSME
                </Button>
              </div>
            </div>
            <div className="sm:col-span-2">
              <Button onClick={() => void saveAgency()} disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Agency Settings
              </Button>
              {pendingEmailSave?.kind === "agency" && (
                <div className="mt-4">
                  <StepUpChallenge
                    onCancel={() => setPendingEmailSave(null)}
                    onVerified={(ticket) => saveAgency(ticket)}
                  />
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="smtp">
        <SmtpSettings
          smtpHost={agency.smtpHost}
          smtpPort={agency.smtpPort}
          smtpUser={agency.smtpUser}
          smtpFrom={agency.smtpFrom}
          smtpPassSet={agency.smtpPassSet}
          onSave={async (smtp) => {
            const nextAgency = { ...agency, ...smtp };
            if (emailChanged(nextAgency) || smtp.smtpPass.trim()) {
              setPendingEmailSave({ kind: "smtp", smtp });
              return false;
            }
            setLoading(true);
            try {
              const res = await fetch("/api/crm/settings", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ agency: nextAgency }),
              });
              const result = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(result.error || "Failed");
              setAgency(nextAgency);
              setSavedAgency(nextAgency);
              return true;
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Failed to save SMTP settings");
              return false;
            } finally {
              setLoading(false);
            }
          }}
        />
        {pendingEmailSave?.kind === "smtp" && (
          <div className="mt-4">
            <StepUpChallenge
              onCancel={() => setPendingEmailSave(null)}
              onVerified={async (ticket) => {
                const smtp = pendingEmailSave.smtp;
                const nextAgency = { ...agency, ...smtp, smtpPassSet: agency.smtpPassSet || Boolean(smtp.smtpPass.trim()) };
                setLoading(true);
                try {
                  const res = await fetch("/api/crm/settings", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ agency: nextAgency, twoFactorTicket: ticket }),
                  });
                  const result = await res.json().catch(() => ({}));
                  if (!res.ok) throw new Error(result.error || "Failed");
                  const saved = { ...nextAgency, smtpPass: "" };
                  setAgency(saved);
                  setSavedAgency(saved);
                  setPendingEmailSave(null);
                  toast.success("SMTP settings saved");
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Failed to save SMTP settings");
                } finally {
                  setLoading(false);
                }
              }}
            />
          </div>
        )}
      </TabsContent>

      <TabsContent value="whatsapp">
        <WhatsAppSettings
          whatsappEnabled={agency.whatsappEnabled}
          whatsappPhoneNumberId={agency.whatsappPhoneNumberId}
          whatsappApiVersion={agency.whatsappApiVersion}
          onSave={async (wa) => {
            setLoading(true);
            try {
              const res = await fetch("/api/crm/settings", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ agency: { ...agency, ...wa } }),
              });
              if (!res.ok) throw new Error("Failed");
              setAgency({ ...agency, ...wa });
              toast.success("WhatsApp settings saved");
            } catch {
              toast.error("Failed to save WhatsApp settings");
            } finally {
              setLoading(false);
            }
          }}
        />
      </TabsContent>

      <TabsContent value="flight-tracker">
        <FlightTrackerSettings />
      </TabsContent>

      <TabsContent value="email">
        <div className="space-y-4">
          {templates.map((t, i) => (
            <Card key={t.key}>
              <CardHeader>
                <CardTitle className="text-base capitalize">{t.key.replace(/_/g, " ")}</CardTitle>
                <CardDescription>Variables: {"{{customerName}} {{publicRef}} {{pnr}} {{amount}} {{companyName}}"}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input
                  value={t.subject}
                  onChange={(e) => {
                    const updated = [...templates];
                    updated[i] = { ...t, subject: e.target.value };
                    setTemplates(updated);
                  }}
                  placeholder="Subject"
                />
                <Textarea
                  rows={8}
                  value={t.body}
                  onChange={(e) => {
                    const updated = [...templates];
                    updated[i] = { ...t, body: e.target.value };
                    setTemplates(updated);
                  }}
                />
              </CardContent>
            </Card>
          ))}
          <Button onClick={saveTemplates} disabled={loading}>Save Templates</Button>
        </div>
      </TabsContent>

      <TabsContent value="webhooks">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Webhook API (Future Booking Website)</CardTitle>
            <CardDescription>Endpoints for the public booking website to push bookings into CRM</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-muted p-4 font-mono text-sm space-y-2">
              <p>POST /api/webhooks/bookings/live</p>
              <p>POST /api/webhooks/bookings/held</p>
              <p>GET /api/webhooks/bookings/{"{publicRef}"}</p>
            </div>
            <p className="text-sm text-muted-foreground">
              Header: <code className="rounded bg-muted px-1">X-API-Key: {agency.webhookApiKey || "not-set"}</code>
            </p>
            <div className="space-y-2">
              <Label>Webhook API Key</Label>
              <Input
                value={agency.webhookApiKey || ""}
                onChange={(e) => setAgency({ ...agency, webhookApiKey: e.target.value })}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <Label>Hold Mode</Label>
                <p className="text-xs text-muted-foreground">When enabled, website sends held bookings instead of live API</p>
              </div>
              <Button
                type="button"
                variant={agency.holdModeEnabled ? "default" : "outline"}
                size="sm"
                onClick={() => setAgency({ ...agency, holdModeEnabled: !agency.holdModeEnabled })}
              >
                {agency.holdModeEnabled ? "Enabled" : "Disabled"}
              </Button>
            </div>
            <Button onClick={() => void saveAgency()} disabled={loading}>Save Webhook Settings</Button>
          </CardContent>
        </Card>
      </TabsContent>

      {canViewUsers && (
        <TabsContent value="users">
          <RoleAccessSettings />
        </TabsContent>
      )}

      <TabsContent value="security">
        <TwoFactorSettings />
      </TabsContent>
    </Tabs>
  );
}
