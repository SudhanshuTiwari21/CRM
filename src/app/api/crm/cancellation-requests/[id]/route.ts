import { requirePermission } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-utils";
import {
  getCancellationRequest,
  updateCancellationRequestStage,
} from "@/lib/services/cancellation-request.service";
import { z } from "zod";

const stageSchema = z.object({
  stage: z.enum([
    "REQUESTED",
    "SUBMITTED",
    "PROCESSING",
    "AIRLINE_REFUND_RECEIVED",
    "CHARGES_APPLIED",
    "REFUND_APPROVED",
    "REFUND_INITIATED",
    "REFUND_COMPLETED",
    "REJECTED",
  ]),
  note: z.string().optional(),
  notes: z.string().optional(),
  airlineRefund: z.coerce.number().min(0).optional(),
  supplierCharges: z.coerce.number().min(0).optional(),
  agencyCharges: z.coerce.number().min(0).optional(),
  customerRefund: z.coerce.number().min(0).optional(),
  cancellationFee: z.coerce.number().min(0).optional(),
  supplierPenalty: z.coerce.number().min(0).optional(),
  refundToCredit: z.boolean().optional(),
});

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("cancellations", "view");
    const { id } = await params;
    const request = await getCancellationRequest(id);
    if (!request) return jsonError("Cancellation request not found", 404);
    return jsonOk(request);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("bookings", "edit");
    const { id } = await params;
    const input = stageSchema.parse(await request.json());
    const updated = await updateCancellationRequestStage(id, input, session.user.id);
    return jsonOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
