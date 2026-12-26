import { compare } from "bcryptjs";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/api-utils";
import { agencyOtpDestination, createChallenge, maskEmail } from "@/lib/passkey-2fa";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!email || !password) {
      return jsonError("Invalid email or password", 401);
    }

    const candidates = await prisma.user.findMany({
      where: { email, active: true },
      select: { id: true, brandId: true, passwordHash: true, _count: { select: { passkeys: true } } },
    });
    const matches: typeof candidates = [];
    for (const candidate of candidates) {
      if (await compare(password, candidate.passwordHash)) matches.push(candidate);
    }
    if (matches.length !== 1) {
      return jsonError("Invalid email or password", 401);
    }

    const user = matches[0];
    const brandId = user.brandId;
    const challenge = await createChallenge(user.id, brandId, "login");
    const destination = await agencyOtpDestination(brandId);
    return jsonOk({
      challengeId: challenge.id,
      requiresTwoFactor: true,
      hasPasskeys: user._count.passkeys > 0,
      needsPasskeySetup: user._count.passkeys === 0,
      otpAvailable: destination.configured,
      otpDestination: destination.configured ? maskEmail(destination.email) : null,
      brand: brandId,
    });
  } catch {
    return jsonError("Invalid email or password", 401);
  }
}
