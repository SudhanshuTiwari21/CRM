import { prisma } from "@/lib/db";
import { getActiveDbBrand } from "@/lib/brand-context";
import { matchDestinationCountries } from "@/lib/destination-country-match";
import { parseNexusItinerary } from "@/lib/trip-plan-itinerary";
import { allocateListingRef, newInviteToken } from "@/lib/marketplace/crypto";
import { marketplaceBidInviteUrl } from "@/lib/marketplace/app-url";

const INVITE_DAYS = 21;

function inviteExpiry() {
  return new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);
}

async function uniqueListingRef() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const publicRef = allocateListingRef();
    const existing = await prisma.marketplaceListing.findUnique({
      where: { publicRef },
      select: { id: true },
    });
    if (!existing) return publicRef;
  }
  throw new Error("Could not allocate a marketplace reference");
}

export async function ensureMarketplaceListingForTripPlan(tripPlanId: string) {
  const existing = await prisma.marketplaceListing.findUnique({
    where: { tripPlanId },
  });
  if (existing) return existing;

  const plan = await prisma.tripPlan.findUnique({
    where: { id: tripPlanId },
    include: { lead: true, items: true },
  });
  if (!plan) throw new Error("Trip plan not found");

  const nexus = parseNexusItinerary(plan.itineraryJson, plan.destinations);
  const cities = nexus.destinations.map((d) => d.city).filter(Boolean);
  const destinationsText =
    plan.destinations?.trim() || cities.join(", ") || plan.lead.destinations || "";
  const matched = matchDestinationCountries({
    destinationsText,
    cities,
  });

  return prisma.marketplaceListing.create({
    data: {
      publicRef: await uniqueListingRef(),
      brandId: plan.brandId,
      tripPlanId: plan.id,
      leadId: plan.leadId,
      title: plan.title,
      destinations: destinationsText || null,
      countries: matched.map((m) => m.name),
      countryCodes: matched.map((m) => m.code),
      travelDate: plan.travelDate || plan.lead.travelDate,
      returnDate: plan.returnDate || plan.lead.returnDate,
      adultCount: plan.adultCount ?? plan.lead.adultCount,
      childCount: plan.childCount ?? plan.lead.childCount,
      infantCount: plan.infantCount ?? plan.lead.infantCount,
      durationDays: plan.durationDays,
      currency: plan.currency || "INR",
      requirement: plan.lead.requirement,
      isPublic: false,
      status: "OPEN",
      closesAt: inviteExpiry(),
      summary: {
        queryRef: plan.lead.queryRef,
        leavingFrom: plan.leavingFrom,
        itemCount: plan.items.length,
        destinations: cities,
      },
    },
  });
}

/** Create or refresh invite for a DMC email on a listing; returns bid URL. */
export async function upsertMarketplaceInvite(params: {
  listingId: string;
  email: string;
  dmcProfileId?: string | null;
}) {
  const email = params.email.trim().toLowerCase();
  const existing = await prisma.marketplaceInvite.findUnique({
    where: {
      listingId_email: { listingId: params.listingId, email },
    },
  });

  const keepToken = Boolean(existing && existing.expiresAt.getTime() > Date.now());
  const token = keepToken && existing ? existing.token : newInviteToken();
  const expiresAt = keepToken && existing ? existing.expiresAt : inviteExpiry();

  const invite = await prisma.marketplaceInvite.upsert({
    where: {
      listingId_email: { listingId: params.listingId, email },
    },
    create: {
      listingId: params.listingId,
      email,
      dmcProfileId: params.dmcProfileId || null,
      token,
      expiresAt,
      lastSentAt: new Date(),
    },
    update: {
      token,
      expiresAt,
      lastSentAt: new Date(),
      dmcProfileId: params.dmcProfileId || undefined,
    },
  });

  return {
    invite,
    bidUrl: marketplaceBidInviteUrl(invite.token),
  };
}

