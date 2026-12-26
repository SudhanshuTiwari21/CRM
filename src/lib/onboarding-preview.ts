import { WHATSAPP_APPROVAL_TEMPLATES } from "@/lib/whatsapp-templates";

export const ONBOARDING_STORAGE_KEY = "crm-onboarding-preview-v1";

export type OnboardingStepId =
  | "welcome"
  | "brand"
  | "security"
  | "mailbox"
  | "invoices"
  | "whatsapp"
  | "extras"
  | "ready";

export type TemplateWaitStatus = "not_started" | "submitted" | "waiting" | "approved";

export type OnboardingDraft = {
  step: OnboardingStepId;
  companyName: string;
  displayName: string;
  legalName: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  timezone: string;
  currency: string;
  logoName: string;
  ownerName: string;
  ownerEmail: string;
  passkeyReady: boolean;
  otpReady: boolean;
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpFrom: string;
  smtpPass: string;
  imapEnabled: boolean;
  supportEmail: string;
  mailboxTested: boolean;
  gstin: string;
  pan: string;
  tan: string;
  invoicePrefix: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
  bankBranch: string;
  msmeNumber: string;
  termsAccepted: boolean;
  whatsappEnabled: boolean;
  whatsappPhone: string;
  whatsappPhoneNumberId: string;
  whatsappBusinessAccountId: string;
  whatsappAccessToken: string;
  whatsappApiVersion: string;
  whatsappTemplateName: string;
  whatsappTemplateLanguage: string;
  whatsappTested: boolean;
  templateStatus: Record<string, TemplateWaitStatus>;
  flightByteApiKey: string;
  flightTrackerTested: boolean;
  teamInvites: string;
  webhookApiKey: string;
  holdModeEnabled: boolean;
  extrasSkipped: Record<string, boolean>;
};

export const ONBOARDING_STEPS: Array<{
  id: OnboardingStepId;
  title: string;
  eyebrow: string;
  minutes: string;
  required: boolean;
}> = [
  { id: "welcome", title: "Welcome", eyebrow: "Start", minutes: "1 min", required: true },
  { id: "brand", title: "Your brand", eyebrow: "Required", minutes: "3 min", required: true },
  { id: "security", title: "Owner security", eyebrow: "Required", minutes: "2 min", required: true },
  { id: "mailbox", title: "Email and support", eyebrow: "Required", minutes: "4 min", required: true },
  { id: "invoices", title: "Invoices and tax", eyebrow: "Required", minutes: "3 min", required: true },
  { id: "whatsapp", title: "WhatsApp", eyebrow: "Optional", minutes: "6 min", required: false },
  { id: "extras", title: "Nice to have", eyebrow: "Optional", minutes: "4 min", required: false },
  { id: "ready", title: "Ready", eyebrow: "Finish", minutes: "1 min", required: true },
];

export const BOOKING_CONFIRMATION_TEMPLATE = {
  name: "booking_confirmation",
  category: "UTILITY",
  language: "en",
  header: "DOCUMENT (PDF voucher or ticket)",
  purpose: "Sent when a flight booking is confirmed or an itinerary voucher is issued. Keep the variable order exactly as shown.",
  body: [
    "Dear {{1}},",
    "",
    "Your flight booking with {{agency}} is confirmed.",
    "",
    "Booking ID: {{2}}",
    "PNR: {{3}}",
    "Airline: {{4}}",
    "Route: {{5}}",
    "Travel Date: {{6}}",
    "Passengers: {{7}}",
    "Amount: {{8}}",
    "",
    "Your e-ticket and invoice have been sent to your email.",
    "",
    "Team {{agency}}",
  ].join("\n"),
  variables: [
    { token: "{{1}}", meaning: "Customer first name" },
    { token: "{{2}}", meaning: "CRM booking ID" },
    { token: "{{3}}", meaning: "PNR, or Pending while the ticket is being issued" },
    { token: "{{4}}", meaning: "Airline name" },
    { token: "{{5}}", meaning: "Route, for example CCU-DEL" },
    { token: "{{6}}", meaning: "Travel date" },
    { token: "{{7}}", meaning: "Passenger count" },
    { token: "{{8}}", meaning: "Amount, for example Rs. 12,500" },
  ],
  example: ["Rahul", "FB-2026-000100", "ABC123", "IndiGo", "CCU-DEL", "25-Dec-2026", "2", "Rs. 12,500"],
};

export const WHATSAPP_ONBOARDING_TEMPLATES = [
  BOOKING_CONFIRMATION_TEMPLATE,
  ...WHATSAPP_APPROVAL_TEMPLATES.map((template) => ({
    name: template.name,
    category: template.category,
    language: template.language,
    header: "None",
    purpose: template.purpose,
    body: template.body,
    variables: template.example.map((value, index) => ({
      token: `{{${index + 1}}}`,
      meaning: `Example value: ${value}`,
    })),
    example: template.example,
  })),
];

