import { getAgencySettings } from "@/lib/brand-context";
import type { BrandId } from "@/lib/branding";

export interface WhatsAppConfig {
  enabled: boolean;
  phoneNumberId: string;
  accessToken: string;
  apiVersion: string;
  configured: boolean;
  phoneConfigured: boolean;
}

export async function getWhatsAppConfig(brandId?: BrandId): Promise<WhatsAppConfig> {
  const agency = await getAgencySettings(brandId);

  // Each brand must save its own WhatsApp phone number. Do not fall back to the shared server number.
  const phoneNumberId = agency?.whatsappPhoneNumberId?.trim() || "";
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN || "";
  const apiVersion = agency?.whatsappApiVersion || process.env.WHATSAPP_API_VERSION || "v21.0";
  const enabled = process.env.WHATSAPP_DISABLED === "true" ? false : Boolean(agency?.whatsappEnabled);

  return {
    enabled,
    phoneNumberId,
    accessToken,
    apiVersion,
    phoneConfigured: Boolean(phoneNumberId),
    configured: Boolean(enabled && phoneNumberId && accessToken),
  };
}

export function getWhatsAppStatus(config: WhatsAppConfig) {
  return {
    enabled: config.enabled,
    configured: config.configured,
    phoneConfigured: config.phoneConfigured,
    phoneNumberId: config.phoneNumberId ? `••••${config.phoneNumberId.slice(-6)}` : "",
    apiVersion: config.apiVersion,
    hasToken: Boolean(config.accessToken),
  };
}
