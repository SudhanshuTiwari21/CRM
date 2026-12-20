import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { createBackupCodes, decryptSecret, verifyTotp } from "@/lib/two-factor";

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const body = await request.json();
    const code = typeof body?.code === "string" ? body.code : "";
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, twoFactorEnabled: true, twoFactorPendingSecret: true },
    });
    if (!user) return jsonError("Unauthorized", 401);
    if (user.twoFactorEnabled) return jsonError("Two-factor authentication is already on", 400);
    if (!user.twoFactorPendingSecret) return jsonError("Start two-factor setup first", 400);

    const secret = decryptSecret(user.twoFactorPendingSecret);
    if (!verifyTotp(secret, code)) return jsonError("Invalid authentication code", 400);

    const backup = await createBackupCodes();
    await prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorEnabled: true,
        twoFactorSecret: user.twoFactorPendingSecret,
        twoFactorPendingSecret: null,
        twoFactorBackupCodes: backup.stored,
      },
    });

    return jsonOk({ enabled: true, backupCodes: backup.codes });
  } catch (error) {
    return handleApiError(error);
  }
}
