import { requirePermission } from "@/lib/auth";
import { getActiveDbBrand } from "@/lib/brand-context";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-utils";
import { getSupportTicket } from "@/lib/services/support-ticket.service";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("support", "view");
    const { id } = await params;
    const ticket = await getSupportTicket(id, await getActiveDbBrand());
    if (!ticket) return jsonError("Ticket not found", 404);
    return jsonOk(ticket);
  } catch (error) {
    return handleApiError(error);
  }
}
