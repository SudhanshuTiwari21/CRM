import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { compare, hash } from "bcryptjs";
import { generateSecret, generateSync, generateURI, verifySync } from "otplib";
import QRCode from "qrcode";
import { prisma } from "@/lib/db";
import { getBrandPreset } from "@/lib/branding";
import { fromDbBrand } from "@/lib/brand-context";

const BACKUP_CODE_COUNT = 8;

function encryptionKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for two-factor authentication");
  return createHash("sha256").update(secret).digest();
}

export function encryptSecret(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload: string) {
  const [ivPart, tagPart, dataPart] = payload.split(".");
  if (!ivPart || !tagPart || !dataPart) throw new Error("Invalid two-factor secret");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
}

export function normalizeOtp(value: string) {
  return value.replace(/\s+/g, "").trim();
}

export function verifyTotp(secret: string, token: string) {
  const code = normalizeOtp(token);
  if (!/^\d{6}$/.test(code)) return false;
  const result = verifySync({ secret, token: code, epochTolerance: 30 });
  return Boolean(result.valid);
}

export function currentTotp(secret: string) {
  return generateSync({ secret });
}

function brandLabel(brandId: "BOOK_TO_ROAM" | "TECHRECOIL") {
  return getBrandPreset(fromDbBrand(brandId)).label;
}

export async function createSetupChallenge(user: {
  id: string;
  email: string;
  brandId: "BOOK_TO_ROAM" | "TECHRECOIL";
}) {
  const secret = generateSecret();
  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorPendingSecret: encryptSecret(secret) },
  });
  const issuer = brandLabel(user.brandId);
  const uri = generateURI({ issuer, label: user.email, secret });
  const qrDataUrl = await QRCode.toDataURL(uri, { margin: 1, width: 220 });
  return { secret, uri, qrDataUrl };
}

function formatBackupCode() {
  const raw = randomBytes(5).toString("hex").slice(0, 8).toUpperCase();
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export function normalizeBackupCode(value: string) {
  return value.replace(/[\s-]/g, "").toUpperCase();
}

export async function createBackupCodes() {
  const codes = Array.from({ length: BACKUP_CODE_COUNT }, () => formatBackupCode());
  const hashes = await Promise.all(codes.map((code) => hash(normalizeBackupCode(code), 10)));
  return { codes, stored: JSON.stringify(hashes) };
}

function readBackupHashes(stored: string | null) {
  if (!stored) return [] as string[];
  try {
    const parsed = JSON.parse(stored) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export async function consumeBackupCode(userId: string, stored: string | null, code: string) {
  const hashes = readBackupHashes(stored);
  const normalized = normalizeBackupCode(code);
  if (normalized.length < 8) return false;

  for (let index = 0; index < hashes.length; index += 1) {
    if (await compare(normalized, hashes[index])) {
      const remaining = hashes.filter((_, itemIndex) => itemIndex !== index);
      await prisma.user.update({
        where: { id: userId },
        data: { twoFactorBackupCodes: JSON.stringify(remaining) },
      });
      return true;
    }
  }
  return false;
}

export async function verifySecondFactor(
  user: {
    id: string;
    twoFactorEnabled: boolean;
    twoFactorSecret: string | null;
    twoFactorBackupCodes: string | null;
  },
  code: string | undefined
) {
  if (!user.twoFactorEnabled) return true;
  if (!code || !user.twoFactorSecret) return false;
  const secret = decryptSecret(user.twoFactorSecret);
  if (verifyTotp(secret, code)) return true;
  return consumeBackupCode(user.id, user.twoFactorBackupCodes, code);
}

export function backupCodesRemaining(stored: string | null) {
  return readBackupHashes(stored).length;
}