export const EMAIL_ONBOARDING_TEMPLATES = [
  {
    key: "held_processing",
    name: "Booking received",
    subject: "Booking Received - {{publicRef}}",
    variables: ["{{customerName}}", "{{companyName}}", "{{publicRef}}", "{{productType}}", "{{amount}}", "{{companyPhone}}"],
  },
  {
    key: "itinerary_voucher",
    name: "Flight itinerary voucher",
    subject: "Your Flight Booking - {{publicRef}}",
    variables: ["{{customerName}}", "{{companyName}}", "{{publicRef}}", "{{amount}}", "{{companyPhone}}"],
  },
  {
    key: "booking_confirmed",
    name: "Booking confirmed",
    subject: "Booking Confirmed - {{publicRef}} | PNR: {{pnr}}",
    variables: ["{{customerName}}", "{{publicRef}}", "{{pnr}}", "{{productType}}", "{{companyName}}", "{{companyPhone}}"],
  },
  {
    key: "checkin_assistance_reminder",
    name: "Check-in assistance reminder",
    subject: "Check-in Assistance - {{publicRef}} departs in ~{{hoursLeft}}h",
    variables: [
      "{{publicRef}}",
      "{{customerName}}",
      "{{customerPhone}}",
      "{{pnr}}",
      "{{airline}}",
      "{{sector}}",
      "{{departureAt}}",
      "{{hoursLeft}}",
      "{{companyName}}",
    ],
  },
];

export const PLATFORM_HANDLED_SECRETS = [
  { name: "AUTH_SECRET", purpose: "Signs login sessions and encrypts saved secrets" },
  { name: "DATABASE_URL", purpose: "Connects the CRM to its database" },
  { name: "CRON_SECRET", purpose: "Protects support-inbox and reminder jobs" },
  { name: "APP_URL", purpose: "Public address used in emails and webhooks" },
];

export function emptyOnboardingDraft(): OnboardingDraft {
  return {
    step: "welcome",
    companyName: "",
    displayName: "",
    legalName: "",
    phone: "",
    email: "",
    website: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    country: "India",
    timezone: "Asia/Kolkata",
    currency: "INR",
    logoName: "",
    ownerName: "",
    ownerEmail: "",
    passkeyReady: false,
    otpReady: false,
    smtpHost: "smtp.gmail.com",
    smtpPort: "587",
    smtpUser: "",
    smtpFrom: "",
    smtpPass: "",
    imapEnabled: false,
    supportEmail: "",
    mailboxTested: false,
    gstin: "",
    pan: "",
    tan: "",
    invoicePrefix: "INV",
    bankName: "",
    bankAccount: "",
    bankIfsc: "",
    bankBranch: "",
    msmeNumber: "",
    termsAccepted: false,
    whatsappEnabled: false,
    whatsappPhone: "",
    whatsappPhoneNumberId: "",
    whatsappBusinessAccountId: "",
    whatsappAccessToken: "",
    whatsappApiVersion: "v21.0",
    whatsappTemplateName: "booking_confirmation",
    whatsappTemplateLanguage: "en",
    whatsappTested: false,
    templateStatus: Object.fromEntries(
      WHATSAPP_ONBOARDING_TEMPLATES.map((template) => [template.name, "not_started"])
    ),
    flightByteApiKey: "",
    flightTrackerTested: false,
    teamInvites: "",
    webhookApiKey: "",
    holdModeEnabled: false,
    extrasSkipped: {},
  };
}

export function requiredBrandReady(draft: OnboardingDraft) {
  return Boolean(draft.companyName.trim() && draft.displayName.trim() && draft.phone.trim() && draft.email.trim());
}

export function requiredSecurityReady(draft: OnboardingDraft) {
  return Boolean(draft.ownerName.trim() && draft.ownerEmail.trim() && (draft.passkeyReady || draft.otpReady));
}

export function requiredMailboxReady(draft: OnboardingDraft) {
  return Boolean(
    draft.smtpUser.trim() &&
      draft.smtpFrom.trim() &&
      draft.smtpPass.trim().length >= 8 &&
      draft.imapEnabled &&
      draft.supportEmail.trim() &&
      draft.mailboxTested
  );
}

export function requiredInvoicesReady(draft: OnboardingDraft) {
  return Boolean(
    draft.invoicePrefix.trim() &&
      draft.bankName.trim() &&
      draft.bankAccount.trim() &&
      draft.bankIfsc.trim() &&
      draft.termsAccepted
  );
}

export function requiredOnboardingReady(draft: OnboardingDraft) {
  return (
    requiredBrandReady(draft) &&
    requiredSecurityReady(draft) &&
    requiredMailboxReady(draft) &&
    requiredInvoicesReady(draft)
  );
}

export function waitingWhatsAppTemplates(draft: OnboardingDraft) {
  return WHATSAPP_ONBOARDING_TEMPLATES.filter((template) => {
    const status = draft.templateStatus[template.name];
    return status === "submitted" || status === "waiting";
  });
}
