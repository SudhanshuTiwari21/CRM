import { requireAnyPermission } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/api-utils";
import { searchCities } from "@/lib/services/city-search.service";

export async function GET(request: Request) {
  try {
    await requireAnyPermission([
      { module: "bookings", action: "view" },
      { module: "bookings", action: "create" },
      { module: "hotels", action: "view" },
      { module: "leads", action: "view" },
      { module: "activities", action: "view" },
    ]);

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    if (q.length < 2) return jsonOk({ cities: [] });

    const cities = await searchCities(q);
    return jsonOk({ cities });
  } catch (error) {
    return handleApiError(error);
  }
}
