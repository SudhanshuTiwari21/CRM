import { auth } from "@/lib/auth";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { dmcProfileUpdateSchema } from "@/lib/validators/dmc";
import {
  deleteDmcProfile,
  getDmcProfile,
  updateDmcProfile,
} from "@/lib/services/dmc.service";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const session = await auth();
    if (!session?.user) return jsonError("Unauthorized", 401);

    const { id } = await params;
    const dmc = await getDmcProfile(id);
    if (!dmc) return jsonError("DMC not found", 404);
    return jsonOk(dmc);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const session = await auth();
    if (!session?.user) return jsonError("Unauthorized", 401);

    const { id } = await params;
    const body = await request.json();
    const input = dmcProfileUpdateSchema.parse(body);
    const dmc = await updateDmcProfile(id, input);
    return jsonOk(dmc);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const session = await auth();
    if (!session?.user) return jsonError("Unauthorized", 401);

    const { id } = await params;
    await deleteDmcProfile(id);
    return jsonOk({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
