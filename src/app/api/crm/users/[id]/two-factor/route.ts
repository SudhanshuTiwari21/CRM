import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { getActiveDbBrand } from "@/lib/brand-context";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("users", "edit");
    const brandId = await getActiveDbBrand();
    const { id } = await params;
    if (id === session.user.id) {
      return jsonError("Turn off your own two-factor authentication from Security settings", 400);
    }

    const user = await prisma.user.findFirst({ where: { id, brandId }, select: { id: true } });
    if (!user) return jsonError("User not found", 404);

    await prisma.userPasskey.deleteMany({ where: { userId: user.id } });
    await prisma.loginChallenge.deleteMany({ where: { userId: user.id } });
    await prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorPendingSecret: null,
        twoFactorBackupCodes: null,
      },
    });

    return jsonOk({ enabled: false });
  } catch (error) {
    return handleApiError(error);
  }
}
