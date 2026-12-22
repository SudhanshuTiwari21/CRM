import { format } from "date-fns";
import type { CrmBrand } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fromDbBrand, getAgencySettings } from "@/lib/brand-context";
import { sendEmail, wrapHtmlEmail } from "@/lib/mailer";
import { matchDestinationCountries } from "@/lib/destination-country-match";
import { parseNexusItinerary } from "@/lib/trip-plan-itinerary";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function detailRow(label: string, value: string) {
  if (!value.trim() || value === "—") return "";
  return `<tr>
    <td style="padding:8px 0;color:#6b7280;font-size:13px;width:38%;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="padding:8px 0;color:#111827;font-size:14px;font-weight:600;">${escapeHtml(value)}</td>
  </tr>`;
}

async function findDmcsForCountryCodes(brandId: CrmBrand, codes: string[]) {
  if (!codes.length) return [];
  const dmcs = await prisma.dmcProfile.findMany({
    where: {
      brandId,
      active: true,
      OR: codes.map((code) => ({ countryCodes: { has: code } })),
    },
    orderBy: { name: "asc" },
  });
  return dmcs;
}

function recipientList(dmc: {
  operationsEmail: string;
  emails: string[];
}): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of [dmc.operationsEmail, ...dmc.emails]) {
    const email = e?.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

function buildDmcOutreachHtml(params: {
  companyName: string;
  companyPhone?: string | null;
  companyEmail?: string | null;
  dmcName: string;
  salesPerson?: string | null;
  kind: "lead" | "proposal";
  queryRef?: string | null;
  guestName: string;
  destinations: string;
  travelDate?: Date | null;
  returnDate?: Date | null;
  adults?: number | null;
  children?: number | null;
  infants?: number | null;
  requirement?: string | null;
  proposalTitle?: string | null;
  durationDays?: number | null;
  matchedCountries: string;
  bidUrl?: string | null;
}) {
  const greeting = params.salesPerson?.trim()
    ? `Dear ${escapeHtml(params.salesPerson.trim())},`
    : `Dear ${escapeHtml(params.dmcName)} team,`;

  const intro =
    params.kind === "proposal"
      ? `We are preparing a travel proposal for one of our clients and would value your support for the destinations below. If you are interested, bid on this proposal using the private link below. This link is only for your team.`
      : `We have received a new travel enquiry that matches destinations you cover. We would like to hear from you with availability, suggested itinerary options, and your best partner rates.`;

  const bidCta =
    params.kind === "proposal" && params.bidUrl
      ? `<div style="margin:20px 0;text-align:center;">
          <a href="${escapeHtml(params.bidUrl)}" style="display:inline-block;background:#1e3a8a;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:14px;">
            If you are interested — bid on this proposal
          </a>
          <p style="margin:10px 0 0;font-size:12px;color:#6b7280;">This private link is for your team only.</p>
        </div>`
      : "";

  const pax = [
    params.adults != null ? `${params.adults} adult${params.adults === 1 ? "" : "s"}` : null,
    params.children != null && params.children > 0
      ? `${params.children} child${params.children === 1 ? "" : "ren"}`
      : null,
    params.infants != null && params.infants > 0
      ? `${params.infants} infant${params.infants === 1 ? "" : "s"}`
      : null,
  ]
    .filter(Boolean)
    .join(", ");

  const travelWindow = [
    params.travelDate ? format(params.travelDate, "dd MMM yyyy") : null,
    params.returnDate ? format(params.returnDate, "dd MMM yyyy") : null,
  ]
    .filter(Boolean)
    .join(" – ");

  const body = `
    <p style="margin:0 0 12px;font-size:15px;line-height:1.55;color:#111827;">${greeting}</p>
    <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#374151;">${intro}</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;margin:8px 0 16px;">
      ${detailRow("Reference", params.queryRef || "—")}
      ${detailRow("Client", params.guestName)}
      ${detailRow("Destinations", params.destinations)}
      ${detailRow("Matched markets", params.matchedCountries)}
      ${detailRow("Travel dates", travelWindow || "To be confirmed")}
      ${detailRow("Passengers", pax || "—")}
      ${detailRow("Duration", params.durationDays != null ? `${params.durationDays} day(s)` : "—")}
      ${params.kind === "proposal" ? detailRow("Proposal", params.proposalTitle || "Trip proposal") : ""}
      ${detailRow("Requirements", params.requirement || "—")}
    </table>
    ${bidCta}
    <p style="margin:0 0 12px;font-size:15px;line-height:1.55;color:#374151;">
      We look forward to your reply and a long-term partnership on this and future requests.
    </p>
    <p style="margin:0;font-size:14px;line-height:1.55;color:#111827;">
      Warm regards,<br/>
      <strong>${escapeHtml(params.companyName)}</strong><br/>
      ${params.companyPhone ? `Tel: ${escapeHtml(params.companyPhone)}<br/>` : ""}
      ${params.companyEmail ? escapeHtml(params.companyEmail) : ""}
    </p>
  `;

  return wrapHtmlEmail(body, params.companyName);
}

export type DmcNotifyResult = {
  matchedCountries: { code: string; name: string }[];
  dmcCount: number;
  emailed: string[];
  skippedReason?: string;
  errors: string[];
};

async function notifyDmcs(params: {
  kind: "lead" | "proposal";
  brandId: CrmBrand;
  destinationsText?: string | null;
  cities?: string[] | null;
  queryRef?: string | null;
  guestName: string;
  travelDate?: Date | null;
  returnDate?: Date | null;
  adults?: number | null;
  children?: number | null;
  infants?: number | null;
  requirement?: string | null;
  proposalTitle?: string | null;
  durationDays?: number | null;
  leadId?: string;
  tripPlanId?: string;
}): Promise<DmcNotifyResult> {
  const matched = matchDestinationCountries({
    destinationsText: params.destinationsText,
    cities: params.cities,
  });

  if (!matched.length) {
    return {
      matchedCountries: [],
      dmcCount: 0,
      emailed: [],
      skippedReason: "No destination countries could be resolved",
      errors: [],
    };
  }

  const dmcs = await findDmcsForCountryCodes(
    params.brandId,
    matched.map((m) => m.code)
  );
  if (!dmcs.length) {
    return {
      matchedCountries: matched.map((m) => ({ code: m.code, name: m.name })),
      dmcCount: 0,
      emailed: [],
      skippedReason: `No active DMCs for ${matched.map((m) => m.name).join(", ")}`,
      errors: [],
    };
  }

  const brandId = fromDbBrand(params.brandId);
  const agency = await getAgencySettings(brandId);
  const companyName = agency?.companyName || "Book to Roam";
  const matchedLabel = matched.map((m) => m.name).join(", ");
  const destinationsLabel = params.destinationsText?.trim() || matchedLabel;

  let listingId: string | null = null;
  if (params.kind === "proposal" && params.tripPlanId) {
    const { ensureMarketplaceListingForTripPlan } = await import(
      "@/lib/services/marketplace.service"
    );
    const listing = await ensureMarketplaceListingForTripPlan(params.tripPlanId);
    listingId = listing.id;
  }

  const emailed: string[] = [];
  const errors: string[] = [];

  for (const dmc of dmcs) {
    const recipients = recipientList(dmc);
    if (!recipients.length) {
      errors.push(`${dmc.name}: no email`);
      continue;
    }

    const subject =
      params.kind === "proposal"
        ? `${companyName}: Bid on proposal — ${destinationsLabel}${params.queryRef ? ` (${params.queryRef})` : ""}`
        : `${companyName}: New enquiry — would like to hear from you (${destinationsLabel})`;

    for (const to of recipients) {
      let bidUrl: string | null = null;
      if (listingId) {
        try {
          const { upsertMarketplaceInvite } = await import(
            "@/lib/services/marketplace.service"
          );
          const invite = await upsertMarketplaceInvite({
            listingId,
            email: to,
            dmcProfileId: dmc.id,
          });
          bidUrl = invite.bidUrl;
        } catch (error) {
          errors.push(
            `${dmc.name} invite: ${error instanceof Error ? error.message : "failed"}`
          );
        }
      }

      const html = buildDmcOutreachHtml({
        companyName,
        companyPhone: agency?.phone,
        companyEmail: agency?.email,
        dmcName: dmc.name,
        salesPerson: dmc.salesPerson,
        kind: params.kind,
        queryRef: params.queryRef,
        guestName: params.guestName,
        destinations: destinationsLabel,
        travelDate: params.travelDate,
        returnDate: params.returnDate,
        adults: params.adults,
        children: params.children,
        infants: params.infants,
        requirement: params.requirement,
        proposalTitle: params.proposalTitle,
        durationDays: params.durationDays,
        matchedCountries: matchedLabel,
        bidUrl,
      });

      const result = await sendEmail({
        to,
        subject,
        html,
        template: params.kind === "proposal" ? "dmc_proposal_outreach" : "dmc_lead_outreach",
        brandId,
      });
      if (result.success) emailed.push(`${dmc.name} <${to}>`);
      else errors.push(`${dmc.name} <${to}>: ${result.error || "send failed"}`);
    }
  }

  if (params.leadId && emailed.length) {
    try {
      await prisma.leadNote.create({
        data: {
          leadId: params.leadId,
          type: "NOTE",
          body: `DMC outreach (${params.kind}): emailed ${emailed.length} recipient(s) for ${matchedLabel}${listingId ? ` · marketplace listing created` : ""}. ${emailed.join("; ")}`,
        },
      });
    } catch {
      // non-fatal
    }
  }

  return {
    matchedCountries: matched.map((m) => ({ code: m.code, name: m.name })),
    dmcCount: dmcs.length,
    emailed,
    errors,
  };
}

/** Fire-and-log friendly wrapper — never throws to caller. */
export async function notifyDmcsForLead(leadId: string): Promise<DmcNotifyResult> {
  try {
    const lead = await prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) {
      return {
        matchedCountries: [],
        dmcCount: 0,
        emailed: [],
        skippedReason: "Lead not found",
        errors: [],
      };
    }
    if (!lead.destinations?.trim()) {
      return {
        matchedCountries: [],
        dmcCount: 0,
        emailed: [],
        skippedReason: "Lead has no destinations",
        errors: [],
      };
    }

    return await notifyDmcs({
      kind: "lead",
      brandId: lead.brandId,
      destinationsText: lead.destinations,
      queryRef: lead.queryRef,
      guestName: lead.name,
      travelDate: lead.travelDate,
      returnDate: lead.returnDate,
      adults: lead.adultCount,
      children: lead.childCount,
      infants: lead.infantCount,
      requirement: lead.requirement,
      leadId: lead.id,
    });
  } catch (error) {
    return {
      matchedCountries: [],
      dmcCount: 0,
      emailed: [],
      errors: [error instanceof Error ? error.message : "Unknown error"],
    };
  }
}

