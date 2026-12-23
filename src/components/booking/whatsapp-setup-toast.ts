import { toast } from "sonner";
import { WHATSAPP_SETUP_MESSAGE, whatsappNeedsSetup } from "@/lib/whatsapp-setup";

export function toastWhatsAppSetupIfNeeded(
  result?: { skipped?: boolean; error?: string; reason?: string } | null,
  setupRequired?: boolean
) {
  if (setupRequired || whatsappNeedsSetup(result)) {
    toast.warning(WHATSAPP_SETUP_MESSAGE);
  }
}
