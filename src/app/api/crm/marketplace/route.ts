import { requirePermission } from "@/lib/auth";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { listCrmMarketplaceListings } from "@/lib/services/marketplace.service";

export async function GET(request: Request) {
  try {
    await requirePermission("dmcs", "view");

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") as "OPEN" | "CLOSED" | "AWARDED" | null;
    const search = searchParams.get("search") || undefined;
    const listings = await listCrmMarketplaceListings({
      status: status || undefined,
      search,
    });
    return jsonOk({ listings });
  } catch (error) {
    return handleApiError(error);
  }
}
