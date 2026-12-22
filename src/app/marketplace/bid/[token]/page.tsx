import { InviteBidForm } from "@/components/marketplace/invite-bid-form";

type Props = { params: Promise<{ token: string }> };

export default async function MarketplaceInviteBidPage({ params }: Props) {
  const { token } = await params;
  return (
    <div>
      <h1 className="mb-2 text-2xl font-semibold tracking-tight">Bid on proposal</h1>
      <p className="mb-8 text-sm text-muted-foreground">
        Secure invite link — only for the DMC that received this email.
      </p>
      <InviteBidForm token={token} />
    </div>
  );
}
