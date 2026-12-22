import { createHash, randomBytes, randomInt, timingSafeEqual } from "crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
type RegistrationResponseJSON = Parameters<typeof verifyRegistrationResponse>[0]["response"];
type AuthenticationResponseJSON = Parameters<typeof verifyAuthenticationResponse>[0]["response"];
import type { CrmBrand } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fromDbBrand, getAgencySettings } from "@/lib/brand-context";
import { sendEmail, wrapHtmlEmail } from "@/lib/mailer";
import { getBrandPreset } from "@/lib/branding";

const CHALLENGE_TTL_MS = 10 * 60 * 1000;
const TICKET_TTL_MS = 2 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;

export type ChallengePurpose = "login" | "stepup";

function authSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required");
  return secret;
}

export function hashValue(value: string) {
  return createHash("sha256").update(`${authSecret()}:${value}`).digest("hex");
}

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!name || !domain) return "the agency email";
  return `${name.slice(0, 1)}***@${domain}`;
}

export function webAuthnContext(request: Request) {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "localhost:3000";
  const hostname = host.split(":")[0] || "localhost";
  const proto =
    request.headers.get("x-forwarded-proto") ||
    (hostname === "localhost" || hostname === "127.0.0.1" ? "http" : "https");
  const origin = request.headers.get("origin") || `${proto}://${host}`;
  const rpID = hostname === "127.0.0.1" ? "localhost" : hostname;
  return { rpID, origin, host };
}

export async function agencyOtpDestination(brandId: CrmBrand) {
  const agency = await getAgencySettings(fromDbBrand(brandId));
  const email = agency?.email?.trim() || "";
  return {
    email,
    companyName: agency?.companyName || getBrandPreset(fromDbBrand(brandId)).companyName,
    configured: Boolean(email),
  };
}

export async function createChallenge(userId: string, brandId: CrmBrand, purpose: ChallengePurpose) {
  await prisma.loginChallenge.deleteMany({
    where: { OR: [{ expiresAt: { lt: new Date() } }, { userId, purpose, verifiedAt: null }] },
  });
  return prisma.loginChallenge.create({
    data: {
      userId,
      brandId,
      purpose,
      expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
    },
  });
}

export async function loadOpenChallenge(id: string, purpose: ChallengePurpose) {
  const challenge = await prisma.loginChallenge.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          brandId: true,
          active: true,
          passkeys: true,
        },
      },
    },
  });
  if (!challenge || challenge.purpose !== purpose || challenge.expiresAt < new Date() || !challenge.user.active) {
    return null;
  }
  return challenge;
}

export async function issueTicket(challengeId: string) {
  const ticket = randomBytes(32).toString("base64url");
  await prisma.loginChallenge.update({
    where: { id: challengeId },
    data: {
      verifiedAt: new Date(),
      ticketHash: hashValue(ticket),
      ticketExpiresAt: new Date(Date.now() + TICKET_TTL_MS),
      otpHash: null,
    },
  });
  return ticket;
}

export async function consumeTicket(userId: string, ticket: string, purpose: ChallengePurpose) {
  if (!ticket) return false;
  const ticketHash = hashValue(ticket);
  const challenge = await prisma.loginChallenge.findFirst({
    where: {
      userId,
      purpose,
      ticketHash,
      verifiedAt: { not: null },
      ticketExpiresAt: { gt: new Date() },
    },
  });
  if (!challenge || !challenge.ticketHash || !safeEqual(challenge.ticketHash, ticketHash)) return false;
  await prisma.loginChallenge.delete({ where: { id: challenge.id } });
  return true;
}

export async function registrationOptions(request: Request, challengeId: string, purpose: ChallengePurpose) {
  const challenge = await loadOpenChallenge(challengeId, purpose);
  if (!challenge) throw new Error("This sign-in step expired. Start again.");
  const { rpID } = webAuthnContext(request);
  const options = await generateRegistrationOptions({
    rpName: getBrandPreset(fromDbBrand(challenge.brandId)).label,
    rpID,
    userID: Buffer.from(challenge.user.id).toString("base64url"),
    userName: challenge.user.email,
    userDisplayName: challenge.user.name,
    attestationType: "none",
    excludeCredentials: challenge.user.passkeys.map((passkey) => ({
      id: Buffer.from(passkey.credentialId, "base64url"),
      type: "public-key" as const,
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
    },
  });
  await prisma.loginChallenge.update({
    where: { id: challenge.id },
    data: { webauthnChallenge: options.challenge },
  });
  return options;
}

export async function verifyRegistration(
  request: Request,
  challengeId: string,
  purpose: ChallengePurpose,
  response: RegistrationResponseJSON,
  name?: string
) {
  const challenge = await loadOpenChallenge(challengeId, purpose);
  if (!challenge?.webauthnChallenge) throw new Error("This sign-in step expired. Start again.");
  const { rpID, origin } = webAuthnContext(request);
  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge: challenge.webauthnChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: false,
  });
  if (!verification.verified || !verification.registrationInfo) {
    throw new Error("Passkey could not be verified");
  }
  const info = verification.registrationInfo;
  await prisma.userPasskey.create({
    data: {
      userId: challenge.user.id,
      credentialId: Buffer.from(info.credentialID).toString("base64url"),
      publicKey: Buffer.from(info.credentialPublicKey).toString("base64url"),
      counter: info.counter,
      deviceType: info.credentialDeviceType,
      backedUp: info.credentialBackedUp,
      transports: response.response.transports?.join(",") || null,
      name: name?.trim() || "Passkey",
    },
  });
  return challenge;
}

