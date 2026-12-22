import { notFound } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCrmMarketplaceListing } from "@/lib/services/marketplace.service";
import { MarketplaceListingActions } from "@/components/marketplace/crm-listing-actions";
import { requirePermission } from "@/lib/auth";
import { ArrowLeft } from "lucide-react";

type Props = { params: Promise<{ id: string }> };

export default async function CrmMarketplaceDetailPage({ params }: Props) {
  await requirePermission("dmcs", "view");
  const { id } = await params;
  const listing = await getCrmMarketplaceListing(id);
  if (!listing) notFound();

  return (
    <div>
      <Header
        title={listing.title}
        description={`${listing.publicRef} · ${listing.tripPlan.lead.queryRef}`}
        actions={
          <Button asChild variant="outline">
            <Link href="/marketplace-admin">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Link>
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Badge>{listing.status}</Badge>
        <Badge variant="outline">Private invites</Badge>
        {listing.countries.map((c) => (
          <Badge key={c} variant="secondary">
            {c}
          </Badge>
        ))}
      </div>

      <MarketplaceListingActions
        listingId={listing.id}
        status={listing.status}
        isPublic={listing.isPublic}
        bids={listing.bids.map((b) => ({
          id: b.id,
          companyName: b.companyName,
          contactEmail: b.contactEmail,
          amount: Number(b.amount),
          currency: b.currency,
          status: b.status,
        }))}
      />

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Invited DMCs ({listing.invites.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!listing.invites.length ? (
              <p className="text-muted-foreground">No invites yet.</p>
            ) : (
              listing.invites.map((inv) => (
                <div key={inv.id} className="rounded border p-2">
                  <p className="font-medium">{inv.dmcProfile?.name || inv.email}</p>
                  <p className="text-muted-foreground">{inv.email}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bids ({listing.bids.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {!listing.bids.length ? (
              <p className="text-muted-foreground">No bids yet.</p>
            ) : (
              listing.bids.map((bid) => (
                <div key={bid.id} className="rounded border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{bid.companyName}</p>
                    <Badge variant="outline">{bid.status}</Badge>
                  </div>
                  <p>
                    {Number(bid.amount).toLocaleString("en-IN")} {bid.currency}
                  </p>
                  <p className="text-muted-foreground">
                    {bid.contactName || "—"} · {bid.contactEmail}
                    {bid.contactPhone ? ` · ${bid.contactPhone}` : ""}
                  </p>
                  {bid.message ? <p className="mt-1 whitespace-pre-wrap">{bid.message}</p> : null}
                  {bid.inclusions ? (
                    <p className="mt-1 text-muted-foreground whitespace-pre-wrap">{bid.inclusions}</p>
                  ) : null}
                  <div className="mt-2">
                    <MarketplaceListingActions
                      listingId={listing.id}
                      status={listing.status}
                      isPublic={listing.isPublic}
                      awardOnlyBidId={bid.id}
                      bids={[]}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <p className="mt-4 text-sm">
        <Link
          className="text-primary underline"
          href={`/leads/${listing.tripPlan.leadId}/trip-plan/${listing.tripPlan.id}`}
        >
          Open trip proposal V{listing.tripPlan.version}
        </Link>
      </p>
    </div>
  );
}
