import type { BrandId } from "@/lib/branding";

export const BRAND_SLUGS = ["btr", "tr"] as const;
export type BrandSlug = (typeof BRAND_SLUGS)[number];

export const CRM_APP_PREFIXES = [
  "/dashboard",
  "/bookings",
  "/cancellations",
  "/hotels",
  "/airlines",
  "/customers",
  "/support",
  "/leads",
  "/activities",
  "/dmcs",
  "/accounting",
  "/payments",
  "/documents",
  "/reports",
  "/settings",
  "/flight-tracking",
  "/marketplace-admin",
  "/login",
] as const;

export function isBrandSlug(value: unknown): value is BrandSlug {
  return value === "btr" || value === "tr";
}

export function brandIdFromSlug(slug: BrandSlug): BrandId {
  return slug === "tr" ? "techrecoil" : "book-to-roam";
}

export function slugFromBrandId(id: BrandId): BrandSlug {
  return id === "techrecoil" ? "tr" : "btr";
}

export function parseCrmPath(pathname: string): { slug: BrandSlug | null; path: string } {
  const match = pathname.match(/^\/(btr|tr)(?=\/|$)/);
  if (!match || !isBrandSlug(match[1])) return { slug: null, path: pathname };
  const path = pathname.slice(match[1].length + 1) || "/";
  return { slug: match[1], path };
}

export function stripCrmPrefix(pathname: string): string {
  return parseCrmPath(pathname).path;
}

export function withCrmPrefix(slug: BrandSlug, path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (
    normalized.startsWith("/api") ||
    normalized.startsWith("/marketplace") ||
    normalized.startsWith("/_next")
  ) {
    return normalized;
  }
  const bare = stripCrmPrefix(normalized);
  if (bare === "/") return `/${slug}/dashboard`;
  return `/${slug}${bare}`;
}

export function isUnprefixedCrmPath(pathname: string): boolean {
  return CRM_APP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function loginPathForSlug(slug: BrandSlug): string {
  void slug;
  return "/login";
}

export function dashboardPathForSlug(slug: BrandSlug): string {
  return `/${slug}/dashboard`;
}

export function slugFromSessionBrand(brand: string | null | undefined): BrandSlug {
  return brand === "TECHRECOIL" || brand === "techrecoil" || brand === "tr" ? "tr" : "btr";
}
