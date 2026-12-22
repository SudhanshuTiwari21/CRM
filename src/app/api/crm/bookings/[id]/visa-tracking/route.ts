import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { logActivity } from "@/lib/services/activity.service";
import { generateBookingDocuments } from "@/lib/services/document.service";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { getActiveDbBrand } from "@/lib/brand-context";
import { visaTrackingUpdateData } from "@/lib/visa-tracking";
import {
  sendVisaCaseUpdateWhatsApp,
  shouldSendVisaCaseWhatsApp,
} from "@/lib/services/whatsapp-notify.service";
import { z } from "zod";

const schema = z.object({
  trackingEnabled: z.boolean().optional(),
  caseStatus: z.string().optional(),
  trackingNumber: z.string().optional(),
  trackingUrl: z.string().optional(),
  trackingNote: z.string().optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("bookings", "edit");
    const { id } = await params;
    const input = schema.parse(await request.json());

    const booking = await prisma.booking.findFirst({
      where: { id, brandId: await getActiveDbBrand() },
      include: { visaBooking: true },
    });
    if (!booking) return jsonError("Booking not found", 404);
    if (!booking.visaBooking) return jsonError("Not a visa booking", 400);

    const previous = {
      trackingEnabled: booking.visaBooking.trackingEnabled,
      caseStatus: booking.visaBooking.caseStatus,
    };
    const next = visaTrackingUpdateData(booking.visaBooking, input);
    const visa = await prisma.visaBooking.update({
      where: { bookingId: id },
      data: next,
    });

    await logActivity({
      bookingId: id,
      userId: session.user.id,
      action: "VISA_TRACKING_UPDATED",
      details: {
        trackingEnabled: visa.trackingEnabled,
        caseStatus: visa.caseStatus,
        trackingNumber: visa.trackingNumber,
      },
    });

    try {
      await generateBookingDocuments(id, session.user.id);
    } catch {
      // Tracking is saved even if voucher regeneration fails.
    }

    if (shouldSendVisaCaseWhatsApp(previous, visa)) {
      try {
        await sendVisaCaseUpdateWhatsApp(id);
      } catch (error) {
        console.error("Visa case WhatsApp failed", booking.publicRef, error);
      }
    }

    return jsonOk({
      trackingEnabled: visa.trackingEnabled,
      caseStatus: visa.caseStatus,
      trackingNumber: visa.trackingNumber,
      trackingUrl: visa.trackingUrl,
      trackingUpdatedAt: visa.trackingUpdatedAt,
      trackingHistory: visa.trackingHistory,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
