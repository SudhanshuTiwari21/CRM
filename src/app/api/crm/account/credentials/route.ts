import { compare, hash } from "bcryptjs";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { consumeTicket } from "@/lib/passkey-2fa";

const schema = z.object({
  email: z.string().email().optional(),
  password: z.string().min(6).optional(),
  currentPassword: z.string().min(1),
  twoFactorTicket: z.string().optional(),
});

export async function GET() {
  try {
    const session = await requireAuth();
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true, name: true },
    });
    if (!user) return jsonError("Unauthorized", 401);
    return jsonOk(user);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireAuth();
    const data = schema.parse(await request.json());
    const user = await prisma.user.findUnique({ where: { id: session.user.id } });
    if (!user || !user.active) return jsonError("Unauthorized", 401);

    if (!(await compare(data.currentPassword, user.passwordHash))) {
      return jsonError("Current password is incorrect", 400);
    }

    const nextEmail = data.email?.trim().toLowerCase();
    const emailChanged = Boolean(nextEmail && nextEmail !== user.email.toLowerCase());
    if (!emailChanged && !data.password) {
      return jsonError("Enter a new email or password", 400);
    }

    if (emailChanged && nextEmail) {
      const taken = await prisma.user.findFirst({
        where: { brandId: user.brandId, email: nextEmail, id: { not: user.id } },
        select: { id: true },
      });
      if (taken) return jsonError("That login email is already in use", 400);
    }

    if (!(await consumeTicket(user.id, data.twoFactorTicket || "", "stepup"))) {
      return jsonError("Confirm with a passkey or email code before changing login credentials", 403);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        email: emailChanged ? nextEmail : undefined,
        passwordHash: data.password ? await hash(data.password, 12) : undefined,
      },
      select: { email: true, name: true },
    });

    return jsonOk({ ...updated, reauthenticate: true });
  } catch (error) {
    return handleApiError(error);
  }
}