export async function authenticationOptions(request: Request, challengeId: string, purpose: ChallengePurpose) {
  const challenge = await loadOpenChallenge(challengeId, purpose);
  if (!challenge) throw new Error("This sign-in step expired. Start again.");
  if (!challenge.user.passkeys.length) throw new Error("No passkey is configured for this login");
  const { rpID } = webAuthnContext(request);
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "preferred",
    allowCredentials: challenge.user.passkeys.map((passkey) => ({
      id: Buffer.from(passkey.credentialId, "base64url"),
      type: "public-key" as const,
    })),
  });
  await prisma.loginChallenge.update({
    where: { id: challenge.id },
    data: { webauthnChallenge: options.challenge },
  });
  return options;
}

export async function verifyAuthentication(
  request: Request,
  challengeId: string,
  purpose: ChallengePurpose,
  response: AuthenticationResponseJSON
) {
  const challenge = await loadOpenChallenge(challengeId, purpose);
  if (!challenge?.webauthnChallenge) throw new Error("This sign-in step expired. Start again.");
  const passkey = challenge.user.passkeys.find((item) => item.credentialId === response.id);
  if (!passkey) throw new Error("This passkey is not registered");
  const { rpID, origin } = webAuthnContext(request);
  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge.webauthnChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: false,
    authenticator: {
      credentialID: new Uint8Array(Buffer.from(passkey.credentialId, "base64url")),
      credentialPublicKey: new Uint8Array(Buffer.from(passkey.publicKey, "base64url")),
      counter: passkey.counter,
    },
  });
  if (!verification.verified) throw new Error("Passkey could not be verified");
  await prisma.userPasskey.update({
    where: { id: passkey.id },
    data: {
      counter: verification.authenticationInfo.newCounter,
      lastUsedAt: new Date(),
    },
  });
  return challenge;
}

export async function sendChallengeOtp(challengeId: string, purpose: ChallengePurpose) {
  const challenge = await loadOpenChallenge(challengeId, purpose);
  if (!challenge) throw new Error("This sign-in step expired. Start again.");
  const destination = await agencyOtpDestination(challenge.brandId);
  if (!destination.configured) {
    throw new Error("Set the agency email in Settings before using an email code");
  }
  if (challenge.otpSentAt && Date.now() - challenge.otpSentAt.getTime() < 30_000) {
    throw new Error("Wait a few seconds before requesting another code");
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const sent = await sendEmail({
    to: destination.email,
    subject: `${destination.companyName} sign-in code`,
    html: wrapHtmlEmail(
      `<p>Your sign-in code is <strong>${code}</strong>.</p><p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>`,
      destination.companyName
    ),
    template: "login-otp",
    brandId: fromDbBrand(challenge.brandId),
  });
  if (!sent.success) throw new Error(sent.error || "Could not send the email code");

  await prisma.loginChallenge.update({
    where: { id: challenge.id },
    data: {
      otpHash: hashValue(code),
      otpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
      otpAttempts: 0,
      otpSentAt: new Date(),
    },
  });

  return { destination: maskEmail(destination.email) };
}

export async function verifyChallengeOtp(challengeId: string, purpose: ChallengePurpose, code: string) {
  const challenge = await loadOpenChallenge(challengeId, purpose);
  if (!challenge?.otpHash || !challenge.otpExpiresAt) throw new Error("Request a new email code");
  if (challenge.otpExpiresAt < new Date()) throw new Error("That email code has expired");
  if (challenge.otpAttempts >= 5) throw new Error("Too many incorrect codes. Request a new one.");

  const normalized = code.replace(/\s+/g, "");
  const matches = safeEqual(challenge.otpHash, hashValue(normalized));
  if (!matches) {
    await prisma.loginChallenge.update({
      where: { id: challenge.id },
      data: { otpAttempts: { increment: 1 } },
    });
    throw new Error("Invalid email code");
  }
  return challenge;
}

export const EMAIL_SETTINGS_FIELDS = ["email", "smtpUser", "smtpFrom", "supportEmail"] as const;

export function settingsEmailChanged(
  current: { email?: string | null; smtpUser?: string | null; smtpFrom?: string | null; supportEmail?: string | null } | null,
  next: Record<string, unknown>
) {
  const emailChanged = EMAIL_SETTINGS_FIELDS.some((field) => {
    if (!(field in next)) return false;
    return String(next[field] ?? "").trim() !== String(current?.[field] ?? "").trim();
  });
  const passwordChanged = typeof next.smtpPass === "string" && next.smtpPass.trim().length > 0;
  return emailChanged || passwordChanged;
}
