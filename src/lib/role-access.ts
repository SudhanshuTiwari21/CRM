import { prisma } from "@/lib/db";
import type { CrmBrand, UserRole } from "@prisma/client";
import {
  accountsPermissions,
  agentPermissions,
  allPermissions,
  hasPermission,
  normalizePermissions,
  type CrmModule,
  type PermissionAction,
  type RolePermissions,
} from "@/lib/permissions";

const SYSTEM_ROLES = [
  {
    systemKey: "ADMIN",
    name: "Administrator",
    description: "Full access to every module, including users and settings.",
    permissions: allPermissions(),
  },
  {
    systemKey: "AGENT",
    name: "Agent",
    description: "Day-to-day bookings, customers, and leads.",
    permissions: agentPermissions(),
  },
  {
    systemKey: "ACCOUNTS",
    name: "Accounts",
    description: "Payments, invoices, ledgers, and reports.",
    permissions: accountsPermissions(),
  },
] as const;

export async function ensureDefaultRoles(brandId: CrmBrand) {
  const roles = [];
  for (const role of SYSTEM_ROLES) {
    const existing = await prisma.crmRole.findFirst({
      where: { brandId, systemKey: role.systemKey },
    });
    if (existing) {
      roles.push(existing);
      continue;
    }
    roles.push(
      await prisma.crmRole.create({
        data: {
          brandId,
          name: role.name,
          description: role.description,
          permissions: role.permissions,
          isSystem: true,
          systemKey: role.systemKey,
        },
      })
    );
  }

  const adminRole = roles.find((role) => role.systemKey === "ADMIN");
  const agentRole = roles.find((role) => role.systemKey === "AGENT");
  if (adminRole) {
    await prisma.user.updateMany({
      where: { brandId, role: "ADMIN", roleId: null },
      data: { roleId: adminRole.id },
    });
  }
  if (agentRole) {
    await prisma.user.updateMany({
      where: { brandId, role: "AGENT", roleId: null },
      data: { roleId: agentRole.id },
    });
  }

  return roles;
}

export interface UserAccess {
  userId: string;
  brandId: CrmBrand;
  role: UserRole;
  roleId: string | null;
  roleName: string;
  fullAccess: boolean;
  permissions: RolePermissions;
}

export async function loadUserAccess(userId: string): Promise<UserAccess | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { crmRole: true },
  });
  if (!user || !user.active) return null;

  await ensureDefaultRoles(user.brandId);
  const role =
    user.crmRole ||
    (await prisma.crmRole.findFirst({
      where: { brandId: user.brandId, systemKey: user.role === "ADMIN" ? "ADMIN" : "AGENT" },
    }));

  // A saved CRM role decides access. The legacy ADMIN flag applies only when no role is assigned.
  const fullAccess = role ? role.systemKey === "ADMIN" : user.role === "ADMIN";
  return {
    userId: user.id,
    brandId: user.brandId,
    role: user.role,
    roleId: role?.id ?? user.roleId,
    roleName: role?.name || (fullAccess ? "Administrator" : "Agent"),
    fullAccess,
    permissions: fullAccess ? allPermissions() : normalizePermissions(role?.permissions),
  };
}

export function accessAllows(access: UserAccess, module: CrmModule, action: PermissionAction) {
  return hasPermission(access.permissions, module, action, access.fullAccess);
}
