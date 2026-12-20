import { jsonError, jsonOk } from "@/lib/api-utils";
import { sendChallengeOtp } from "@/lib/passkey-2fa";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const challengeId = typeof body?.challengeId === "string" ? body.challengeId : "";
    if (!challengeId) return jsonError("This sign-in step expired. Start again.", 400);
    const result = await sendChallengeOtp(challengeId, "login");
    return jsonOk(result);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not send the email code", 400);
  }
}
