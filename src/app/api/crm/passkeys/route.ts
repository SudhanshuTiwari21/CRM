import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk } from "@/lib/api-utils";

export async function GET() {
  try {
    const session = await requireAuth();
    const passkeys = await prisma.userPasskey.findMany({
      where: { userId: session.user.id },
      select: { id: true, name: true, createdAt: true, lastUsedAt: true, deviceType: true },
      orderBy: { createdAt: "desc" },
    });
    return jsonOk({ passkeys });
  } catch (error) {
    return handleApiError(error);
  }
}
