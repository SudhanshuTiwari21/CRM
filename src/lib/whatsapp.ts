import { prisma } from "@/lib/db";
import { getAgencySettings } from "@/lib/brand-context";
import type { EmailStatus } from "@prisma/client";
import { getWhatsAppConfig, type WhatsAppConfig } from "@/lib/whatsapp-config";
import { formatTemplateLogBody } from "@/lib/whatsapp-messages";

export const WHATSAPP_BOOKING_TEMPLATE =
  process.env.WHATSAPP_TEMPLATE_NAME?.trim() || "flight_booking_confirmed";

const TEMPLATE_LANGUAGES = [
  process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim(),
  "en",
  "en_US",
  "en_GB",
  "en_IN",
  "en_AU",
  "en_CA",
].filter((value, index, all): value is string => Boolean(value) && all.indexOf(value) === index);

/** Normalize to WhatsApp Cloud API format: country code + number, no + or spaces. */
export function normalizeWhatsAppPhone(phone: string, defaultCountryCode = "91") {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `${defaultCountryCode}${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  if (digits.length > 10) return digits;
  return `${defaultCountryCode}${digits}`;
}

export async function sendWhatsAppText(params: {
  to: string;
  body: string;
  bookingId?: string;
  template?: string;
}) {
  const config = await getWhatsAppConfig();
  const to = normalizeWhatsAppPhone(params.to);

  const log = await prisma.whatsAppLog.create({
    data: {
      bookingId: params.bookingId,
      to,
      template: params.template || "booking_confirmed",
      body: params.body,
      status: "PENDING",
    },
  });

  if (!config.configured) {
    const message = missingConfigMessage(config);
    await prisma.whatsAppLog.update({
      where: { id: log.id },
      data: { status: "FAILED" as EmailStatus, error: message },
    });
    return { success: false, whatsappLogId: log.id, error: message, skipped: true };
  }

  try {
    const url = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: true, body: params.body },
      }),
    });

    const data = (await res.json()) as GraphMessageResponse;

    if (!res.ok) {
      const errMsg = formatWhatsAppApiError(data.error?.message, data.error?.code, to);
      await prisma.whatsAppLog.update({
        where: { id: log.id },
        data: { status: "FAILED", error: errMsg },
      });
      return { success: false, whatsappLogId: log.id, error: errMsg };
    }

    await prisma.whatsAppLog.update({
      where: { id: log.id },
      data: { status: "SENT", sentAt: new Date() },
    });

    return { success: true, whatsappLogId: log.id, messageId: data.messages?.[0]?.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await prisma.whatsAppLog.update({
      where: { id: log.id },
      data: { status: "FAILED", error: message },
    });
    return { success: false, whatsappLogId: log.id, error: message };
  }
}

type GraphMessageResponse = {
  error?: { message?: string; code?: number; error_subcode?: number };
  messages?: { id: string }[];
  id?: string;
};

function missingConfigMessage(config: WhatsAppConfig) {
  const parts: string[] = [];
  if (!config.enabled) parts.push("enable WhatsApp in Settings");
  if (!config.accessToken) parts.push("set WHATSAPP_ACCESS_TOKEN in env");
  if (!config.phoneNumberId) parts.push("set Phone Number ID in Settings or env");
  return `WhatsApp not configured (${parts.join(", ") || "missing settings"}).`;
}

function pdfFilename(filename: string) {
  const cleaned = filename.replace(/[^\w.\- ]+/g, "_").trim() || "booking-document.pdf";
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}

async function uploadWhatsAppPdf(
  config: WhatsAppConfig,
  buffer: Buffer,
  filename: string
) {
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", "application/pdf");
  form.append(
    "file",
    new Blob([new Uint8Array(buffer)], { type: "application/pdf" }),
    pdfFilename(filename)
  );

  const res = await fetch(
    `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/media`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${config.accessToken}` },
      body: form,
    }
  );
  const data = (await res.json()) as { id?: string; error?: { message?: string; code?: number } };
  if (!res.ok || !data.id) {
    throw new Error(formatWhatsAppApiError(data.error?.message, data.error?.code));
  }
  return data.id;
}