export async function getInviteByToken(token: string) {
  const invite = await prisma.marketplaceInvite.findUnique({
    where: { token },
    include: {
      listing: true,
      dmcProfile: { select: { id: true, name: true, salesPerson: true } },
      bids: {
        where: { status: "SUBMITTED" },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });
  if (!invite) return null;
  const expired = invite.expiresAt.getTime() < Date.now();
  const closed =
    invite.listing.status !== "OPEN" ||
    Boolean(invite.listing.closesAt && invite.listing.closesAt.getTime() < Date.now());
  return { invite, expired, closed };
}

export async function submitInviteBid(params: {
  token: string;
  amount: number;
  currency?: string;
  message?: string;
  inclusions?: string;
  contactName?: string;
  contactPhone?: string;
  companyName?: string;
}) {
  const resolved = await getInviteByToken(params.token);
  if (!resolved?.invite) throw new Error("Invalid or expired invite link");
  if (resolved.expired) throw new Error("This invite link has expired");
  if (resolved.closed) throw new Error("Bidding is closed for this proposal");

  const { invite } = resolved;
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error("Enter a valid bid amount");
  }

  const companyName =
    params.companyName?.trim() ||
    invite.dmcProfile?.name ||
    invite.email.split("@")[0] ||
    "DMC Partner";

  const existing = invite.bids[0];
  if (existing) {
    return prisma.marketplaceBid.update({
      where: { id: existing.id },
      data: {
        amount: params.amount,
        currency: params.currency || invite.listing.currency || "INR",
        message: params.message?.trim() || null,
        inclusions: params.inclusions?.trim() || null,
        contactName: params.contactName?.trim() || invite.dmcProfile?.salesPerson || null,
        contactPhone: params.contactPhone?.trim() || null,
        companyName,
        status: "SUBMITTED",
      },
    });
  }

  return prisma.marketplaceBid.create({
    data: {
      listingId: invite.listingId,
      inviteId: invite.id,
      dmcProfileId: invite.dmcProfileId,
      companyName,
      contactName: params.contactName?.trim() || invite.dmcProfile?.salesPerson || null,
      contactEmail: invite.email,
      contactPhone: params.contactPhone?.trim() || null,
      amount: params.amount,
      currency: params.currency || invite.listing.currency || "INR",
      message: params.message?.trim() || null,
      inclusions: params.inclusions?.trim() || null,
      status: "SUBMITTED",
    },
  });
}

export async function listCrmMarketplaceListings(params?: {
  status?: "OPEN" | "CLOSED" | "AWARDED";
  search?: string;
}) {
  const brandId = await getActiveDbBrand();
  return prisma.marketplaceListing.findMany({
    where: {
      brandId,
      ...(params?.status ? { status: params.status } : {}),
      ...(params?.search?.trim()
        ? {
            OR: [
              { title: { contains: params.search.trim(), mode: "insensitive" } },
              { publicRef: { contains: params.search.trim(), mode: "insensitive" } },
              { destinations: { contains: params.search.trim(), mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      _count: { select: { bids: true, invites: true } },
      tripPlan: { select: { id: true, version: true, leadId: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getCrmMarketplaceListing(id: string) {
  const brandId = await getActiveDbBrand();
  return prisma.marketplaceListing.findFirst({
    where: { id, brandId },
    include: {
      bids: { orderBy: { createdAt: "desc" } },
      invites: {
        include: { dmcProfile: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      },
      tripPlan: {
        select: {
          id: true,
          version: true,
          title: true,
          leadId: true,
          lead: { select: { queryRef: true, name: true } },
        },
      },
    },
  });
}

/** Public marketplace browse is not part of private DMC bidding. */
export async function listPublicListingsForCountries(_countryCodes: string[]) {
  return [];
}

export async function getPublicListingForAccount(
  _listingId: string,
  _countryCodes: string[]
) {
  return null;
}

export async function submitAccountBid(_params: {
  listingId: string;
  accountId: string;
  amount: number;
  currency?: string;
  message?: string;
  inclusions?: string;
}) {
  throw new Error("Use the private bid link from your email");
}
