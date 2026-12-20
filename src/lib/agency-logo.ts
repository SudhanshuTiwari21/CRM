import fs from "fs/promises";
import path from "path";
import { getBrandPreset, resolveBrandLogoSrc, type BrandId } from "@/lib/branding";
import { slugFromBrandId, type BrandSlug } from "@/lib/crm-path";

const DATA_URL_RE = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/;

export function isDataImageUrl(value?: string | null): value is string {
  return Boolean(value && DATA_URL_RE.test(value));
}

export function parseDataImageUrl(value: string): { mime: string; buffer: Buffer } | null {
  const match = value.match(DATA_URL_RE);
  if (!match) return null;
  return { mime: match[1], buffer: Buffer.from(match[2], "base64") };
}

export function agencyLogoDisplaySrc(
  logoUrl: string | null | undefined,
  brandId: BrandId,
  version?: string | number | Date | null
): string {
  const resolved = resolveBrandLogoSrc(logoUrl, brandId);
  if (typeof logoUrl === "string" && logoUrl.startsWith("data:image/")) {
    const slug = slugFromBrandId(brandId);
    const stamp = version ? new Date(version).getTime() || String(version) : Date.now();
    return `/api/public/brand-logo/${slug}?v=${stamp}`;
  }
  return resolved;
}

export async function readPublicLogo(filePath: string): Promise<Buffer | null> {
  const relative = filePath.replace(/^\/+/, "").split("?")[0];
  if (!relative || relative.includes("..")) return null;
  try {
    return await fs.readFile(path.join(process.cwd(), "public", relative));
  } catch {
    return null;
  }
}

export async function loadAgencyLogoBytes(
  logoUrl: string | null | undefined,
  brandId: BrandId
): Promise<{ buffer: Buffer; mime: string; filename: string } | null> {
  if (logoUrl && isDataImageUrl(logoUrl)) {
    const parsed = parseDataImageUrl(logoUrl);
    if (!parsed) return null;
    const ext = parsed.mime.split("/")[1]?.replace("svg+xml", "svg") || "png";
    return { buffer: parsed.buffer, mime: parsed.mime, filename: `agency-logo.${ext}` };
  }

  const resolved = resolveBrandLogoSrc(logoUrl, brandId);
  if (resolved.startsWith("/") && !resolved.startsWith("/api/")) {
    const buffer = await readPublicLogo(resolved);
    if (buffer) {
      const ext = path.extname(resolved).replace(".", "") || "png";
      const mime = ext === "svg" ? "image/svg+xml" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
      return { buffer, mime, filename: path.basename(resolved) };
    }
  }

  const preset = getBrandPreset(brandId);
  const fallback = await readPublicLogo(`/${preset.pdfLogoFile}`);
  if (!fallback) return null;
  return { buffer: fallback, mime: "image/png", filename: preset.pdfLogoFile };
}

export function brandLogoApiPath(slug: BrandSlug, version?: string | number) {
  return version ? `/api/public/brand-logo/${slug}?v=${version}` : `/api/public/brand-logo/${slug}`;
}
