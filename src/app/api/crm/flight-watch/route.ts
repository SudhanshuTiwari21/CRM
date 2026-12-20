import { requirePermission } from "@/lib/auth";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { createFlightWatchSchema } from "@/lib/validators/flight-watch";
import {
  createFlightWatchBooking,
  listFlightWatchBookings,
} from "@/lib/services/flight-watch.service";

export async function GET() {
  try {
    await requirePermission("flightTracking", "view");

    const bookings = await listFlightWatchBookings();
    return jsonOk(bookings);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission("flightTracking", "create");

    const body = await request.json();
    const input = createFlightWatchSchema.parse(body);
    const result = await createFlightWatchBooking(input, session.user.id);

    return jsonOk(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
