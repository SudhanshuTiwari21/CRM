import { requirePermission } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/api-utils";
import { listCancellationRequests } from "@/lib/services/cancellation-request.service";
import type { CancellationCategory, CancellationRequestStage } from "@prisma/client";

export async function GET(request: Request) {
  try {
    await requirePermission("cancellations", "view");
    const { searchParams } = new URL(request.url);
    const stageParam = searchParams.get("stage") || "OPEN";
    const category = searchParams.get("category") as CancellationCategory | null;
    const result = await listCancellationRequests({
      page: parseInt(searchParams.get("page") || "1", 10),
      stage: stageParam as CancellationRequestStage | "OPEN" | "ALL",
      category: category === "B2B" || category === "B2C" ? category : undefined,
      search: searchParams.get("search") || "",
    });
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
