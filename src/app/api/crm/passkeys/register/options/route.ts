import { requireAuth } from "@/lib/auth";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { createChallenge, registrationOptions } from "@/lib/passkey-2fa";

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const challenge = await createChallenge(session.user.id, session.user.brandId, "stepup");
    const options = await registrationOptions(request, challenge.id, "stepup");
    return jsonOk({ challengeId: challenge.id, options });
  } catch (error) {
    if (error instanceof Error && error.message !== "Unauthorized" && error.message !== "Forbidden") {
      return jsonError(error.message, 400);
    }
    return handleApiError(error);
  }
}
