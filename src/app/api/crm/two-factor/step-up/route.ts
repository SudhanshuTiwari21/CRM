import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk } from "@/lib/api-utils";
import { agencyOtpDestination, createChallenge, maskEmail } from "@/lib/passkey-2fa";

export async function POST() {
  try {
    const session = await requireAuth();
    const challenge = await createChallenge(session.user.id, session.user.brandId, "stepup");
    const passkeyCount = await prisma.userPasskey.count({ where: { userId: session.user.id } });
    const destination = await agencyOtpDestination(session.user.brandId);
    return jsonOk({
      challengeId: challenge.id,
      hasPasskeys: passkeyCount > 0,
      otpAvailable: destination.configured,
      otpDestination: destination.configured ? maskEmail(destination.email) : null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
