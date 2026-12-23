import { getActiveBrandId, getAgencySettings } from "@/lib/brand-context";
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
  requiresOwnMailbox: boolean;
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
  const resolvedBrand = brandId ?? (await getActiveBrandId());
  const agency = await getAgencySettings(resolvedBrand);
  // TechRecoil must use its own Gmail. Book to Roam can keep the server mailbox until it saves one.
  const requiresOwnMailbox = resolvedBrand === "techrecoil";

  const host = agency?.smtpHost || (requiresOwnMailbox ? "smtp.gmail.com" : process.env.SMTP_HOST || "smtp.gmail.com");
  const port = agency?.smtpPort || parseInt(process.env.SMTP_PORT || "587", 10);
  const user = requiresOwnMailbox ? agency?.smtpUser || "" : agency?.smtpUser || process.env.SMTP_USER || "";
  const savedPass = brandPassword(agency?.smtpPass);
  const envUser = process.env.SMTP_USER || "";
  const envPass = normalizeAppPassword(process.env.SMTP_PASS || "");
  const pass = requiresOwnMailbox
    ? savedPass
    : savedPass || (!agency?.smtpUser || agency.smtpUser === envUser ? envPass : "");
  const secure = port === 465;

  // Gmail requires the From address to match the authenticated account (or a verified alias).
  const envFrom = requiresOwnMailbox ? "" : process.env.SMTP_FROM || "";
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
    requiresOwnMailbox,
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
    requiresOwnMailbox: config.requiresOwnMailbox,
  };
}
