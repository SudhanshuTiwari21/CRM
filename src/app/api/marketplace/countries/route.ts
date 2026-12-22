import { jsonOk, handleApiError } from "@/lib/api-utils";
import { listCountries } from "@/lib/services/countries.service";

/** Public country list for DMC registration (no CRM session required). */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || undefined;
    const result = await listCountries(search);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
