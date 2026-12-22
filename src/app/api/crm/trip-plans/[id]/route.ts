import { requirePermission } from "@/lib/auth";
import { updateTripPlanSchema } from "@/lib/validators/trip-plan";
import { deleteTripPlan, getTripPlanById, updateTripPlan } from "@/lib/services/trip-plan.service";
import { notifyDmcsForTripPlan } from "@/lib/services/dmc-notify.service";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("leads", "view");

    const { id } = await params;
    const plan = await getTripPlanById(id);
    return jsonOk(plan);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("leads", "edit");

    const { id } = await params;
    const body = await request.json();
    const data = updateTripPlanSchema.parse(body);
    const plan = await updateTripPlan(id, data, session.user.id);
    if (data.status === "SENT") {
      const dmcNotify = await notifyDmcsForTripPlan(plan.id);
      return jsonOk({ ...plan, dmcNotify });
    }
    return jsonOk(plan);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("leads", "delete");

    const { id } = await params;
    await deleteTripPlan(id);
    return jsonOk({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
