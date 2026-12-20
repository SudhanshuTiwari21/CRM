import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { logActivity } from "@/lib/services/activity.service";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { z } from "zod";
import { getActiveDbBrand } from "@/lib/brand-context";

const schema = z.object({
  specialAssistanceUpdatedToAirline: z.boolean(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("bookings", "edit");

    const { id } = await params;
    const { specialAssistanceUpdatedToAirline } = schema.parse(await request.json());

    const booking = await prisma.booking.findFirst({
      where: { id, brandId: await getActiveDbBrand() },
      include: { flightBooking: true },
    });
    if (!booking) return jsonError("Booking not found", 404);
    if (!booking.flightBooking) return jsonError("Not a flight booking", 400);

    await prisma.flightBooking.update({
      where: { bookingId: id },
      data: { specialAssistanceUpdatedToAirline },
    });

    await logActivity({
      bookingId: id,
      userId: session.user.id,
      action: "SPECIAL_ASSISTANCE_STATUS_UPDATED",
      details: { specialAssistanceUpdatedToAirline },
    });

    return jsonOk({ specialAssistanceUpdatedToAirline });
  } catch (error) {
    return handleApiError(error);
  }
}
