import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { prisma } from "@/lib/db";
import { fromDbBrand } from "@/lib/brand-context";
import { getSmtpConfig } from "@/lib/smtp-config";
import type { CrmBrand } from "@prisma/client";
import { extractEmailAddress } from "@/lib/support-ticket-ref";
import { brandSupportAddresses, ingestSupportEmail, resolveSupportEmail } from "@/lib/services/support-ticket.service";

function imapHost(smtpHost: string) {
  if (smtpHost.startsWith("smtp.")) return `imap.${smtpHost.slice(5)}`;
  if (smtpHost.includes("gmail.com")) return "imap.gmail.com";
  return smtpHost.replace(/^smtp\./, "imap.");
}

function addressList(value: unknown) {
  if (!value) return [];
  const list = Array.isArray(value) ? value : [value];
  return list
    .flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const record = item as { address?: string; value?: Array<{ address?: string }> };
      if (record.address) return [record.address];
      return (record.value || []).map((entry) => entry.address || "");
    })
    .map((address) => extractEmailAddress(address))
    .filter(Boolean);
}

export async function syncSupportInbox(brandId: CrmBrand) {
  const smtp = await getSmtpConfig(fromDbBrand(brandId));
  const supportEmail = await resolveSupportEmail(brandId);
  if (!smtp.configured || !supportEmail) {
    const message = "Support inbox is not configured. Set the brand support email and SMTP mailbox.";
    await prisma.supportMailboxState.upsert({
      where: { brandId },
      update: { lastError: message, lastSyncedAt: new Date() },
      create: { brandId, lastError: message, lastSyncedAt: new Date() },
    });
    return { synced: false, imported: 0, error: message };
  }

  const state = await prisma.supportMailboxState.findUnique({ where: { brandId } });
  const client = new ImapFlow({
    host: imapHost(smtp.host),
    port: 993,
    secure: true,
    auth: { user: smtp.user, pass: smtp.pass },
    logger: false,
  });

  let imported = 0;
  let maxUid = state?.lastUid || 0;
  let primed = false;

  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const mailbox = client.mailbox;
      const latestUid = mailbox && typeof mailbox === "object" && "uidNext" in mailbox
        ? Math.max(0, Number(mailbox.uidNext || 1) - 1)
        : 0;

      // First successful sync records the current mailbox position so older mail is not turned into tickets.
      if (!state?.lastUid) {
        maxUid = latestUid;
        primed = true;
      } else {
        const query = { uid: `${state.lastUid + 1}:*` };
        const ownAddresses = await brandSupportAddresses(brandId);

        for await (const message of client.fetch(query, { uid: true, source: true, envelope: true })) {
          if (!message.uid || !message.source) continue;
          if (message.uid <= state.lastUid) continue;
          maxUid = Math.max(maxUid, message.uid);
          const parsed = await simpleParser(message.source);
          const recipients = [
            ...addressList(parsed.to),
            ...addressList(parsed.cc),
            extractEmailAddress(parsed.headers.get("delivered-to")?.toString()),
          ];
          const addressedToSupport =
            recipients.includes(supportEmail) ||
            recipients.some((recipient) => ownAddresses.includes(recipient));
          if (!addressedToSupport) continue;

          const from = parsed.from?.text || parsed.from?.value?.[0]?.address || "";
          const result = await ingestSupportEmail(brandId, {
            from,
            to: supportEmail,
            subject: parsed.subject,
            text: parsed.text,
            html: typeof parsed.html === "string" ? parsed.html : null,
            messageId: parsed.messageId,
            inReplyTo: parsed.inReplyTo,
            references: Array.isArray(parsed.references) ? parsed.references.join(" ") : parsed.references,
          });
          if (!result.skipped) imported += 1;
        }
      }
    } finally {
      lock.release();
    }

    await client.logout();
    if (primed) {
      await prisma.supportMailboxState.upsert({
        where: { brandId },
        update: { lastUid: maxUid || null, lastSyncedAt: new Date(), lastError: null },
        create: { brandId, lastUid: maxUid || null, lastSyncedAt: new Date() },
      });
      return { synced: true, imported: 0, error: null };
    }
    await prisma.supportMailboxState.upsert({
      where: { brandId },
      update: { lastUid: maxUid || state?.lastUid || null, lastSyncedAt: new Date(), lastError: null },
      create: { brandId, lastUid: maxUid || null, lastSyncedAt: new Date() },
    });
    return { synced: true, imported, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read the support inbox";
    try {
      await client.logout();
    } catch {
      // Connection may already be closed.
    }
    await prisma.supportMailboxState.upsert({
      where: { brandId },
      update: { lastSyncedAt: new Date(), lastError: message },
      create: { brandId, lastSyncedAt: new Date(), lastError: message },
    });
    return { synced: false, imported, error: message };
  }
}

export async function syncAllSupportInboxes() {
  const brands: CrmBrand[] = ["BOOK_TO_ROAM", "TECHRECOIL"];
  const results = [];
  for (const brandId of brands) {
    results.push({ brandId, ...(await syncSupportInbox(brandId)) });
  }
  return results;
}
