import { requirePermission } from "@/lib/auth";
import { confirmBookingPnr } from "@/lib/services/booking.service";
import { confirmPnrSchema } from "@/lib/validators/booking";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { getWhatsAppConfig } from "@/lib/whatsapp-config";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("bookings", "edit");

    const { id } = await params;
    const body = await request.json();
    const { pnr, supplierRef, secondaryPnr, ticketNumbers } = confirmPnrSchema.parse(body);

    const booking = await confirmBookingPnr(id, pnr, supplierRef, session.user.id, secondaryPnr, ticketNumbers);
    const whatsapp = await getWhatsAppConfig();
    return jsonOk({
      ...booking,
      whatsappSetupRequired: !whatsapp.phoneConfigured,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
