import { prisma } from "@/lib/db";
import { fromDbBrand, getAgencySettings } from "@/lib/brand-context";
import { sendEmail, wrapHtmlEmail } from "@/lib/mailer";
import { sendSupportTicketReplyWhatsApp } from "@/lib/services/whatsapp-notify.service";
import type { CrmBrand, Prisma, SupportTicketStatus } from "@prisma/client";
import {
  extractDisplayName,
  extractEmailAddress,
  extractSupportTicketRef,
  formatSupportTicketRef,
} from "@/lib/support-ticket-ref";

export type InboundSupportEmail = {
  from: string;
  to?: string | null;
  subject?: string | null;
  text?: string | null;
  html?: string | null;
  messageId?: string | null;
  inReplyTo?: string | null;
  references?: string | null;
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cleanMessageId(value?: string | null) {
  const text = value?.trim();
  if (!text) return null;
  return text.startsWith("<") ? text : `<${text.replace(/[<>]/g, "")}>`;
}

function messageIdsFrom(value?: string | null) {
  if (!value) return [];
  return [...value.matchAll(/<[^>]+>/g)].map((match) => match[0]);
}

export async function brandSupportAddresses(brandId: CrmBrand) {
  const agency = await getAgencySettings(fromDbBrand(brandId));
  return [
    agency.supportEmail,
    agency.email,
    agency.smtpUser,
    agency.smtpFrom,
  ]
    .map((value) => extractEmailAddress(value))
    .filter(Boolean);
}

export async function resolveSupportEmail(brandId: CrmBrand) {
  const agency = await getAgencySettings(fromDbBrand(brandId));
  return extractEmailAddress(agency.supportEmail || agency.email || agency.smtpUser || agency.smtpFrom);
}

async function allocateTicketReference(brandId: CrmBrand) {
  const year = new Date().getFullYear();
  const latest = await prisma.supportTicket.findFirst({
    where: { brandId, reference: { startsWith: `ST-${year}-` } },
    orderBy: { reference: "desc" },
    select: { reference: true },
  });
  const current = latest?.reference ? Number(latest.reference.slice(-6)) : 0;
  return formatSupportTicketRef(year, (Number.isFinite(current) ? current : 0) + 1);
}

async function findCustomerId(brandId: CrmBrand, email: string) {
  const customer = await prisma.customer.findFirst({
    where: { brandId, email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  return customer?.id || null;
}

async function findTicketForInbound(brandId: CrmBrand, email: InboundSupportEmail) {
  const reference =
    extractSupportTicketRef(email.subject) ||
    extractSupportTicketRef(email.text) ||
    extractSupportTicketRef(email.html);
  if (reference) {
    const byRef = await prisma.supportTicket.findUnique({
      where: { brandId_reference: { brandId, reference } },
    });
    if (byRef) return byRef;
  }

  const ids = [
    cleanMessageId(email.inReplyTo),
    ...messageIdsFrom(email.references),
    ...messageIdsFrom(email.inReplyTo),
  ].filter((value): value is string => Boolean(value));

  if (!ids.length) return null;
  const message = await prisma.supportTicketMessage.findFirst({
    where: { messageId: { in: ids }, ticket: { brandId } },
    include: { ticket: true },
  });
  return message?.ticket || null;
}

export async function ingestSupportEmail(brandId: CrmBrand, input: InboundSupportEmail) {
  const fromEmail = extractEmailAddress(input.from);
  if (!fromEmail || !fromEmail.includes("@")) {
    return { skipped: true as const, reason: "Sender email is missing" };
  }

  const ownAddresses = await brandSupportAddresses(brandId);
  if (ownAddresses.includes(fromEmail)) {
    return { skipped: true as const, reason: "Ignored mail sent by the support mailbox" };
  }

  const messageId = cleanMessageId(input.messageId);
  if (messageId) {
    const existing = await prisma.supportTicketMessage.findUnique({ where: { messageId } });
    if (existing) return { skipped: true as const, reason: "Message already imported", ticketId: existing.ticketId };
  }

  const subject = input.subject?.trim() || "(No subject)";
  const bodyText = input.text?.trim() || input.html?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || "(Empty message)";
  const customerName = extractDisplayName(input.from, fromEmail);
  const supportEmail = (await resolveSupportEmail(brandId)) || extractEmailAddress(input.to) || fromEmail;
  const existingTicket = await findTicketForInbound(brandId, input);

  if (existingTicket) {
    const reopened = existingTicket.status === "CLOSED";
    await prisma.$transaction([
      prisma.supportTicketMessage.create({
        data: {
          ticketId: existingTicket.id,
          direction: "INBOUND",
          fromEmail,
          toEmail: supportEmail,
          subject,
          bodyText,
          bodyHtml: input.html || null,
          messageId,
          inReplyTo: cleanMessageId(input.inReplyTo),
        },
      }),
      prisma.supportTicket.update({
        where: { id: existingTicket.id },
        data: {
          status: "OPEN",
          closedAt: null,
          reopenedAt: reopened ? new Date() : existingTicket.reopenedAt,
          lastMessageAt: new Date(),
          customerName: existingTicket.customerName || customerName,
        },
      }),
      prisma.supportTicketEvent.create({
        data: {
          ticketId: existingTicket.id,
          action: reopened ? "REOPENED" : "CUSTOMER_REPLY",
          details: { fromEmail, subject },
        },
      }),
    ]);
    return { skipped: false as const, ticketId: existingTicket.id, reference: existingTicket.reference, reopened };
  }

  const customerId = await findCustomerId(brandId, fromEmail);
  let ticket = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const reference = await allocateTicketReference(brandId);
    try {
      ticket = await prisma.supportTicket.create({
        data: {
          brandId,
          reference,
          subject,
          customerName,
          customerEmail: fromEmail,
          customerId,
          messages: {
            create: {
              direction: "INBOUND",
              fromEmail,
              toEmail: supportEmail,
              subject,
              bodyText,
              bodyHtml: input.html || null,
              messageId,
              inReplyTo: cleanMessageId(input.inReplyTo),
            },
          },
          events: {
            create: {
              action: "CREATED",
              details: { fromEmail, subject },
            },
          },
        },
      });
      break;
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      if (code !== "P2002" || attempt === 2) throw error;
    }
  }
  if (!ticket) throw new Error("Could not create support ticket");

  return { skipped: false as const, ticketId: ticket.id, reference: ticket.reference, reopened: false };
}

export async function listSupportTickets(params: {
  brandId: CrmBrand;
  page?: number;
  status?: SupportTicketStatus | "ALL";
  search?: string;
}) {
  const page = params.page ?? 1;
  const limit = 20;
  const where: Prisma.SupportTicketWhereInput = { brandId: params.brandId };
  if (params.status && params.status !== "ALL") where.status = params.status;
  if (params.search?.trim()) {
    const search = params.search.trim();
    where.OR = [
      { reference: { contains: search, mode: "insensitive" } },
      { subject: { contains: search, mode: "insensitive" } },
      { customerName: { contains: search, mode: "insensitive" } },
      { customerEmail: { contains: search, mode: "insensitive" } },
    ];
  }

  const [tickets, total, openCount, closedCount] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      orderBy: { lastMessageAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        assignedTo: { select: { name: true } },
        _count: { select: { messages: true } },
      },
    }),
    prisma.supportTicket.count({ where }),
    prisma.supportTicket.count({ where: { brandId: params.brandId, status: "OPEN" } }),
    prisma.supportTicket.count({ where: { brandId: params.brandId, status: "CLOSED" } }),
  ]);

  return { tickets, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), openCount, closedCount };
}

