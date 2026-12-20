import { requirePermission } from "@/lib/auth";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { sendFlightWatchTestEvent } from "@/lib/services/flight-watch.service";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  try {
    await requirePermission("flightTracking", "edit");

    const { id } = await params;
    const result = await sendFlightWatchTestEvent(id);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
