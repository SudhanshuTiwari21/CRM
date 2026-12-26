"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Loader2,
  Mail,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  EMAIL_ONBOARDING_TEMPLATES,
  ONBOARDING_STEPS,
  ONBOARDING_STORAGE_KEY,
  PLATFORM_HANDLED_SECRETS,
  WHATSAPP_ONBOARDING_TEMPLATES,
  emptyOnboardingDraft,
  requiredBrandReady,
  requiredInvoicesReady,
  requiredMailboxReady,
  requiredOnboardingReady,
  requiredSecurityReady,
  waitingWhatsAppTemplates,
  type OnboardingDraft,
  type OnboardingStepId,
  type TemplateWaitStatus,
} from "@/lib/onboarding-preview";

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-[13px] text-stone-700">{label}</Label>
      {children}
      {hint ? <p className="text-xs leading-5 text-stone-500">{hint}</p> : null}
    </div>
  );
}

function Instruction({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4">
      <p className="text-sm font-medium text-stone-900">{title}</p>
      <div className="mt-2 space-y-2 text-sm leading-6 text-stone-600">{children}</div>
    </div>
  );
}

function WaitingCard({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
      <div className="flex items-start gap-3">
        <Clock3 className="mt-0.5 h-4 w-4 text-amber-700" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-amber-950">{title}</p>
          <p className="mt-1 text-sm leading-6 text-amber-900/80">{detail}</p>
          {action ? <div className="mt-3">{action}</div> : null}
        </div>
      </div>
    </div>
  );
}

async function copyText(value: string) {
  await navigator.clipboard.writeText(value);
  toast.success("Copied");
}

function statusLabel(status: TemplateWaitStatus) {
  if (status === "approved") return "Approved";
  if (status === "waiting" || status === "submitted") return "Waiting on Meta";
  return "Not submitted";
}

