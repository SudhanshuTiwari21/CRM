import { jsonError, jsonOk } from "@/lib/api-utils";
import { authenticationOptions } from "@/lib/passkey-2fa";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const challengeId = typeof body?.challengeId === "string" ? body.challengeId : "";
    if (!challengeId) return jsonError("This sign-in step expired. Start again.", 400);
    const options = await authenticationOptions(request, challengeId, "login");
    return jsonOk(options);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not start passkey sign-in", 400);
  }
}
