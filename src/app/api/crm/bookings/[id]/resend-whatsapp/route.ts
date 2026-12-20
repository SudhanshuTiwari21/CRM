import { requirePermission } from "@/lib/auth";
import { resendBookingWhatsApp } from "@/lib/services/booking.service";
import { handleApiError, jsonOk } from "@/lib/api-utils";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("bookings", "edit");
    const { id } = await params;
    const result = await resendBookingWhatsApp(id, session.user.id);
    return jsonOk({ success: true, whatsapp: result });
  } catch (error) {
    return handleApiError(error);
  }
}
