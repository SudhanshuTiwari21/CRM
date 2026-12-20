import { requirePermission } from "@/lib/auth";
import { getLeadFollowUpSummary } from "@/lib/services/lead.service";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requirePermission("leads", "view");

    const summary = await getLeadFollowUpSummary();
    return jsonOk(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
