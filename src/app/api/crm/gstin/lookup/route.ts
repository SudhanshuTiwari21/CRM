import { requireAnyPermission } from "@/lib/auth";
import { lookupGstin } from "@/lib/gstin-lookup";
import { gstinLookupSchema } from "@/lib/validators/customer";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";

export async function POST(request: Request) {
  try {
    await requireAnyPermission([{"module":"customers","action":"create"},{"module":"customers","action":"edit"},{"module":"settings","action":"edit"}]);

    const body = await request.json();
    const { gstin } = gstinLookupSchema.parse(body);
    const result = await lookupGstin(gstin);

    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