type ApprovedTemplate = {
  name: string;
  language: string;
  bodyParamCount: number;
  hasDocumentHeader: boolean;
};

async function resolveApprovedTemplate(config: WhatsAppConfig): Promise<ApprovedTemplate | null> {
  const phoneRes = await fetch(
    `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}?fields=health_status`,
    { headers: { Authorization: `Bearer ${config.accessToken}` } }
  );
  const phoneJson = (await phoneRes.json()) as {
    health_status?: { entities?: { entity_type?: string; id?: string }[] };
  };
  const wabaId = phoneJson.health_status?.entities?.find((entity) => entity.entity_type === "WABA")?.id;
  if (!wabaId) return null;

  const templateRes = await fetch(
    `https://graph.facebook.com/${config.apiVersion}/${wabaId}/message_templates?fields=name,status,language,category,components&limit=100`,
    { headers: { Authorization: `Bearer ${config.accessToken}` } }
  );
  const templateJson = (await templateRes.json()) as {
    data?: {
      name?: string;
      status?: string;
      language?: string;
      category?: string;
      components?: { type?: string; format?: string; text?: string }[];
    }[];
  };

  const approved = (templateJson.data || []).filter(
    (template) =>
      template.status === "APPROVED" &&
      template.name &&
      template.language &&
      template.name !== "hello_world"
  );
  if (!approved.length) return null;

  const preferredName = process.env.WHATSAPP_TEMPLATE_NAME?.trim() || "flight_booking_confirmed";
  const chosen =
    approved.find((template) => template.name === preferredName) ||
    approved.find((template) => template.category === "UTILITY") ||
    approved[0];

  const body = chosen.components?.find((component) => component.type === "BODY")?.text || "";
  const indexes = [...body.matchAll(/\{\{(\d+)\}\}/g)].map((match) => Number(match[1]));
  const header = chosen.components?.find((component) => component.type === "HEADER");

  return {
    name: chosen.name || preferredName,
    language: chosen.language || "en",
    bodyParamCount: indexes.length ? Math.max(...indexes) : 0,
    hasDocumentHeader: header?.format === "DOCUMENT",
  };
}

function isLanguageMismatch(message?: string, code?: number) {
  const text = (message || "").toLowerCase();
  return (
    code === 132001 ||
    text.includes("does not exist in the translation") ||
    text.includes("template name does not exist")
  );
}

function isUnexpectedHeader(message?: string) {
  const text = (message || "").toLowerCase();
  return text.includes("header") && (text.includes("not") || text.includes("unexpected") || text.includes("parameter"));
}

