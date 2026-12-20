import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { loadOpenChallenge, verifyRegistration } from "@/lib/passkey-2fa";

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const body = await request.json();
    const challengeId = typeof body?.challengeId === "string" ? body.challengeId : "";
    const challenge = await loadOpenChallenge(challengeId, "stepup");
    if (!challenge || challenge.userId !== session.user.id) {
      return jsonError("This passkey setup expired. Start again.", 400);
    }
    await verifyRegistration(request, challengeId, "stepup", body.response, body?.name);
    await prisma.loginChallenge.delete({ where: { id: challengeId } });
    return jsonOk({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message !== "Unauthorized" && error.message !== "Forbidden") {
      return jsonError(error.message, 400);
    }
    return handleApiError(error);
  }
}
