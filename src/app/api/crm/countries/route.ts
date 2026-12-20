import { requireAnyPermission } from "@/lib/auth";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { listCountries } from "@/lib/services/countries.service";

export async function GET(request: Request) {
  try {
    await requireAnyPermission([{"module":"dmcs","action":"view"},{"module":"activities","action":"view"},{"module":"leads","action":"view"}]);

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || undefined;
    const result = await listCountries(search);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
