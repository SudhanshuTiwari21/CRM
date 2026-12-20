import { jsonError, jsonOk } from "@/lib/api-utils";
import { issueTicket, verifyRegistration } from "@/lib/passkey-2fa";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const challengeId = typeof body?.challengeId === "string" ? body.challengeId : "";
    if (!challengeId || !body?.response) return jsonError("Passkey response missing", 400);
    await verifyRegistration(request, challengeId, "login", body.response, body?.name);
    const ticket = await issueTicket(challengeId);
    return jsonOk({ ticket });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Passkey could not be saved", 400);
  }
}
