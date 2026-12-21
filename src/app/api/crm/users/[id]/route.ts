import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hash } from "bcryptjs";
import { z } from "zod";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { getActiveDbBrand } from "@/lib/brand-context";
import { consumeTicket } from "@/lib/passkey-2fa";

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  email: z.string().email().optional(),
  roleId: z.string().min(1).optional(),
  active: z.boolean().optional(),
  password: z.string().min(6).optional(),
  twoFactorTicket: z.string().optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("users", "edit");
    const brandId = await getActiveDbBrand();
    const { id } = await params;
    const data = updateUserSchema.parse(await request.json());

    const existing = await prisma.user.findFirst({
      where: { id, brandId },
      include: { crmRole: { select: { systemKey: true } } },
    });
    if (!existing) return jsonError("User not found", 404);

    const nextEmail = data.email?.trim().toLowerCase();
    const emailChanged = Boolean(nextEmail && nextEmail !== existing.email.toLowerCase());
    const credentialsChanged = emailChanged || Boolean(data.password);
    if (credentialsChanged) {
      if (emailChanged && nextEmail) {
        const taken = await prisma.user.findFirst({
          where: { brandId, email: nextEmail, id: { not: existing.id } },
          select: { id: true },
        });
        if (taken) return jsonError("That login email is already in use", 400);
      }
      if (!(await consumeTicket(session.user.id, data.twoFactorTicket || "", "stepup"))) {
        return jsonError("Confirm with a passkey or email code before changing login credentials", 403);
      }
    }

    let nextRole = existing.role;
    let nextRoleId = existing.roleId;
    if (data.roleId) {
      const role = await prisma.crmRole.findFirst({ where: { id: data.roleId, brandId } });
      if (!role) return jsonError("Role not found", 404);
      nextRole = role.systemKey === "ADMIN" ? "ADMIN" : "AGENT";
      nextRoleId = role.id;
    }

    if (existing.id === session.user.id && data.active === false) {
      return jsonError("You cannot deactivate your own login", 400);
    }

    const wasAdministrator = existing.crmRole
      ? existing.crmRole.systemKey === "ADMIN"
      : existing.role === "ADMIN";
    const staysAdministrator = data.roleId ? nextRole === "ADMIN" : wasAdministrator;
    if (wasAdministrator && (!staysAdministrator || data.active === false)) {
      const adminCount = await prisma.user.count({
        where: {
          brandId,
          active: true,
          id: { not: existing.id },
          OR: [
            { crmRole: { systemKey: "ADMIN" } },
            { roleId: null, role: "ADMIN" },
          ],
        },
      });
      if (adminCount === 0) return jsonError("Keep at least one active administrator", 400);
    }

    const user = await prisma.user.update({
      where: { id },
      data: {
        name: data.name?.trim() || undefined,
        email: emailChanged ? nextEmail : undefined,
        role: nextRole,
        roleId: nextRoleId,
        active: data.active,
        passwordHash: data.password ? await hash(data.password, 12) : undefined,
      },
      select: { id: true, name: true, email: true, role: true, roleId: true, active: true },
    });
    return jsonOk(user);
  } catch (error) {
    return handleApiError(error);
  }
}
