export const runtime = "nodejs";

import { requirePermission } from "@/lib/auth";
import { getActiveDbBrand } from "@/lib/brand-context";
import { handleApiError, jsonOk } from "@/lib/api-utils";
import { syncSupportInbox } from "@/lib/services/support-inbox.service";

export async function POST() {
  try {
    await requirePermission("support", "view");
    const result = await syncSupportInbox(await getActiveDbBrand());
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
