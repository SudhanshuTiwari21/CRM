import fs from "fs/promises";
import path from "path";
import { brandFromCompanyName, getBrandPreset } from "@/lib/branding";
import { getActiveBrandId, getAgencySettings } from "@/lib/brand-context";
import { loadAgencyLogoBytes } from "@/lib/agency-logo";

const logoCache = new Map<string, string | null>();

function publicFileCandidates(fileName: string) {
  return [
    path.join(process.cwd(), "public", fileName),
    path.join(process.cwd(), "public", fileName.replace(/^\/+/, "")),
  ];
}

async function readPngDataUri(fileName: string): Promise<string | null> {
  if (logoCache.has(fileName)) return logoCache.get(fileName) ?? null;

  for (const pngPath of publicFileCandidates(fileName)) {
    try {
      const pngBuffer = await fs.readFile(pngPath);
      const dataUri = `data:image/png;base64,${pngBuffer.toString("base64")}`;
      logoCache.set(fileName, dataUri);
      return dataUri;
    } catch {
      // try next path
    }
  }

  logoCache.set(fileName, null);
  return null;
}

function rasterDataUri(mime: string, buffer: Buffer): string | null {
  if (mime === "image/svg+xml") return null;
  if (!mime.startsWith("image/")) return null;
  return `data:${mime};base64,${buffer.toString("base64")}`;
}

/** PNG/JPEG data URI for @react-pdf/renderer - uses the agency logo from Settings when set. */
export async function getPdfLogoDataUri(companyName?: string | null): Promise<string | null> {
  try {
    const brandId = await getActiveBrandId();
    const agency = await getAgencySettings(brandId);
    const logo = await loadAgencyLogoBytes(agency?.logoUrl, brandId);
    if (logo) {
      const uri = rasterDataUri(logo.mime, logo.buffer);
      if (uri) return uri;
    }
  } catch {
    // Fall back to the built-in brand logo.
  }

  let resolvedName = companyName;
  if (resolvedName === undefined) {
    try {
      const agency = await getAgencySettings();
      resolvedName = agency?.companyName;
    } catch {
      resolvedName = null;
    }
  }

  const brand = getBrandPreset(brandFromCompanyName(resolvedName));
  const files =
    brand.id === "techrecoil"
      ? [brand.pdfLogoFile, "image.png", "techrecoil-logo.png"]
      : [brand.pdfLogoFile];

  for (const fileName of files) {
    const uri = await readPngDataUri(fileName);
    if (uri) return uri;
  }

  if (brand.id !== "book-to-roam") {
    return readPngDataUri("booktoroam-logo.png");
  }

  return null;
}
