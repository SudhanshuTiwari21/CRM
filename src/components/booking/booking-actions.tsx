"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mail, FileText, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { BookingStatus } from "@prisma/client";
import { toastWhatsAppSetupIfNeeded } from "@/components/booking/whatsapp-setup-toast";

interface BookingActionsProps {
  bookingId: string;
  status: BookingStatus;
}

export function BookingActions({ bookingId, status }: BookingActionsProps) {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);

  async function handleAction(action: "resend" | "regenerate" | "whatsapp") {
    setLoading(action);
    try {
      const endpoint =
        action === "resend"
          ? `/api/crm/bookings/${bookingId}/resend-email`
          : action === "whatsapp"
            ? `/api/crm/bookings/${bookingId}/resend-whatsapp`
            : `/api/crm/bookings/${bookingId}/regenerate-docs`;

      const res = await fetch(endpoint, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      if (action === "whatsapp") {
        toast.success("WhatsApp message resent with the voucher");
        router.refresh();
        return;
      }

      if (action === "resend") {
        const email = data.email as { success?: boolean; skipped?: boolean; error?: string } | undefined;
        const wa = data.whatsapp as { success?: boolean; skipped?: boolean; error?: string; reason?: string } | undefined;

        if (email?.skipped) {
          toast.error("Email not sent", { description: "Customer has no email address on file." });
        } else if (email && email.success === false) {
          toast.error("Email failed", { description: email.error || "Could not send email." });
        } else if (wa?.success) {
          toast.success("Email & WhatsApp sent");
        } else if (wa?.skipped && wa.reason) {
          toast.success("Email sent");
          toast.message("WhatsApp skipped", { description: wa.reason });
        } else if (wa?.skipped) {
          toast.success("Email sent");
          toastWhatsAppSetupIfNeeded(wa);
        } else if (wa?.error) {
          toast.success("Email sent");
          toast.error("WhatsApp failed", { description: wa.error });
        } else {
          toast.success("Email resent with ticket & invoice attachments");
        }
      } else {
        toast.success("Documents regenerated");
      }
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Action failed";
      if (message.toLowerCase().includes("not configured")) {
        toastWhatsAppSetupIfNeeded({ skipped: true, error: message });
      } else {
        toast.error(message);
      }
    } finally {
      setLoading(null);
    }
  }

  const canSendDocuments = ["CONFIRMED", "TICKET_SENT", "PROCESSING"].includes(status);
  const canResendWhatsApp = canSendDocuments || status === "FAILED";
  if (!canResendWhatsApp) return null;

  const resendLabel =
    status === "PROCESSING" ? "Resend Email" : "Resend Email & WhatsApp";

  return (
    <div className="flex gap-2">
      {canSendDocuments && (
        <Button
          variant="outline"
          size="sm"
          disabled={!!loading}
          onClick={() => handleAction("resend")}
        >
          {loading === "resend" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
          {resendLabel}
        </Button>
      )}
      <Button
        variant="outline"
        size="sm"
        disabled={!!loading}
        onClick={() => handleAction("whatsapp")}
      >
        {loading === "whatsapp" ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <MessageCircle className="mr-2 h-4 w-4" />
        )}
        Resend WhatsApp
      </Button>
      {["CONFIRMED", "TICKET_SENT"].includes(status) && (
        <Button
          variant="outline"
          size="sm"
          disabled={!!loading}
          onClick={() => handleAction("regenerate")}
        >
          {loading === "regenerate" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
          Regenerate Docs
        </Button>
      )}
    </div>
  );
}
