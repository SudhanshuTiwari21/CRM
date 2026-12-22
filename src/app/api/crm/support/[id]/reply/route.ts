import { requirePermission } from "@/lib/auth";
import { getActiveDbBrand } from "@/lib/brand-context";
import { handleApiError, jsonOk } from "@/lib/api-utils";
import { replyToSupportTicket } from "@/lib/services/support-ticket.service";
import { z } from "zod";

const schema = z.object({
  body: z.string().min(1, "Reply message is required"),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("support", "edit");
    const { id } = await params;
    const { body } = schema.parse(await request.json());
    const result = await replyToSupportTicket({
      ticketId: id,
      brandId: await getActiveDbBrand(),
      userId: session.user.id,
      body,
    });
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
