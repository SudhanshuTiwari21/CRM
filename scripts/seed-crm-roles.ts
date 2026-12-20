import { prisma } from "../src/lib/db";
import { agentPermissions } from "../src/lib/permissions";
import { ensureDefaultRoles } from "../src/lib/role-access";

async function main() {
  for (const brandId of ["BOOK_TO_ROAM", "TECHRECOIL"] as const) {
    await ensureDefaultRoles(brandId);
  }
  await prisma.crmRole.updateMany({
    where: { systemKey: "AGENT" },
    data: { permissions: agentPermissions() },
  });
  const roles = await prisma.crmRole.findMany({
    select: { brandId: true, name: true, systemKey: true, _count: { select: { users: true } } },
    orderBy: [{ brandId: "asc" }, { name: "asc" }],
  });
  const users = await prisma.user.findMany({
    select: { email: true, brandId: true, role: true, roleId: true, active: true },
    orderBy: { email: "asc" },
  });
  console.log(JSON.stringify({ roles, users }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
