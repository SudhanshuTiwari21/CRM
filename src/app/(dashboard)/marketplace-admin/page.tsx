import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listCrmMarketplaceListings } from "@/lib/services/marketplace.service";
import { requirePermission } from "@/lib/auth";

export default async function CrmMarketplacePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requirePermission("dmcs", "view");
  const { status } = await searchParams;
  const statusFilter =
    status === "OPEN" || status === "CLOSED" || status === "AWARDED" ? status : undefined;
  const listings = await listCrmMarketplaceListings({ status: statusFilter });

  return (
    <div>
      <Header
        title="DMC bids"
        description="Private bid links sent to same-country DMCs, and the rates they submit"
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {[
          { href: "/marketplace-admin", label: "All" },
          { href: "/marketplace-admin?status=OPEN", label: "Open" },
          { href: "/marketplace-admin?status=AWARDED", label: "Awarded" },
          { href: "/marketplace-admin?status=CLOSED", label: "Closed" },
        ].map((tab) => (
          <Button key={tab.href} asChild variant="outline" size="sm">
            <Link href={tab.href}>{tab.label}</Link>
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Listings ({listings.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {!listings.length ? (
            <p className="text-sm text-muted-foreground">
              No bid requests yet. Sending a package proposal emails every active same-country DMC a
              private bidding link.
            </p>
          ) : (
            listings.map((listing) => (
              <div
                key={listing.id}
                className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary">{listing.publicRef}</Badge>
                    <Badge>{listing.status}</Badge>
                    {listing.isPublic ? <Badge variant="outline">Public</Badge> : null}
                  </div>
                  <p className="font-semibold">{listing.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {listing.destinations || listing.countries.join(", ") || "—"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {listing._count.invites} invite(s) · {listing._count.bids} bid(s)
                  </p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/marketplace-admin/${listing.id}`}>View bids</Link>
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
