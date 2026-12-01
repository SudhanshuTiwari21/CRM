import { auth } from "@/lib/auth";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { dmcProfileSchema } from "@/lib/validators/dmc";
import {
  createDmcProfile,
  listDmcCountryTabs,
  listDmcProfiles,
} from "@/lib/services/dmc.service";

export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) return jsonError("Unauthorized", 401);

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || undefined;
    const countryCode = searchParams.get("countryCode") || undefined;
    const countryName = searchParams.get("countryName") || undefined;
    const tabsOnly = searchParams.get("tabs") === "1";

    if (tabsOnly) {
      const tabs = await listDmcCountryTabs();
      return jsonOk({ tabs });
    }

    const dmcs = await listDmcProfiles({ search, countryCode, countryName });
    const tabs = await listDmcCountryTabs();
    return jsonOk({ dmcs, tabs });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) return jsonError("Unauthorized", 401);

    const body = await request.json();
    const input = dmcProfileSchema.parse(body);
    const dmc = await createDmcProfile(input);
    return jsonOk(dmc, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
