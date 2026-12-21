import { requirePermission, requireAnyPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { getActiveDbBrand } from "@/lib/brand-context";

export async function GET() {
  try {
    await requireAnyPermission([{"module":"settings","action":"view"},{"module":"bookings","action":"create"},{"module":"accounting","action":"view"}]);

    const brandId = await getActiveDbBrand();
    const msmes = await prisma.agencyMsme.findMany({
      where: { brandId },
      orderBy: [{ isDefault: "desc" }, { label: "asc" }],
    });
    return jsonOk({ msmes });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("settings", "edit");

    const body = await request.json();
    const { label, number, isDefault } = body;
    if (!label?.trim() || !number?.trim()) {
      return jsonError("Label and number are required", 400);
    }

    const brandId = await getActiveDbBrand();
    if (isDefault) {
      await prisma.agencyMsme.updateMany({ where: { brandId }, data: { isDefault: false } });
    }

    const msme = await prisma.agencyMsme.upsert({
      where: { brandId_number: { brandId, number: number.trim() } },
      update: { label: label.trim(), isDefault: !!isDefault },
      create: { brandId, label: label.trim(), number: number.trim(), isDefault: !!isDefault },
    });

    return jsonOk({ msme });
  } catch (error) {
    return handleApiError(error);
  }
}
