import { requirePermission } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-utils";
import { agencyLogoDisplaySrc } from "@/lib/agency-logo";
import { getActiveBrandId, getActiveDbBrand, getAgencySettings } from "@/lib/brand-context";
import { getBrandPreset } from "@/lib/branding";
import { prisma } from "@/lib/db";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]);
const MAX_BYTES = 1_500_000;

export async function POST(request: Request) {
  try {
    await requirePermission("settings", "edit");
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return jsonError("Choose a logo file", 400);
    if (!ALLOWED_TYPES.has(file.type)) return jsonError("Use a PNG, JPG, WEBP, or SVG logo", 400);
    if (file.size > MAX_BYTES) return jsonError("Logo must be smaller than 1.5 MB", 400);

    const buffer = Buffer.from(await file.arrayBuffer());
    const logoUrl = `data:${file.type};base64,${buffer.toString("base64")}`;
    const brandId = await getActiveDbBrand();
    const agency = await getAgencySettings();

    const saved = await prisma.agencySettings.update({
      where: { brandId },
      data: { logoUrl },
    });

    return jsonOk({
      logoUrl: agencyLogoDisplaySrc(saved.logoUrl, await getActiveBrandId(), saved.updatedAt),
      companyName: agency.companyName,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE() {
  try {
    await requirePermission("settings", "edit");
    const brandKey = await getActiveBrandId();
    const brandId = await getActiveDbBrand();
    await getAgencySettings(brandKey);
    const preset = getBrandPreset(brandKey);
    const saved = await prisma.agencySettings.update({
      where: { brandId },
      data: { logoUrl: preset.logoSrc },
    });

    return jsonOk({
      logoUrl: agencyLogoDisplaySrc(saved.logoUrl, brandKey, saved.updatedAt),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
