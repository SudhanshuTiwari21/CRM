import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { logActivity } from "@/lib/services/activity.service";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { getActiveDbBrand } from "@/lib/brand-context";
import { z } from "zod";

const schema = z.object({
  agentId: z.string().min(1),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("bookings", "edit");

    const { id } = await params;
    const { agentId } = schema.parse(await request.json());

    const brandId = await getActiveDbBrand();
    const agent = await prisma.user.findFirst({
      where: { id: agentId, active: true, brandId },
    });
    if (!agent) return jsonError("Agent not found", 404);

    const existing = await prisma.booking.findFirst({ where: { id, brandId } });
    if (!existing) return jsonError("Booking not found", 404);

    const booking = await prisma.booking.update({
      where: { id },
      data: { assignedAgentId: agentId },
      include: { assignedAgent: { select: { name: true } } },
    });

    await logActivity({
      bookingId: id,
      userId: session.user.id,
      action: "AGENT_ASSIGNED",
      details: { agentId, agentName: agent.name },
    });

    return jsonOk(booking);
  } catch (error) {
    return handleApiError(error);
  }
}
