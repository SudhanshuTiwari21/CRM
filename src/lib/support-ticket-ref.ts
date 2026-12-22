export const SUPPORT_TICKET_REF = /\bST-\d{4}-\d{6}\b/i;

export function formatSupportTicketRef(year: number, serial: number) {
  return `ST-${year}-${String(serial).padStart(6, "0")}`;
}

export function extractSupportTicketRef(value?: string | null) {
  const match = value?.match(SUPPORT_TICKET_REF);
  return match ? match[0].toUpperCase() : null;
}

export function extractEmailAddress(value?: string | null) {
  if (!value) return "";
  const angled = value.match(/<([^>]+)>/);
  const raw = (angled?.[1] || value).trim().toLowerCase();
  return raw.replace(/^mailto:/, "");
}

export function extractDisplayName(value?: string | null, fallbackEmail?: string) {
  if (!value) return fallbackEmail || "Customer";
  const withoutEmail = value.replace(/<[^>]+>/, "").replace(/"/g, "").trim();
  return withoutEmail || fallbackEmail || "Customer";
}
