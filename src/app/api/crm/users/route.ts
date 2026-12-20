import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hash } from "bcryptjs";
import { z } from "zod";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { getActiveDbBrand } from "@/lib/brand-context";
import { ensureDefaultRoles } from "@/lib/role-access";
import { consumeTicket } from "@/lib/passkey-2fa";

const createUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  roleId: z.string().min(1),
});

export async function GET() {
  try {
    await requirePermission("users", "view");
    const brandId = await getActiveDbBrand();
    await ensureDefaultRoles(brandId);
    const users = await prisma.user.findMany({
      where: { brandId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        roleId: true,
        active: true,
        _count: { select: { passkeys: true } },
        createdAt: true,
        crmRole: { select: { id: true, name: true, systemKey: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return jsonOk({ users });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission("users", "edit");
    const body = await request.json();
    const data = createUserSchema.parse(body);
    const ticket = typeof body?.twoFactorTicket === "string" ? body.twoFactorTicket : "";
    if (!(await consumeTicket(session.user.id, ticket, "stepup"))) {
      return jsonError("Confirm with a passkey or email code before creating a login", 403);
    }
    const brandId = await getActiveDbBrand();
    await ensureDefaultRoles(brandId);

    const role = await prisma.crmRole.findFirst({ where: { id: data.roleId, brandId } });
    if (!role) return jsonError("Role not found", 404);

    const passwordHash = await hash(data.password, 12);
    const user = await prisma.user.create({
      data: {
        brandId,
        name: data.name.trim(),
        email: data.email.trim().toLowerCase(),
        passwordHash,
        role: role.systemKey === "ADMIN" ? "ADMIN" : "AGENT",
        roleId: role.id,
      },
      select: { id: true, name: true, email: true, role: true, roleId: true, active: true, brandId: true },
    });

    return jsonOk(user, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
