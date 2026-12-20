import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getActiveDbBrand } from "@/lib/brand-context";
import { ensureDefaultRoles } from "@/lib/role-access";
import { normalizePermissions } from "@/lib/permissions";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { z } from "zod";

const roleSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  permissions: z.record(z.array(z.string())).optional(),
});

export async function GET() {
  try {
    await requirePermission("users", "view");
    const brandId = await getActiveDbBrand();
    await ensureDefaultRoles(brandId);
    const roles = await prisma.crmRole.findMany({
      where: { brandId },
      include: { _count: { select: { users: true } } },
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    });
    return jsonOk({ roles });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("users", "edit");
    const brandId = await getActiveDbBrand();
    const data = roleSchema.parse(await request.json());
    const role = await prisma.crmRole.create({
      data: {
        brandId,
        name: data.name.trim(),
        description: data.description?.trim() || null,
        permissions: normalizePermissions(data.permissions),
      },
    });
    return jsonOk(role, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
