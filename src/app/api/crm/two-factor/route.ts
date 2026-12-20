import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { backupCodesRemaining, createSetupChallenge } from "@/lib/two-factor";

export async function GET() {
  try {
    const session = await requireAuth();
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { twoFactorEnabled: true, twoFactorBackupCodes: true },
    });
    if (!user) return jsonError("Unauthorized", 401);
    return jsonOk({
      enabled: user.twoFactorEnabled,
      backupCodesRemaining: user.twoFactorEnabled ? backupCodesRemaining(user.twoFactorBackupCodes) : 0,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST() {
  try {
    const session = await requireAuth();
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, email: true, brandId: true, twoFactorEnabled: true },
    });
    if (!user) return jsonError("Unauthorized", 401);
    if (user.twoFactorEnabled) return jsonError("Two-factor authentication is already on", 400);

    const setup = await createSetupChallenge(user);
    return jsonOk(setup);
  } catch (error) {
    return handleApiError(error);
  }
}