export async function getSupportTicket(id: string, brandId: CrmBrand) {
  const ticket = await prisma.supportTicket.findFirst({
    where: { id, brandId },
    include: {
      assignedTo: { select: { id: true, name: true } },
      customer: { select: { id: true, name: true, phone: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        include: { sentBy: { select: { name: true } } },
      },
      events: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { name: true } } },
      },
    },
  });
  if (!ticket || ticket.customer) return ticket;

  const customer = await prisma.customer.findFirst({
    where: { brandId, email: { equals: ticket.customerEmail, mode: "insensitive" } },
    select: { id: true, name: true, phone: true },
  });
  return { ...ticket, customer };
}

export async function replyToSupportTicket(params: {
  ticketId: string;
  brandId: CrmBrand;
  userId: string;
  body: string;
}) {
  const ticket = await prisma.supportTicket.findFirst({
    where: { id: params.ticketId, brandId: params.brandId },
    include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!ticket) throw new Error("Ticket not found");

  const body = params.body.trim();
  if (!body) throw new Error("Reply message is required");

  const agency = await getAgencySettings(fromDbBrand(params.brandId));
  const supportEmail = await resolveSupportEmail(params.brandId);
  const subject = `[${ticket.reference}] ${ticket.subject.replace(/^(\[[^\]]+\]\s*)+/g, "").replace(/^re:\s*/i, "")}`;
  const lastMessageId = ticket.messages[0]?.messageId || undefined;
  const html = wrapHtmlEmail(
    `<p>Ticket reference: <strong>${escapeHtml(ticket.reference)}</strong></p>
     <p>${escapeHtml(body).replace(/\n/g, "<br>")}</p>
     <p>If you still need help, reply to this email and keep the ticket reference in the subject.</p>`,
    agency.companyName || "Book to Roam"
  ).replace(
    "Please do not reply directly to this email.",
    `Reply to this email to reopen ticket ${ticket.reference}.`
  );

  const sent = await sendEmail({
    to: ticket.customerEmail,
    subject,
    html,
    template: "support_ticket_reply",
    brandId: fromDbBrand(params.brandId),
    replyTo: supportEmail || undefined,
    inReplyTo: lastMessageId,
    references: lastMessageId,
  });

  if (!sent.success) {
    await prisma.supportTicketMessage.create({
      data: {
        ticketId: ticket.id,
        direction: "OUTBOUND",
        fromEmail: supportEmail || "support",
        toEmail: ticket.customerEmail,
        subject,
        bodyText: body,
        sentById: params.userId,
        emailError: sent.error || "Email failed",
      },
    });
    throw new Error(sent.error || "Could not send the reply email");
  }

  let whatsapp: { success: boolean; skipped?: boolean; error?: string; customerId?: string | null } = {
    success: false,
    skipped: true,
    error: "WhatsApp was not attempted",
  };
  try {
    whatsapp = await sendSupportTicketReplyWhatsApp({
      brandId: params.brandId,
      customerName: ticket.customerName,
      customerEmail: ticket.customerEmail,
      customerId: ticket.customerId,
      reference: ticket.reference,
      subject: ticket.subject,
      body,
    });
  } catch (error) {
    whatsapp = {
      success: false,
      error: error instanceof Error ? error.message : "WhatsApp send failed",
    };
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.supportTicketMessage.create({
      data: {
        ticketId: ticket.id,
        direction: "OUTBOUND",
        fromEmail: supportEmail || "support",
        toEmail: ticket.customerEmail,
        subject,
        bodyText: body,
        sentById: params.userId,
      },
    });
    await tx.supportTicketEvent.create({
      data: {
        ticketId: ticket.id,
        userId: params.userId,
        action: "REPLIED",
        details: {
          to: ticket.customerEmail,
          whatsapp: whatsapp.success ? "sent" : whatsapp.skipped ? "skipped" : "failed",
          whatsappError: whatsapp.success ? undefined : whatsapp.error,
        },
      },
    });
    await tx.supportTicketEvent.create({
      data: {
        ticketId: ticket.id,
        userId: params.userId,
        action: "CLOSED",
        details: { reason: "Reply sent to customer" },
      },
    });
    return tx.supportTicket.update({
      where: { id: ticket.id },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
        lastMessageAt: new Date(),
        assignedToId: ticket.assignedToId || params.userId,
        customerId: ticket.customerId || whatsapp.customerId || undefined,
      },
    });
  });

  return { ...updated, whatsapp };
}
