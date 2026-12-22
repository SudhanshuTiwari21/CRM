"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type BidLite = {
  id: string;
  companyName: string;
  contactEmail: string;
  amount: number;
  currency: string;
  status: string;
};

export function MarketplaceListingActions(props: {
  listingId: string;
  status: string;
  isPublic: boolean;
  bids: BidLite[];
  awardOnlyBidId?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch(`/api/crm/marketplace/${props.listingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      toast.success("Updated");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  if (props.awardOnlyBidId) {
    if (props.status === "AWARDED") return null;
    return (
      <Button
        size="sm"
        variant="secondary"
        disabled={busy}
        onClick={() => {
          if (!confirm("Award this bid and close others?")) return;
          void patch({ awardBidId: props.awardOnlyBidId });
        }}
      >
        Award this bid
      </Button>
    );
  }

  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {props.status === "OPEN" ? (
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => patch({ status: "CLOSED" })}
        >
          Close bidding
        </Button>
      ) : (
        <Button
          size="sm"
          variant="outline"
          disabled={busy || props.status === "AWARDED"}
          onClick={() => patch({ status: "OPEN" })}
        >
          Re-open
        </Button>
      )}
    </div>
  );
}
