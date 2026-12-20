import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { getActiveDbBrand, getAgencySettings } from "@/lib/brand-context";
import { getFlightTrackerStatus } from "@/lib/flightbyte/client";
import { z } from "zod";

const saveSchema = z.object({
  apiKey: z.string().trim().min(8, "Enter a valid flight tracker API key").optional(),
  clear: z.boolean().optional(),
});

export async function GET() {
  try {
    await requirePermission("settings", "view");
    return jsonOk(await getFlightTrackerStatus(await getActiveDbBrand()));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requirePermission("settings", "edit");
    const body = saveSchema.parse(await request.json());
    const brandId = await getActiveDbBrand();

    if (!body.clear && !body.apiKey) {
      return jsonError("Enter a flight tracker API key", 400);
    }

    await getAgencySettings();
    await prisma.agencySettings.update({
      where: { brandId },
      data: { flightByteApiKey: body.clear ? null : body.apiKey },
    });

    return jsonOk(await getFlightTrackerStatus(brandId));
  } catch (error) {
    return handleApiError(error);
  }
}
