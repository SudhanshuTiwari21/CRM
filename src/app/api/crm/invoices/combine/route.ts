import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/api-utils";
import { generateCombinedInvoice } from "@/lib/services/combined-invoice.service";

const bodySchema = z.object({
  bookingIds: z.array(z.string().min(1)).min(2, "Select at least 2 bookings"),
});

export async function POST(request: Request) {
  try {
    const session = await requirePermission("accounting", "edit");
    const body = bodySchema.parse(await request.json());
    const result = await generateCombinedInvoice(body.bookingIds, session.user.id);
    return jsonOk({
      documentId: result.document.id,
      fileName: result.document.fileName,
      invoiceNo: result.invoiceNo,
      bookingIds: result.bookingIds,
      publicRefs: result.publicRefs,
      primaryBookingId: result.primaryBookingId,
      downloadUrl: `/api/documents/${result.document.id}`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
