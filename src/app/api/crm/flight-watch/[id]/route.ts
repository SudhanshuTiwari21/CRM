import { auth } from "@/lib/auth";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import {
  cancelFlightWatchBooking,
  getFlightWatchBooking,
} from "@/lib/services/flight-watch.service";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const session = await auth();
    if (!session?.user) return jsonError("Unauthorized", 401);

    const { id } = await params;
    const booking = await getFlightWatchBooking(id);
    if (!booking) return jsonError("Not found", 404);

    return jsonOk(booking);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const session = await auth();
    if (!session?.user) return jsonError("Unauthorized", 401);

    const { id } = await params;
    const booking = await cancelFlightWatchBooking(id);
    return jsonOk(booking);
  } catch (error) {
    return handleApiError(error);
  }
}
