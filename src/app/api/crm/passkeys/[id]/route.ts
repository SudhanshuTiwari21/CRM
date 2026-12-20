import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { consumeTicket } from "@/lib/passkey-2fa";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const body = await request.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (name.length < 2) return jsonError("Enter a passkey name", 400);
    const passkey = await prisma.userPasskey.findFirst({ where: { id, userId: session.user.id } });
    if (!passkey) return jsonError("Passkey not found", 404);
    const updated = await prisma.userPasskey.update({
      where: { id },
      data: { name },
      select: { id: true, name: true, createdAt: true, lastUsedAt: true },
    });
    return jsonOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const ticket = typeof body?.ticket === "string" ? body.ticket : "";
    if (!(await consumeTicket(session.user.id, ticket, "stepup"))) {
      return jsonError("Confirm with a passkey or email code before removing a passkey", 403);
    }
    const passkey = await prisma.userPasskey.findFirst({ where: { id, userId: session.user.id } });
    if (!passkey) return jsonError("Passkey not found", 404);
    await prisma.userPasskey.delete({ where: { id } });
    return jsonOk({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
