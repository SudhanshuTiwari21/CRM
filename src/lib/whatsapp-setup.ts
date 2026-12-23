export const WHATSAPP_SETUP_MESSAGE =
  "WhatsApp is not configured for this brand. Add the WhatsApp phone number in Settings before messages can be sent.";

export function whatsappNeedsSetup(result?: {
  skipped?: boolean;
  error?: string;
  reason?: string;
} | null) {
  if (!result?.skipped) return false;
  const text = `${result.error || ""} ${result.reason || ""}`.toLowerCase();
  return text.includes("not configured") || text.includes("phone number id");
}
