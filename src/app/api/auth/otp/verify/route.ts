import { jsonError, jsonOk } from "@/lib/api-utils";
import { issueTicket, verifyChallengeOtp } from "@/lib/passkey-2fa";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const challengeId = typeof body?.challengeId === "string" ? body.challengeId : "";
    const code = typeof body?.code === "string" ? body.code : "";
    if (!challengeId || !code) return jsonError("Enter the email code", 400);
    await verifyChallengeOtp(challengeId, "login", code);
    const ticket = await issueTicket(challengeId);
    return jsonOk({ ticket });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Invalid email code", 400);
  }
}
