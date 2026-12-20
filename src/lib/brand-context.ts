import { cookies, headers } from "next/headers";
import type { CrmBrand } from "@prisma/client";
import {
  BRAND_STORAGE_KEY,
  getBrandPreset,
  isBrandId,
  type BrandId,
} from "@/lib/branding";
import { prisma } from "@/lib/db";
import { isAuthDisabled } from "@/lib/auth-bypass";

export const BRAND_COOKIE = BRAND_STORAGE_KEY;

export function toDbBrand(brandId: BrandId): CrmBrand {
  return brandId === "techrecoil" ? "TECHRECOIL" : "BOOK_TO_ROAM";
}

export function fromDbBrand(brand: CrmBrand | string | null | undefined): BrandId {
  if (brand === "TECHRECOIL" || brand === "techrecoil") return "techrecoil";
  return "book-to-roam";
}

async function brandFromRequest(): Promise<BrandId | null> {
  try {
    const headerList = await headers();
    const headerBrand = headerList.get("x-crm-brand");
    if (isBrandId(headerBrand)) return headerBrand;
  } catch {
    // headers() can throw outside a request context
  }
  try {
    const jar = await cookies();
    const value = jar.get(BRAND_COOKIE)?.value;
    if (isBrandId(value)) return value;
  } catch {
    // cookies() can throw outside a request context
  }
  return null;
}

export async function getActiveBrandId(): Promise<BrandId> {
  const requestBrand = await brandFromRequest();

  if (isAuthDisabled()) {
    return requestBrand ?? "book-to-roam";
  }

  try {
    const { auth } = await import("@/lib/auth");
    const session = await auth();
    if (session?.user?.brandId) return fromDbBrand(session.user.brandId);
  } catch {
    // auth() can throw outside a request context
  }

  return requestBrand ?? "book-to-roam";
}

export async function getActiveDbBrand(): Promise<CrmBrand> {
  return toDbBrand(await getActiveBrandId());
}

/** Agency settings for the active brand (or a specific brand). */
export async function getAgencySettings(brandId?: BrandId) {
  const id = brandId ?? (await getActiveBrandId());
  const dbBrand = toDbBrand(id);
  const existing = await prisma.agencySettings.findUnique({
    where: { brandId: dbBrand },
  });
  if (existing) return existing;

  const preset = getBrandPreset(id);
  return prisma.agencySettings.create({
    data: {
      brandId: dbBrand,
      companyName: preset.companyName,
      logoUrl: preset.logoSrc,
      invoicePrefix: id === "techrecoil" ? "TR" : "INV",
      webhookApiKey: process.env.WEBHOOK_API_KEY || "dev-webhook-key-change-me",
    },
  });
}

export function brandScope(brandId?: CrmBrand) {
  return { brandId: brandId as CrmBrand };
}
