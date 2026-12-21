"use client";

import Link from "next/link";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/components/auth/permissions-provider";

export function CloneBookingButton({
  bookingId,
  size = "sm",
}: {
  bookingId: string;
  size?: "sm" | "default";
}) {
  const { can, ready } = usePermissions();
  if (!ready || !can("bookings", "create")) return null;

  return (
    <Button type="button" variant="outline" size={size} asChild>
      <Link href={`/bookings/new?cloneFrom=${bookingId}`}>
        <Copy className="mr-2 h-4 w-4" />
        Clone
      </Link>
    </Button>
  );
}
