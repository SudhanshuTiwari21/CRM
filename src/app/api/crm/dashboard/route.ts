import { requirePermission } from "@/lib/auth";
import { getDashboardStats } from "@/lib/services/booking.service";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requirePermission("dashboard", "view");

    const stats = await getDashboardStats();
    return jsonOk(stats);
  } catch (error) {
    return handleApiError(error);
  }
}
