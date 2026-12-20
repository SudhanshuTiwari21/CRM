import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { getBrandPreset, isBrandId } from "@/lib/branding";
import { BRAND_COOKIE, fromDbBrand, getAgencySettings, toDbBrand } from "@/lib/brand-context";
import { cookies } from "next/headers";

export async function POST(request: Request) {
  try {
    const session = await requireAuth();

    const body = await request.json();
    const brandId = body?.brandId;
    if (!isBrandId(brandId)) {
      return jsonError("Invalid brand", 400);
    }

    const sessionBrand = fromDbBrand(session.user.brandId);
    if (brandId !== sessionBrand) {
      return jsonError("This login belongs to one agency workspace.", 403);
    }

    await getAgencySettings(brandId);

    const jar = await cookies();
    jar.set(BRAND_COOKIE, brandId, {
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });

    const preset = getBrandPreset(brandId);
    return jsonOk({
      success: true,
      brandId,
      dbBrand: toDbBrand(brandId),
      companyName: preset.companyName,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
