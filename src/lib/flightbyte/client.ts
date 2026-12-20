import { FlightByte } from "flightbyte";
import { fromDbBrand, getAgencySettings } from "@/lib/brand-context";
import type { BrandId } from "@/lib/branding";
import type { CrmBrand } from "@prisma/client";

function envFlightByteApiKey() {
  return process.env.FLIGHTBYTE_KEY?.trim() || process.env.FLIGHTBYTE_API_KEY?.trim() || "";
}

export async function getFlightByteApiKey(brandId?: BrandId | CrmBrand) {
  const brand = brandId
    ? brandId === "TECHRECOIL" || brandId === "BOOK_TO_ROAM"
      ? fromDbBrand(brandId)
      : brandId
    : undefined;
  const agency = await getAgencySettings(brand);
  const fromSettings = agency.flightByteApiKey?.trim() || "";
  if (fromSettings) return fromSettings;
  return envFlightByteApiKey();
}

export async function getFlightTrackerStatus(brandId?: BrandId | CrmBrand) {
  const brand = brandId
    ? brandId === "TECHRECOIL" || brandId === "BOOK_TO_ROAM"
      ? fromDbBrand(brandId)
      : brandId
    : undefined;
  const agency = await getAgencySettings(brand);
  const settingsKey = agency.flightByteApiKey?.trim() || "";
  const envKey = envFlightByteApiKey();
  const apiKey = settingsKey || envKey;
  return {
    configured: Boolean(apiKey),
    hasSettingsKey: Boolean(settingsKey),
    hasEnvKey: Boolean(envKey),
    keyHint: settingsKey ? `••••${settingsKey.slice(-4)}` : envKey ? "Using environment key" : null,
  };
}

export async function requireFlightByteClient(brandId?: BrandId | CrmBrand) {
  const apiKey = await getFlightByteApiKey(brandId);
  if (!apiKey) {
    throw new Error("Flight tracker API key is not configured in Settings.");
  }
  return new FlightByte({ apiKey });
}

/** Public base URL FlightByte can reach (must not be localhost). */
export function getFlightByteWebhookBaseUrl() {
  const explicit =
    process.env.FLIGHTBYTE_WEBHOOK_BASE_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    process.env.AUTH_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    "";

  return explicit.replace(/\/$/, "");
}

export function getFlightByteWebhookUrl() {
  const base = getFlightByteWebhookBaseUrl();
  if (!base) {
    throw new Error(
      "Set FLIGHTBYTE_WEBHOOK_BASE_URL (or AUTH_URL) to a public https URL FlightByte can POST to."
    );
  }
  if (/localhost|127\.0\.0\.1/i.test(base)) {
    throw new Error(
      "FlightByte cannot reach localhost. Expose the app with ngrok/cloudflared and set FLIGHTBYTE_WEBHOOK_BASE_URL to that https URL."
    );
  }
  return `${base}/api/webhooks/flightbyte`;
}