export function OnboardingFlow() {
  const [draft, setDraft] = useState<OnboardingDraft>(emptyOnboardingDraft);
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as OnboardingDraft;
        setDraft({ ...emptyOnboardingDraft(), ...parsed, templateStatus: { ...emptyOnboardingDraft().templateStatus, ...parsed.templateStatus } });
      }
    } catch {
      setDraft(emptyOnboardingDraft());
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(draft));
  }, [draft, hydrated]);

  const stepIndex = ONBOARDING_STEPS.findIndex((step) => step.id === draft.step);
  const current = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0];
  const progress = Math.round(((stepIndex + 1) / ONBOARDING_STEPS.length) * 100);
  const waitingTemplates = waitingWhatsAppTemplates(draft);

  const canContinue = useMemo(() => {
    if (draft.step === "brand") return requiredBrandReady(draft);
    if (draft.step === "security") return requiredSecurityReady(draft);
    if (draft.step === "mailbox") return requiredMailboxReady(draft);
    if (draft.step === "invoices") return requiredInvoicesReady(draft);
    return true;
  }, [draft]);

  function patch(partial: Partial<OnboardingDraft>) {
    setDraft((currentDraft) => ({ ...currentDraft, ...partial }));
  }

  function go(step: OnboardingStepId) {
    patch({ step });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function next() {
    const nextStep = ONBOARDING_STEPS[stepIndex + 1];
    if (nextStep) go(nextStep.id);
  }

  function back() {
    const prevStep = ONBOARDING_STEPS[stepIndex - 1];
    if (prevStep) go(prevStep.id);
  }

  async function simulate(key: string, done: () => void, success: string) {
    setBusy(key);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    done();
    setBusy(null);
    toast.success(success);
  }

  function resetPreview() {
    const fresh = emptyOnboardingDraft();
    setDraft(fresh);
    localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(fresh));
    toast.success("Preview reset");
  }

  if (!hydrated) {
    return <div className="flex min-h-screen items-center justify-center bg-[#f4efe6] text-stone-500">Preparing your setup...</div>;
  }

  return (
    <div className="min-h-screen bg-[#f4efe6] text-stone-900">
      <div className="border-b border-stone-200/80 bg-[#f4efe6]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-teal-800">Agency onboarding preview</p>
            <h1 className="mt-1 text-lg font-semibold tracking-tight">Set up your travel CRM</h1>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="outline" className="border-teal-200 bg-white text-teal-900">
              Preview only
            </Badge>
            <Button variant="ghost" size="sm" onClick={resetPreview}>
              Reset
            </Button>
          </div>
        </div>
        <div className="h-1 bg-stone-200">
          <div className="h-1 bg-teal-800 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <div className="rounded-2xl bg-white px-4 py-3 lg:hidden">
            <p className="text-xs uppercase tracking-[0.16em] text-teal-800">
              Step {stepIndex + 1} of {ONBOARDING_STEPS.length}
            </p>
            <p className="mt-1 text-sm font-medium">{current.title}</p>
            <p className="text-xs text-stone-500">
              {current.eyebrow} · {current.minutes}
            </p>
          </div>
          <p className="mb-4 hidden text-sm leading-6 text-stone-600 lg:block">
            Required setup takes about 12 minutes. Optional tools can wait until you are ready.
          </p>
          <ol className="mt-3 hidden space-y-1 lg:mt-0 lg:block">
            {ONBOARDING_STEPS.map((step, index) => {
              const active = step.id === draft.step;
              const done = index < stepIndex;
              return (
                <li key={step.id}>
                  <button
                    type="button"
                    onClick={() => go(step.id)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition",
                      active ? "bg-white shadow-sm" : "hover:bg-white/70"
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium",
                        done || active ? "bg-teal-800 text-white" : "bg-stone-200 text-stone-600"
                      )}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
                    </span>
                    <span>
                      <span className="block text-sm font-medium">{step.title}</span>
                      <span className="block text-xs text-stone-500">
                        {step.eyebrow} · {step.minutes}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>

        <main className="space-y-6">
          <div className="rounded-[28px] border border-stone-200 bg-[#fbf8f3] p-6 shadow-[0_20px_60px_rgba(68,48,24,0.06)] sm:p-8">
            <p className="text-xs uppercase tracking-[0.18em] text-teal-800">{current.eyebrow}</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">{current.title}</h2>

            {draft.step === "welcome" && (
              <div className="mt-6 space-y-5">
                <p className="max-w-2xl text-base leading-7 text-stone-600">
                  Your workspace is ready. We will only ask for the few things customers will see or receive:
                  your brand, a secure login, your mailbox, and invoice details. WhatsApp and extra tools can come later.
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    ["Required first", "Brand, login, Gmail, support inbox, invoices"],
                    ["Optional later", "WhatsApp, flight tracker, team, website keys"],
                    ["Waiting is normal", "Meta template approval can take hours or a day"],
                  ].map(([title, detail]) => (
                    <div key={title} className="rounded-2xl bg-white p-4">
                      <p className="text-sm font-medium">{title}</p>
                      <p className="mt-2 text-sm leading-6 text-stone-600">{detail}</p>
                    </div>
                  ))}
                </div>
                <Instruction title="What this preview does">
                  <p>This flow is separate from the live CRM so you can review the experience. Values stay in this browser only. Book to Roam and TechRecoil settings are not changed.</p>
                  <p>When this is later joined to the main CRM, the same steps will save into that agency’s Settings.</p>
                </Instruction>
                <Instruction title="Already handled by the platform">
                  <p>You do not need to create these. They belong to the SaaS company, not the agency.</p>
                  <ul className="list-disc space-y-1 pl-5">
                    {PLATFORM_HANDLED_SECRETS.map((item) => (
                      <li key={item.name}>
                        <span className="font-medium text-stone-800">{item.name}</span> — {item.purpose}
                      </li>
                    ))}
                  </ul>
                </Instruction>
              </div>
            )}

            {draft.step === "brand" && (
              <div className="mt-6 space-y-5">
                <p className="text-sm leading-6 text-stone-600">
                  These details appear on login, invoices, tickets, and emails. Customers should recognise your agency immediately.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Agency display name" hint="Shown in the CRM and on customer messages.">
                    <Input value={draft.displayName} onChange={(e) => patch({ displayName: e.target.value, companyName: draft.companyName || e.target.value })} placeholder="Lotus Travels" />
                  </Field>
                  <Field label="Legal company name">
                    <Input value={draft.legalName} onChange={(e) => patch({ legalName: e.target.value, companyName: e.target.value })} placeholder="Lotus Travels Private Limited" />
                  </Field>
                  <Field label="Public phone">
                    <Input value={draft.phone} onChange={(e) => patch({ phone: e.target.value })} placeholder="+91 98765 43210" />
                  </Field>
                  <Field label="Public email">
                    <Input value={draft.email} onChange={(e) => patch({ email: e.target.value })} placeholder="hello@lotustravels.com" />
                  </Field>
                  <Field label="Website">
                    <Input value={draft.website} onChange={(e) => patch({ website: e.target.value })} placeholder="https://lotustravels.com" />
                  </Field>
                  <Field label="Logo" hint="PNG, JPG, WEBP, or SVG. Used on login, PDFs, and emails.">
                    <Input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={(e) => patch({ logoName: e.target.files?.[0]?.name || "" })}
                    />
                    {draft.logoName ? <p className="text-xs text-teal-800">Selected: {draft.logoName}</p> : null}
                  </Field>
                  <Field label="Address">
                    <Input value={draft.address} onChange={(e) => patch({ address: e.target.value })} />
                  </Field>
                  <Field label="City">
                    <Input value={draft.city} onChange={(e) => patch({ city: e.target.value })} />
                  </Field>
                  <Field label="State">
                    <Input value={draft.state} onChange={(e) => patch({ state: e.target.value })} />
                  </Field>
                  <Field label="PIN code">
                    <Input value={draft.pincode} onChange={(e) => patch({ pincode: e.target.value })} />
                  </Field>
                  <Field label="Country">
                    <Input value={draft.country} onChange={(e) => patch({ country: e.target.value })} />
                  </Field>
                  <Field label="Timezone">
                    <Input value={draft.timezone} onChange={(e) => patch({ timezone: e.target.value })} />
                  </Field>
                  <Field label="Currency">
                    <Input value={draft.currency} onChange={(e) => patch({ currency: e.target.value })} />
                  </Field>
                </div>
              </div>
            )}

            {draft.step === "security" && (
              <div className="mt-6 space-y-5">
                <p className="text-sm leading-6 text-stone-600">
                  The owner account should be protected before any customer data is added. A passkey is the primary method. Email OTP is the backup.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Owner name">
                    <Input value={draft.ownerName} onChange={(e) => patch({ ownerName: e.target.value })} placeholder="Asha Mehta" />
                  </Field>
                  <Field label="Owner login email">
                    <Input value={draft.ownerEmail} onChange={(e) => patch({ ownerEmail: e.target.value })} placeholder="asha@lotustravels.com" />
                  </Field>
                </div>
                <Instruction title="How sign-in will work">
                  <p>1. Enter email and password on your agency login page.</p>
                  <p>2. Confirm with a passkey on this device, or request a one-time code.</p>
                  <p>3. Changing login email, Gmail, or support email later will ask for the same confirmation.</p>
                </Instruction>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => patch({ passkeyReady: true })}
                    className={cn("rounded-2xl border p-4 text-left", draft.passkeyReady ? "border-teal-700 bg-teal-50" : "border-stone-200 bg-white")}
                  >
                    <ShieldCheck className="h-5 w-5 text-teal-800" />
                    <p className="mt-3 text-sm font-medium">Add a passkey</p>
                    <p className="mt-1 text-sm text-stone-600">Preview marks this complete. The live CRM will open the device passkey prompt.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => patch({ otpReady: true })}
                    className={cn("rounded-2xl border p-4 text-left", draft.otpReady ? "border-teal-700 bg-teal-50" : "border-stone-200 bg-white")}
                  >
                    <Mail className="h-5 w-5 text-teal-800" />
                    <p className="mt-3 text-sm font-medium">Confirm email OTP backup</p>
                    <p className="mt-1 text-sm text-stone-600">Used when a passkey is unavailable. Codes go to the agency mailbox.</p>
                  </button>
                </div>
              </div>
            )}

            {draft.step === "mailbox" && (
              <div className="mt-6 space-y-5">
                <p className="text-sm leading-6 text-stone-600">
                  Each agency sends mail from its own Gmail. The same mailbox also reads customer replies and opens support tickets.
                </p>
                <Instruction title="Create a Gmail app password">
                  <p>1. Open the agency Gmail account and turn on 2-Step Verification.</p>
                  <p>2. Go to myaccount.google.com/apppasswords and create a password named Travel CRM.</p>
                  <p>3. Paste the 16-character password below. Do not use the normal Gmail password.</p>
                  <p>4. In Gmail settings, enable IMAP so support tickets can be created from incoming mail.</p>
                </Instruction>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="SMTP host" hint="Variable: smtpHost">
                    <Input value={draft.smtpHost} onChange={(e) => patch({ smtpHost: e.target.value })} />
                  </Field>
                  <Field label="SMTP port" hint="Variable: smtpPort">
                    <Input value={draft.smtpPort} onChange={(e) => patch({ smtpPort: e.target.value })} />
                  </Field>
                  <Field label="Gmail address" hint="Variable: smtpUser">
                    <Input value={draft.smtpUser} onChange={(e) => patch({ smtpUser: e.target.value })} placeholder="ops@lotustravels.com" />
                  </Field>
                  <Field label="Gmail app password" hint="Variable: smtpPass. Saved encrypted later. Never shown again.">
                    <Input type="password" value={draft.smtpPass} onChange={(e) => patch({ smtpPass: e.target.value, mailboxTested: false })} placeholder="16-character app password" />
                  </Field>
                  <Field label="From name and email" hint="Variable: smtpFrom. Must match this Gmail or a verified alias.">
                    <Input value={draft.smtpFrom} onChange={(e) => patch({ smtpFrom: e.target.value })} placeholder='Lotus Travels <ops@lotustravels.com>' />
                  </Field>
                  <Field label="Support email" hint="Variable: supportEmail. Customer replies to this address become tickets.">
                    <Input value={draft.supportEmail} onChange={(e) => patch({ supportEmail: e.target.value })} placeholder="support@lotustravels.com" />
                  </Field>
                </div>
                <label className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={draft.imapEnabled}
                    onChange={(e) => patch({ imapEnabled: e.target.checked })}
                  />
                  <span>
                    IMAP is enabled on this Gmail account. The CRM will read <span className="font-medium">imap.gmail.com:993</span> with the same app password.
                  </span>
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={busy === "mail" || !draft.smtpUser || draft.smtpPass.length < 8}
                    onClick={() =>
                      simulate("mail", () => patch({ mailboxTested: true }), "Preview test email marked as sent")
                    }
                  >
                    {busy === "mail" ? <Loader2 className="animate-spin" /> : <Mail />}
                    Send test email
                  </Button>
                  {draft.mailboxTested ? (
                    <span className="inline-flex items-center gap-2 text-sm text-teal-800">
                      <CheckCircle2 className="h-4 w-4" /> Mailbox test complete
                    </span>
                  ) : null}
                </div>
                {!draft.mailboxTested ? (
                  <WaitingCard
                    title="Waiting for a successful test"
                    detail="Tickets, invoices, and login codes stay paused until this mailbox can send. You can leave this page and return later. Progress is kept in this browser."
                  />
                ) : null}
              </div>
            )}

            {draft.step === "invoices" && (
              <div className="mt-6 space-y-5">
                <p className="text-sm leading-6 text-stone-600">
                  These values print on invoices and payment receipts. GSTIN, PAN, and TAN can be added now or as soon as accounts is ready.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="GSTIN" hint="Optional if the agency is outside GST, but recommended in India.">
                    <Input value={draft.gstin} onChange={(e) => patch({ gstin: e.target.value })} />
                  </Field>
                  <Field label="PAN">
                    <Input value={draft.pan} onChange={(e) => patch({ pan: e.target.value })} />
                  </Field>
                  <Field label="TAN">
                    <Input value={draft.tan} onChange={(e) => patch({ tan: e.target.value })} />
                  </Field>
                  <Field label="Invoice prefix" hint="Example: INV creates INV-2026-0001.">
                    <Input value={draft.invoicePrefix} onChange={(e) => patch({ invoicePrefix: e.target.value })} />
                  </Field>
                  <Field label="Bank name">
                    <Input value={draft.bankName} onChange={(e) => patch({ bankName: e.target.value })} />
                  </Field>
                  <Field label="Account number">
                    <Input value={draft.bankAccount} onChange={(e) => patch({ bankAccount: e.target.value })} />
                  </Field>
                  <Field label="IFSC">
                    <Input value={draft.bankIfsc} onChange={(e) => patch({ bankIfsc: e.target.value })} />
                  </Field>
                  <Field label="Branch">
                    <Input value={draft.bankBranch} onChange={(e) => patch({ bankBranch: e.target.value })} />
                  </Field>
                  <Field label="MSME / Udyam number" hint="Optional. Printed when the agency is registered.">
                    <Input value={draft.msmeNumber} onChange={(e) => patch({ msmeNumber: e.target.value })} />
                  </Field>
                </div>
                <label className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={draft.termsAccepted}
                    onChange={(e) => patch({ termsAccepted: e.target.checked })}
                  />
                  <span>I confirm these invoice details are correct and I accept the CRM terms for this agency.</span>
                </label>
              </div>
            )}

            {draft.step === "whatsapp" && (
              <div className="mt-6 space-y-5">
                <p className="text-sm leading-6 text-stone-600">
                  WhatsApp is optional. Customers should receive messages from the agency’s own business number, not a shared number.
                </p>
                <Instruction title="Collect these from Meta">
                  <p>1. Open Meta Business Suite and the WhatsApp Cloud API app for this agency.</p>
                  <p>2. Copy the Phone Number ID, WhatsApp Business Account ID, and a permanent access token.</p>
                  <p>3. Keep the token on the server only. This preview stores it in the browser so you can review the screen.</p>
                  <p>4. Submit the templates below. Approval often takes a few hours, sometimes until the next day.</p>
                </Instruction>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Business WhatsApp number" hint="The number customers will see.">
                    <Input value={draft.whatsappPhone} onChange={(e) => patch({ whatsappPhone: e.target.value })} placeholder="9198XXXXXXXX" />
                  </Field>
                  <Field label="Phone Number ID" hint="Variable: whatsappPhoneNumberId">
                    <Input value={draft.whatsappPhoneNumberId} onChange={(e) => patch({ whatsappPhoneNumberId: e.target.value })} />
                  </Field>
                  <Field label="WhatsApp Business Account ID" hint="Used to read template approval status.">
                    <Input value={draft.whatsappBusinessAccountId} onChange={(e) => patch({ whatsappBusinessAccountId: e.target.value })} />
                  </Field>
                  <Field label="Access token" hint="Variable: WHATSAPP_ACCESS_TOKEN. Permanent token from Meta API Setup.">
                    <Input type="password" value={draft.whatsappAccessToken} onChange={(e) => patch({ whatsappAccessToken: e.target.value, whatsappTested: false })} />
                  </Field>
                  <Field label="API version" hint="Variable: WHATSAPP_API_VERSION">
                    <Input value={draft.whatsappApiVersion} onChange={(e) => patch({ whatsappApiVersion: e.target.value })} />
                  </Field>
                  <Field label="Booking template name" hint="Variable: WHATSAPP_TEMPLATE_NAME">
                    <Input value={draft.whatsappTemplateName} onChange={(e) => patch({ whatsappTemplateName: e.target.value })} />
                  </Field>
                  <Field label="Template language" hint="Variable: WHATSAPP_TEMPLATE_LANGUAGE">
                    <Input value={draft.whatsappTemplateLanguage} onChange={(e) => patch({ whatsappTemplateLanguage: e.target.value })} />
                  </Field>
                </div>
                <label className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={draft.whatsappEnabled}
                    onChange={(e) => patch({ whatsappEnabled: e.target.checked })}
                  />
                  <span>Enable WhatsApp for this agency after the number and token are saved.</span>
                </label>

                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="h-4 w-4 text-teal-800" />
                    <p className="text-sm font-medium">Templates to approve in WhatsApp Manager</p>
                  </div>
                  <p className="text-sm leading-6 text-stone-600">
                    Replace the sample agency name with your brand. Keep every variable number unchanged. After you submit a template, mark it waiting. The CRM can keep working by email while Meta reviews it.
                  </p>
                  {WHATSAPP_ONBOARDING_TEMPLATES.map((template) => {
                    const status = draft.templateStatus[template.name] || "not_started";
                    return (
                      <div key={template.name} className="rounded-2xl border border-stone-200 bg-white p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{template.name}</p>
                          <Badge variant="outline">{template.category}</Badge>
                          <Badge variant="outline">{template.language}</Badge>
                          <Badge variant={status === "approved" ? "success" : status === "not_started" ? "outline" : "warning"}>
                            {statusLabel(status)}
                          </Badge>
                        </div>
                        <p className="mt-2 text-sm text-stone-600">{template.purpose}</p>
                        <p className="mt-2 text-xs text-stone-500">Header: {template.header}</p>
                        <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-stone-50 p-3 text-xs leading-5 text-stone-700">{template.body}</pre>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {template.variables.map((variable) => (
                            <span key={variable.token} className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] text-stone-600">
                              {variable.token} {variable.meaning}
                            </span>
                          ))}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button type="button" size="sm" variant="outline" onClick={() => copyText(template.body)}>
                            <Copy /> Copy body
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              patch({
                                templateStatus: { ...draft.templateStatus, [template.name]: "waiting" },
                              })
                            }
                          >
                            Mark submitted
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              patch({
                                templateStatus: { ...draft.templateStatus, [template.name]: "approved" },
                              })
                            }
                          >
                            Mark approved
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {waitingTemplates.length ? (
                  <WaitingCard
                    title={`${waitingTemplates.length} template${waitingTemplates.length === 1 ? "" : "s"} waiting on Meta`}
                    detail="You can finish onboarding now. Booking emails still go out. WhatsApp messages for a template start only after that template is approved. Check WhatsApp Manager later, or return to this step."
                    action={
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy === "templates"}
                        onClick={() => simulate("templates", () => undefined, "Still waiting. Meta has not approved every template yet.")}
                      >
                        {busy === "templates" ? <Loader2 className="animate-spin" /> : <Clock3 />}
                        Check approval status
                      </Button>
                    }
                  />
                ) : null}

                <Button
                  type="button"
                  variant="outline"
                  disabled={busy === "wa" || !draft.whatsappPhoneNumberId || !draft.whatsappAccessToken}
                  onClick={() => simulate("wa", () => patch({ whatsappTested: true }), "Preview WhatsApp test marked as sent")}
                >
                  {busy === "wa" ? <Loader2 className="animate-spin" /> : <MessageCircle />}
                  Send test WhatsApp
                </Button>
              </div>
            )}

            {draft.step === "extras" && (
              <div className="mt-6 space-y-5">
                <p className="text-sm leading-6 text-stone-600">
                  None of these block go-live. Add them when the right person or key is available.
                </p>

                <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
                  <p className="text-sm font-medium">Flight tracker</p>
                  <p className="text-sm leading-6 text-stone-600">
                    Paste the agency FlightByte API key. Variable: <span className="font-medium">flightByteApiKey</span>. Used for delay, gate, and status updates. The key is stored for this CRM only.
                  </p>
                  <Field label="FlightByte API key">
                    <Input type="password" value={draft.flightByteApiKey} onChange={(e) => patch({ flightByteApiKey: e.target.value, flightTrackerTested: false })} />
                  </Field>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy === "track" || draft.flightByteApiKey.trim().length < 8}
                    onClick={() => simulate("track", () => patch({ flightTrackerTested: true }), "Preview tracker key marked as saved")}
                  >
                    {busy === "track" ? <Loader2 className="animate-spin" /> : null}
                    Save and test tracker
                  </Button>
                </section>

                <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
                  <p className="text-sm font-medium">Team invites</p>
                  <p className="text-sm leading-6 text-stone-600">
                    Invite agents and accounts later. Default roles created with the CRM: Admin, Agent, Accounts. Custom roles can be added in Settings.
                  </p>
                  <Field label="Invite emails" hint="One email per line. Preview only.">
                    <Textarea value={draft.teamInvites} onChange={(e) => patch({ teamInvites: e.target.value })} rows={4} placeholder={"agent@lotustravels.com\naccounts@lotustravels.com"} />
                  </Field>
                </section>

                <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
                  <p className="text-sm font-medium">Customer email templates</p>
                  <p className="text-sm leading-6 text-stone-600">
                    These are created automatically. You can edit the wording later. Keep the variables so booking values still fill in.
                  </p>
                  {EMAIL_ONBOARDING_TEMPLATES.map((template) => (
                    <div key={template.key} className="rounded-xl bg-stone-50 p-3">
                      <p className="text-sm font-medium">{template.name}</p>
                      <p className="mt-1 text-xs text-stone-500">Key: {template.key}</p>
                      <p className="mt-1 text-sm text-stone-700">{template.subject}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {template.variables.map((variable) => (
                          <span key={variable} className="rounded-full bg-white px-2 py-0.5 text-[11px] text-stone-600">
                            {variable}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </section>

                <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
                  <p className="text-sm font-medium">Future booking website</p>
                  <p className="text-sm leading-6 text-stone-600">
                    Only needed when a public website will push bookings into this CRM. Header: <span className="font-medium">X-API-Key</span>.
                  </p>
                  <div className="rounded-xl bg-stone-50 p-3 font-mono text-xs text-stone-700">
                    <p>POST /api/webhooks/bookings/live</p>
                    <p>POST /api/webhooks/bookings/held</p>
                    <p>GET /api/webhooks/bookings/{"{publicRef}"}</p>
                    <p>POST /api/webhooks/support-email</p>
                  </div>
                  <Field label="Webhook API key" hint="Variable: webhookApiKey">
                    <Input value={draft.webhookApiKey} onChange={(e) => patch({ webhookApiKey: e.target.value })} placeholder="Generate a long private key" />
                  </Field>
                  <label className="flex items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={draft.holdModeEnabled}
                      onChange={(e) => patch({ holdModeEnabled: e.target.checked })}
                    />
                    <span>Hold mode: website sends held bookings instead of live inventory.</span>
                  </label>
                </section>
              </div>
            )}

            {draft.step === "ready" && (
              <div className="mt-6 space-y-5">
                {requiredOnboardingReady(draft) ? (
                  <div className="rounded-2xl border border-teal-200 bg-teal-50 p-5">
                    <div className="flex items-center gap-2 text-teal-900">
                      <Sparkles className="h-5 w-5" />
                      <p className="font-medium">Required setup is complete</p>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-teal-900/80">
                      {draft.displayName || "This agency"} can start using the CRM. Optional tools can be finished from Settings whenever you are ready.
                    </p>
                  </div>
                ) : (
                  <WaitingCard
                    title="A few required items are still open"
                    detail="Go back to brand, security, email, or invoices. The CRM stays in setup until those are done."
                  />
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    ["Brand", requiredBrandReady(draft)],
                    ["Owner security", requiredSecurityReady(draft)],
                    ["Email and support", requiredMailboxReady(draft)],
                    ["Invoices and tax", requiredInvoicesReady(draft)],
                    ["WhatsApp", Boolean(draft.whatsappPhoneNumberId && draft.whatsappAccessToken)],
                    ["Flight tracker", Boolean(draft.flightByteApiKey)],
                  ].map(([label, done]) => (
                    <div key={String(label)} className="flex items-center justify-between rounded-2xl bg-white px-4 py-3 text-sm">
                      <span>{label}</span>
                      <span className={done ? "text-teal-800" : "text-stone-400"}>{done ? "Ready" : "Later"}</span>
                    </div>
                  ))}
                </div>
                {waitingTemplates.length ? (
                  <WaitingCard
                    title="WhatsApp is still waiting"
                    detail={`${waitingTemplates.map((template) => template.name).join(", ")} ${waitingTemplates.length === 1 ? "is" : "are"} with Meta. Email continues as usual.`}
                  />
                ) : null}
                <Instruction title="What happens after this preview">
                  <p>This screen is not connected to live Settings yet. When it is integrated, Finish will open the agency dashboard and keep a small checklist for anything skipped.</p>
                </Instruction>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="ghost" onClick={back} disabled={stepIndex === 0}>
              <ArrowLeft /> Back
            </Button>
            <div className="flex flex-wrap gap-2">
              {draft.step === "whatsapp" || draft.step === "extras" ? (
                <Button type="button" variant="outline" onClick={next}>
                  Skip for now
                </Button>
              ) : null}
              {draft.step !== "ready" ? (
                <Button type="button" onClick={next} disabled={!canContinue} className="bg-teal-800 hover:bg-teal-900">
                  Continue <ArrowRight />
                </Button>
              ) : (
                <Button type="button" className="bg-teal-800 hover:bg-teal-900" onClick={() => toast.success("Preview complete. Live CRM integration comes next.")}>
                  Finish preview
                </Button>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
