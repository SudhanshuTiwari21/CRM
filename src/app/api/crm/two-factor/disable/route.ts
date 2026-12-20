import { compare } from "bcryptjs";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { verifySecondFactor } from "@/lib/two-factor";

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const body = await request.json();
    const password = typeof body?.password === "string" ? body.password : "";
    const code = typeof body?.code === "string" ? body.code : "";
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
    });
    if (!user) return jsonError("Unauthorized", 401);
    if (!user.twoFactorEnabled) return jsonError("Two-factor authentication is already off", 400);
    if (!(await compare(password, user.passwordHash))) return jsonError("Invalid password", 400);
    if (!(await verifySecondFactor(user, code))) return jsonError("Invalid authentication code", 400);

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
