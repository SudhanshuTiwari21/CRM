export type BrandId = "book-to-roam" | "techrecoil";

export interface BrandPreset {
  id: BrandId;
  label: string;
  shortLabel: string;
  companyName: string;
  logoSrc: string;
  /** PNG used on PDF invoices/vouchers when available */
  pdfLogoFile: string;
  heroTagline: string;
}

export const BRAND_STORAGE_KEY = "crm-active-brand";
export const BRANDING_UPDATED_EVENT = "crm-branding-updated";

export const BRAND_PRESETS: Record<BrandId, BrandPreset> = {
  "book-to-roam": {
    id: "book-to-roam",
    label: "Book to Roam",
    shortLabel: "BTR",
    companyName: "Book to Roam",
    logoSrc: "/booktoroam-logo.png",
    pdfLogoFile: "booktoroam-logo.png",
    heroTagline: "Book to Roam · Operations Hub",
  },
  techrecoil: {
    id: "techrecoil",
    label: "TechRecoil",
    shortLabel: "TR",
    companyName: "TechRecoil",
    logoSrc: "/techrecoil-logo.png",
    pdfLogoFile: "techrecoil-logo.png",
    heroTagline: "Travel world with us.",
  },
};

export const BRAND_OPTIONS = [BRAND_PRESETS["book-to-roam"], BRAND_PRESETS.techrecoil] as const;

export function isBrandId(value: unknown): value is BrandId {
  return value === "book-to-roam" || value === "techrecoil";
}

export function brandFromCompanyName(companyName?: string | null): BrandId {
  const name = (companyName || "").toLowerCase();
  if (name.includes("techrecoil") || name.includes("tech recoil")) return "techrecoil";
  return "book-to-roam";
}

export function getBrandPreset(id: BrandId): BrandPreset {
  return BRAND_PRESETS[id];
}

const DEFAULT_LOGO_PATHS = new Set([
  "/booktoroam-logo.png",
  "/booktoroam-logo.svg",
  "/techrecoil-logo.png",
  "/techrecoil-logo.svg",
  "/image.png",
]);

export function isDefaultBrandLogo(logoUrl?: string | null): boolean {
  if (!logoUrl) return true;
  return DEFAULT_LOGO_PATHS.has(logoUrl.split("?")[0] || logoUrl);
}

/** Older agency rows stored the padded square SVG, which crops badly in the sidebar. */
export function resolveBrandLogoSrc(logoUrl: string | null | undefined, brandId: BrandId): string {
  const preset = getBrandPreset(brandId);
  if (!logoUrl) return preset.logoSrc;
  if (logoUrl === "/booktoroam-logo.svg") return "/booktoroam-logo.png";
  if (logoUrl === "/techrecoil-logo.svg") return "/techrecoil-logo.png";
  return logoUrl;
}

export function brandUsesSquareLogo(companyName?: string | null, logoUrl?: string | null): boolean {
  if (logoUrl && !isDefaultBrandLogo(logoUrl) && !logoUrl.startsWith("/api/public/brand-logo/")) {
    return false;
  }
  return brandFromCompanyName(companyName) === "techrecoil";
}
