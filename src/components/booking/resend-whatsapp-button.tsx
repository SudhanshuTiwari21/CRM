"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePermissions } from "@/components/auth/permissions-provider";
import { Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { WHATSAPP_SETUP_MESSAGE } from "@/lib/whatsapp-setup";
import { Button } from "@/components/ui/button";

export function ResendWhatsAppButton({
  bookingId,
  label = "Resend message",
}: {
  bookingId: string;
  label?: string;
}) {
  const { can } = usePermissions();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  if (!can("bookings", "edit")) return null;

  async function resend() {
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/bookings/${bookingId}/resend-whatsapp`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to resend WhatsApp message");
      toast.success("WhatsApp message resent with the voucher");
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to resend WhatsApp message";
      if (message.toLowerCase().includes("not configured")) {
        toast.warning(WHATSAPP_SETUP_MESSAGE);
      } else {
        toast.error(message);
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button variant="outline" size="sm" disabled={loading} onClick={resend}>
      {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MessageCircle className="mr-2 h-4 w-4" />}
      {label}
    </Button>
  );
}
