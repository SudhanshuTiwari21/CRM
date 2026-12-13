"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function ResendWhatsAppButton({
  bookingId,
  label = "Resend message",
}: {
  bookingId: string;
  label?: string;
}) {
  const { data: session } = useSession();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  if (session?.user?.role !== "ADMIN") return null;

  async function resend() {
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/bookings/${bookingId}/resend-whatsapp`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to resend WhatsApp message");
      toast.success("WhatsApp message resent with the voucher");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to resend WhatsApp message");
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