async function postTemplateMessage(
  config: WhatsAppConfig,
  payload: Record<string, unknown>
) {
  const res = await fetch(
    `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );
  const data = (await res.json()) as GraphMessageResponse;
  return { ok: res.ok, data };
}

export async function sendWhatsAppTemplate(params: {
  to: string;
  bodyParams: string[];
  bookingId?: string;
  template?: string;
  templateName?: string;
  document?: { buffer: Buffer; filename: string };
}) {
  const config = await getWhatsAppConfig();
  const to = normalizeWhatsAppPhone(params.to);
  const templateName = params.templateName || WHATSAPP_BOOKING_TEMPLATE;
  const filename = params.document ? pdfFilename(params.document.filename) : undefined;

  const log = await prisma.whatsAppLog.create({
    data: {
      bookingId: params.bookingId,
      to,
      template: params.template || templateName,
      body: formatTemplateLogBody(templateName, params.bodyParams, filename),
      status: "PENDING",
    },
  });

  if (!config.configured) {
    const message = missingConfigMessage(config);
    await prisma.whatsAppLog.update({
      where: { id: log.id },
      data: { status: "FAILED" as EmailStatus, error: message },
    });
    return { success: false, whatsappLogId: log.id, error: message, skipped: true };
  }

  try {
    const resolved = await resolveApprovedTemplate(config);
    const templateToSend = resolved?.name || templateName;
    const bodyParams =
      resolved && resolved.bodyParamCount > 0
        ? params.bodyParams.slice(0, resolved.bodyParamCount)
        : params.bodyParams;

    await prisma.whatsAppLog.update({
      where: { id: log.id },
      data: {
        body: formatTemplateLogBody(templateToSend, bodyParams, filename),
      },
    });

    const mediaId =
      params.document && (!resolved || resolved.hasDocumentHeader)
        ? await uploadWhatsAppPdf(config, params.document.buffer, filename || "booking-document.pdf")
        : null;

    const bodyComponent = {
      type: "body",
      parameters: bodyParams.map((text) => ({ type: "text", text })),
    };

    let lastError = "WhatsApp template send failed";
    let lastCode: number | undefined;
    const languages = resolved?.language
      ? [resolved.language, ...TEMPLATE_LANGUAGES.filter((language) => language !== resolved.language)]
      : TEMPLATE_LANGUAGES;

    for (const language of languages) {
      const components: Record<string, unknown>[] = [];
      if (mediaId) {
        components.push({
          type: "header",
          parameters: [
            {
              type: "document",
              document: { id: mediaId, filename: filename || "booking-document.pdf" },
            },
          ],
        });
      }
      components.push(bodyComponent);

      const payload = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "template",
        template: {
          name: templateToSend,
          language: { code: language },
          components,
        },
      };

      let result = await postTemplateMessage(config, payload);

      if (!result.ok && mediaId && isUnexpectedHeader(result.data.error?.message)) {
        result = await postTemplateMessage(config, {
          ...payload,
          template: {
            name: templateToSend,
            language: { code: language },
            components: [bodyComponent],
          },
        });
      }

      if (result.ok) {
        await prisma.whatsAppLog.update({
          where: { id: log.id },
          data: { status: "SENT", sentAt: new Date() },
        });
        return { success: true, whatsappLogId: log.id, messageId: result.data.messages?.[0]?.id };
      }

      lastError = result.data.error?.message || lastError;
      lastCode = result.data.error?.code;
      if (!isLanguageMismatch(lastError, lastCode)) break;
    }

    const errMsg = formatWhatsAppApiError(lastError, lastCode, to);
    await prisma.whatsAppLog.update({
      where: { id: log.id },
      data: { status: "FAILED", error: errMsg },
    });
    return { success: false, whatsappLogId: log.id, error: errMsg };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await prisma.whatsAppLog.update({
      where: { id: log.id },
      data: { status: "FAILED", error: message },
    });
    return { success: false, whatsappLogId: log.id, error: message };
  }
}

function formatWhatsAppApiError(message?: string, code?: number, to?: string) {
  const base = message || `WhatsApp API error (${code ?? "unknown"})`;
  if (base.includes("not in allowed list") || code === 131030) {
    return `${base} - In Meta test mode, add ${to} under developers.facebook.com → WhatsApp → API Setup → "To" recipients (max 5 numbers).`;
  }
  if (base.includes("Re-engagement") || code === 131047) {
    return `${base} - Meta requires an approved message template for outbound messages. Use test mode or submit a template in Meta Business Manager.`;
  }
  if (base.includes("expired") || base.includes("Session has expired") || code === 190) {
    return `${base} - Regenerate your access token in Meta API Setup and update WHATSAPP_ACCESS_TOKEN.`;
  }
  return base;
}

function sampleTemplatePdf() {
  const content = `%PDF-1.1
1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj
2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj
3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R >>endobj
4 0 obj<< /Length 44 >>stream
BT /F1 12 Tf 20 80 Td (Book to Roam) Tj ET
endstream
endobj
xref
0 5
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000194 00000 n 
trailer<< /Size 5 /Root 1 0 R >>
startxref
287
%%EOF`;
  return Buffer.from(content);
}

export async function sendTestWhatsApp(to: string) {
  return sendWhatsAppTemplate({
    to,
    template: "test",
    bodyParams: [
      "Rahul",
      "FB-2026-000100",
      "ABC123",
      "IndiGo",
      "CCU-DEL",
      "25-Dec-2026",
      "2",
      "Rs. 12,500",
    ],
    document: {
      buffer: sampleTemplatePdf(),
      filename: "whatsapp-template-sample-ticket.pdf",
    },
  });
}
