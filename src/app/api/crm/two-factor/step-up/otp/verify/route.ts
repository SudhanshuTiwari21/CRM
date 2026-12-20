import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { issueTicket, loadOpenChallenge, verifyChallengeOtp } from "@/lib/passkey-2fa";

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const body = await request.json();
    const challengeId = typeof body?.challengeId === "string" ? body.challengeId : "";
    const code = typeof body?.code === "string" ? body.code : "";
    const challenge = await loadOpenChallenge(challengeId, "stepup");
    if (!challenge || challenge.userId !== session.user.id) {
      return jsonError("This confirmation expired. Start again.", 400);
    }
    await verifyChallengeOtp(challengeId, "stepup", code);
    return jsonOk({ ticket: await issueTicket(challengeId) });
  } catch (error) {
    if (error instanceof Error && error.message !== "Unauthorized" && error.message !== "Forbidden") {
      return jsonError(error.message, 400);
    }
    return handleApiError(error);
  }
}
