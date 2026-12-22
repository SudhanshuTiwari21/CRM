/** Public origin for invite/marketplace links in emails. */
export function getMarketplaceAppUrl() {
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim() ||
    "";
  const base =
    process.env.APP_URL?.trim() ||
    process.env.AUTH_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    process.env.FLIGHTBYTE_WEBHOOK_BASE_URL?.trim() ||
    (vercelHost ? `https://${vercelHost.replace(/^https?:\/\//, "")}` : "");
  return base.replace(/\/$/, "") || "http://localhost:3000";
}

export function marketplaceBidInviteUrl(token: string) {
  return `${getMarketplaceAppUrl()}/marketplace/bid/${token}`;
}

export function marketplacePublicUrl() {
  return `${getMarketplaceAppUrl()}/marketplace`;
}
