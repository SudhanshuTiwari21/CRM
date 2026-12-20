import { NextResponse } from "next/server";
import { loadAgencyLogoBytes } from "@/lib/agency-logo";
import { getAgencySettings } from "@/lib/brand-context";
import { brandIdFromSlug, isBrandSlug } from "@/lib/crm-path";

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (!isBrandSlug(slug)) {
    return NextResponse.json({ error: "Unknown CRM" }, { status: 404 });
  }

  const brandId = brandIdFromSlug(slug);
  const agency = await getAgencySettings(brandId);
  const logo = await loadAgencyLogoBytes(agency.logoUrl, brandId);
  if (!logo) {
    return NextResponse.json({ error: "Logo not found" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(logo.buffer), {
    headers: {
      "Content-Type": logo.mime,
      "Cache-Control": "public, max-age=60",
    },
  });
}
