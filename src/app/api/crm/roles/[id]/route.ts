import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getActiveDbBrand } from "@/lib/brand-context";
import { normalizePermissions } from "@/lib/permissions";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { z } from "zod";

const roleSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  permissions: z.record(z.array(z.string())).optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("users", "edit");
    const brandId = await getActiveDbBrand();
    const { id } = await params;
    const existing = await prisma.crmRole.findFirst({ where: { id, brandId } });
    if (!existing) return jsonError("Role not found", 404);
    if (existing.systemKey === "ADMIN") return jsonError("Administrator permissions stay fully enabled", 400);

    const data = roleSchema.parse(await request.json());
    const role = await prisma.crmRole.update({
      where: { id },
      data: {
        name: existing.isSystem ? existing.name : data.name?.trim() || existing.name,
        description: data.description === undefined ? existing.description : data.description.trim() || null,
        permissions: data.permissions ? normalizePermissions(data.permissions) : undefined,
      },
    });
    return jsonOk(role);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("users", "edit");
    const brandId = await getActiveDbBrand();
    const { id } = await params;
    const existing = await prisma.crmRole.findFirst({
      where: { id, brandId },
      include: { _count: { select: { users: true } } },
    });
    if (!existing) return jsonError("Role not found", 404);
    if (existing.isSystem) return jsonError("System roles cannot be deleted", 400);
    if (existing._count.users > 0) return jsonError("Move users off this role before deleting it", 400);
    await prisma.crmRole.delete({ where: { id } });
    return jsonOk({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
