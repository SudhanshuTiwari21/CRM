import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { getInviteByToken, submitInviteBid } from "@/lib/services/marketplace.service";
import { z } from "zod";

type Params = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const { token } = await params;
    const resolved = await getInviteByToken(token);
    if (!resolved?.invite) return jsonError("Invite not found", 404);

    const { invite } = resolved;
    const listing = invite.listing;
    return jsonOk({
      expired: "expired" in resolved ? resolved.expired : false,
      closed: "closed" in resolved ? resolved.closed : false,
      invite: {
        email: invite.email,
        dmcName: invite.dmcProfile?.name || null,
        salesPerson: invite.dmcProfile?.salesPerson || null,
      },
      listing: {
        publicRef: listing.publicRef,
        title: listing.title,
        destinations: listing.destinations,
        countries: listing.countries,
        travelDate: listing.travelDate,
        returnDate: listing.returnDate,
        adultCount: listing.adultCount,
        childCount: listing.childCount,
        infantCount: listing.infantCount,
        durationDays: listing.durationDays,
        currency: listing.currency,
        requirement: listing.requirement,
        status: listing.status,
        closesAt: listing.closesAt,
      },
      existingBid: invite.bids[0]
        ? {
            amount: Number(invite.bids[0].amount),
            currency: invite.bids[0].currency,
            message: invite.bids[0].message,
            inclusions: invite.bids[0].inclusions,
            contactName: invite.bids[0].contactName,
            contactPhone: invite.bids[0].contactPhone,
            companyName: invite.bids[0].companyName,
          }
        : null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

const bidSchema = z.object({
  amount: z.coerce.number().positive(),
  currency: z.string().optional(),
  message: z.string().optional(),
  inclusions: z.string().optional(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  companyName: z.string().optional(),
});

export async function POST(request: Request, { params }: Params) {
  try {
    const { token } = await params;
    const body = bidSchema.parse(await request.json());
    const bid = await submitInviteBid({ token, ...body });
    return jsonOk({
      id: bid.id,
      amount: Number(bid.amount),
      currency: bid.currency,
      status: bid.status,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
