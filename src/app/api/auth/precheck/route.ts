import { compare } from "bcryptjs";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/api-utils";
import { agencyOtpDestination, createChallenge, maskEmail } from "@/lib/passkey-2fa";

function resolveBrand(value: unknown) {
  if (value === "TECHRECOIL" || value === "techrecoil") return "TECHRECOIL" as const;
  if (value === "BOOK_TO_ROAM" || value === "book-to-roam") return "BOOK_TO_ROAM" as const;
  return null;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const brandId = resolveBrand(body?.brand);
    if (!email || !password || !brandId) {
      return jsonError("Invalid email or password", 401);
    }

    const user = await prisma.user.findFirst({
      where: { email, brandId, active: true },
      select: { id: true, passwordHash: true, _count: { select: { passkeys: true } } },
    });
    if (!user || !(await compare(password, user.passwordHash))) {
      return jsonError("Invalid email or password", 401);
    }

    const challenge = await createChallenge(user.id, brandId, "login");
    const destination = await agencyOtpDestination(brandId);
    return jsonOk({
      challengeId: challenge.id,
      requiresTwoFactor: true,
      hasPasskeys: user._count.passkeys > 0,
      needsPasskeySetup: user._count.passkeys === 0,
      otpAvailable: destination.configured,
      otpDestination: destination.configured ? maskEmail(destination.email) : null,
    });
  } catch {
    return jsonError("Invalid email or password", 401);
  }
}
