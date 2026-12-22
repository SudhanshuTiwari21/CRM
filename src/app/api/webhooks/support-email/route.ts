export const runtime = "nodejs";

import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-utils";
import { ingestSupportEmail } from "@/lib/services/support-ticket.service";
import { extractEmailAddress } from "@/lib/support-ticket-ref";
import { z } from "zod";

const schema = z.object({
  from: z.string().min(3),
  to: z.string().optional(),
  brand: z.string().optional(),
  subject: z.string().optional(),
  text: z.string().optional(),
  html: z.string().optional(),
  messageId: z.string().optional(),
  inReplyTo: z.string().optional(),
  references: z.string().optional(),
});

function brandFromHint(value?: string) {
  const hint = value?.trim().toLowerCase();
  if (hint === "btr" || hint === "book_to_roam" || hint === "book-to-roam") return "BOOK_TO_ROAM";
  if (hint === "tr" || hint === "techrecoil") return "TECHRECOIL";
  return null;
}

export async function POST(request: Request) {
  try {
    const apiKey = request.headers.get("x-api-key") || "";
    if (!apiKey) return jsonError("Invalid API key", 401);

    const payload = schema.parse(await request.json());
    const agencies = await prisma.agencySettings.findMany({ where: { webhookApiKey: apiKey } });
    if (!agencies.length) return jsonError("Invalid API key", 401);

    const hintedBrand = brandFromHint(payload.brand);
    const recipient = extractEmailAddress(payload.to);
    const recipientMatches = recipient
      ? agencies.filter((agency) =>
          [agency.supportEmail, agency.email, agency.smtpUser, agency.smtpFrom]
            .map((value) => extractEmailAddress(value))
            .includes(recipient)
        )
      : [];
    const agency =
      (hintedBrand ? agencies.find((item) => item.brandId === hintedBrand) : null) ||
      (recipientMatches.length === 1 ? recipientMatches[0] : null) ||
      (agencies.length === 1 ? agencies[0] : null);
    if (!agency) {
      return jsonError("Brand is required when more than one brand shares this support mailbox", 400);
    }

    const result = await ingestSupportEmail(agency.brandId, payload);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
