import { requirePermission } from "@/lib/auth";
import { bookingCancelSchema } from "@/lib/validators/booking-cancel";
import { createCancellationRequest } from "@/lib/services/cancellation-request.service";
import { handleApiError, jsonOk } from "@/lib/api-utils";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("bookings", "edit");
    const { id } = await params;
    const body = await request.json();
    const input = bookingCancelSchema.parse(body);
    const cancellation = await createCancellationRequest(id, input, session.user.id);
    return jsonOk(cancellation);
  } catch (error) {
    return handleApiError(error);
  }
}
