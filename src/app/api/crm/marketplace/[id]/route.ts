import { requirePermission } from "@/lib/auth";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { getCrmMarketplaceListing } from "@/lib/services/marketplace.service";
import { prisma } from "@/lib/db";
import { getActiveDbBrand } from "@/lib/brand-context";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    await requirePermission("dmcs", "view");
    const { id } = await params;
    const listing = await getCrmMarketplaceListing(id);
    if (!listing) return jsonError("Not found", 404);
    return jsonOk(listing);
  } catch (error) {
    return handleApiError(error);
  }
}

const patchSchema = z.object({
  status: z.enum(["OPEN", "CLOSED", "AWARDED"]).optional(),
  isPublic: z.boolean().optional(),
  awardBidId: z.string().optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    await requirePermission("dmcs", "edit");
    const { id } = await params;
    const brandId = await getActiveDbBrand();
    const existing = await prisma.marketplaceListing.findFirst({
      where: { id, brandId },
    });
    if (!existing) return jsonError("Not found", 404);

    const body = patchSchema.parse(await request.json());

    if (body.awardBidId) {
      const bid = await prisma.marketplaceBid.findFirst({
        where: { id: body.awardBidId, listingId: id },
      });
      if (!bid) return jsonError("Bid not found", 404);
      await prisma.marketplaceBid.updateMany({
        where: { listingId: id, status: "SUBMITTED" },
        data: { status: "REJECTED" },
      });
      await prisma.marketplaceBid.update({
        where: { id: bid.id },
        data: { status: "ACCEPTED" },
      });
      const listing = await prisma.marketplaceListing.update({
        where: { id },
        data: {
          status: "AWARDED",
          awardedBidId: bid.id,
        },
      });
      return jsonOk(listing);
    }

    const listing = await prisma.marketplaceListing.update({
      where: { id },
      data: {
        status: body.status,
        isPublic: body.isPublic,
      },
    });
    return jsonOk(listing);
  } catch (error) {
    return handleApiError(error);
  }
}
