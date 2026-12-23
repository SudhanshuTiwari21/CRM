import { requirePermission } from "@/lib/auth";
import { sendItineraryWithPnr } from "@/lib/services/booking.service";
import { sendItinerarySchema } from "@/lib/validators/booking";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("bookings", "edit");

    const { id } = await params;
    const body = await request.json();
    const { pnr, secondaryPnr, ticketNumbers } = sendItinerarySchema.parse(body);

    const notifications = await sendItineraryWithPnr(id, pnr, session.user.id, secondaryPnr, ticketNumbers);
    return jsonOk({ success: true, whatsapp: notifications.whatsapp });
  } catch (error) {
    return handleApiError(error);
  }
}
