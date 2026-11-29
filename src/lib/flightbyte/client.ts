import { FlightByte } from "flightbyte";

export function getFlightByteApiKey() {
  return process.env.FLIGHTBYTE_KEY?.trim() || process.env.FLIGHTBYTE_API_KEY?.trim() || "";
}

export function requireFlightByteClient() {
  const apiKey = getFlightByteApiKey();
  if (!apiKey) {
    throw new Error(
      "FlightByte API key is not configured. Set FLIGHTBYTE_KEY in your environment."
    );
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
