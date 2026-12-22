import { createHash, randomBytes, randomInt } from "crypto";

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function newInviteToken() {
  return randomBytes(24).toString("base64url");
}

export function newSessionToken() {
  return randomBytes(32).toString("base64url");
}

export function newOtpCode() {
  return String(randomInt(100000, 999999));
}

export function allocateListingRef() {
  const year = new Date().getFullYear();
  const serial = Math.floor(Math.random() * 900000) + 100000;
  return `MPL-${year}-${serial}`;
}