export async function notifyDmcsForTripPlan(
  tripPlanId: string
): Promise<DmcNotifyResult> {
  try {
    const plan = await prisma.tripPlan.findUnique({
      where: { id: tripPlanId },
      include: { lead: true },
    });
    if (!plan) {
      return {
        matchedCountries: [],
        dmcCount: 0,
        emailed: [],
        skippedReason: "Trip plan not found",
        errors: [],
      };
    }

    const nexus = parseNexusItinerary(plan.itineraryJson, plan.destinations);
    const cities = nexus.destinations.map((d) => d.city).filter(Boolean);
    const destinationsText =
      plan.destinations?.trim() ||
      cities.join(", ") ||
      plan.lead.destinations ||
      "";

    if (!destinationsText && !cities.length) {
      return {
        matchedCountries: [],
        dmcCount: 0,
        emailed: [],
        skippedReason: "No destinations on proposal",
        errors: [],
      };
    }

    return await notifyDmcs({
      kind: "proposal",
      brandId: plan.brandId,
      destinationsText,
      cities,
      queryRef: plan.lead.queryRef,
      guestName: plan.lead.name,
      travelDate: plan.travelDate || plan.lead.travelDate,
      returnDate: plan.returnDate || plan.lead.returnDate,
      adults: plan.adultCount ?? plan.lead.adultCount,
      children: plan.childCount ?? plan.lead.childCount,
      infants: plan.infantCount ?? plan.lead.infantCount,
      requirement: plan.lead.requirement,
      proposalTitle: plan.title,
      durationDays: plan.durationDays,
      leadId: plan.leadId,
      tripPlanId: plan.id,
    });
  } catch (error) {
    return {
      matchedCountries: [],
      dmcCount: 0,
      emailed: [],
      errors: [error instanceof Error ? error.message : "Unknown error"],
    };
  }
}
