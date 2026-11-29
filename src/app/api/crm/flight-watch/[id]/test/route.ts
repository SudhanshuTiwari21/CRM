import { auth } from "@/lib/auth";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { sendFlightWatchTestEvent } from "@/lib/services/flight-watch.service";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  try {
    const session = await auth();
    if (!session?.user) return jsonError("Unauthorized", 401);

    const { id } = await params;
    const result = await sendFlightWatchTestEvent(id);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
