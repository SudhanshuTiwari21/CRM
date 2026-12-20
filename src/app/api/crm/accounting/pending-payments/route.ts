import { requireAnyPermission } from "@/lib/auth";
import { getPendingPayments } from "@/lib/services/pending-payments.service";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requireAnyPermission([{"module":"accounting","action":"view"},{"module":"payments","action":"view"}]);

    const report = await getPendingPayments();
    return jsonOk(report);
  } catch (error) {
    return handleApiError(error);
  }
}
