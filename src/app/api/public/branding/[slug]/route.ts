import { handleApiError, jsonError, jsonOk } from "@/lib/api-utils";
import { agencyLogoDisplaySrc } from "@/lib/agency-logo";
import { getAgencySettings } from "@/lib/brand-context";
import { getBrandPreset } from "@/lib/branding";
import { brandIdFromSlug, isBrandSlug } from "@/lib/crm-path";

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    if (!isBrandSlug(slug)) return jsonError("Unknown CRM", 404);

    const brandId = brandIdFromSlug(slug);
    const preset = getBrandPreset(brandId);
    const agency = await getAgencySettings(brandId);

    return jsonOk({
      slug,
      brandId,
      label: agency.companyName || preset.label,
      companyName: agency.companyName || preset.companyName,
      logoSrc: agencyLogoDisplaySrc(agency.logoUrl, brandId, agency.updatedAt),
      heroTagline: preset.heroTagline,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
