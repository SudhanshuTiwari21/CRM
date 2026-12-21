import { getAgencySettings } from "@/lib/brand-context";
import type { BrandId } from "@/lib/branding";
import { decryptSecret } from "@/lib/secret-box";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  configured: boolean;
  passwordSaved: boolean;
}

function normalizeAppPassword(pass: string) {
  return pass.replace(/\s/g, "");
}

function brandPassword(encrypted: string | null | undefined) {
  if (!encrypted) return "";
  try {
    return normalizeAppPassword(decryptSecret(encrypted));
  } catch {
    return "";
  }
}

export async function getSmtpConfig(brandId?: BrandId): Promise<SmtpConfig> {
  const agency = await getAgencySettings(brandId);

  const host = agency?.smtpHost || process.env.SMTP_HOST || "smtp.gmail.com";
  const port = agency?.smtpPort || parseInt(process.env.SMTP_PORT || "587", 10);
  const user = agency?.smtpUser || process.env.SMTP_USER || "";
  const savedPass = brandPassword(agency?.smtpPass);
  const envUser = process.env.SMTP_USER || "";
  const envPass = normalizeAppPassword(process.env.SMTP_PASS || "");
  // Keep the current mailbox working until this brand saves its own app password.
  const pass = savedPass || (!agency?.smtpUser || agency.smtpUser === envUser ? envPass : "");
  const secure = port === 465;

  // Gmail requires the From address to match the authenticated account (or a verified alias).
  const envFrom = process.env.SMTP_FROM || "";
  const agencyFrom = agency?.smtpFrom || "";
  const from =
    agencyFrom ||
    envFrom ||
    (user ? `${agency?.companyName || "Book to Roam"} <${user}>` : "");

  return {
    host,
    port,
    secure,
    user,
    pass,
    from,
    configured: Boolean(user && pass),
    passwordSaved: Boolean(savedPass),
  };
}

export function getSmtpStatus(config: SmtpConfig) {
  return {
    configured: config.configured,
    host: config.host,
    port: config.port,
    user: config.user,
    from: config.from,
    secure: config.secure,
    passwordSaved: config.passwordSaved,
  };
}
