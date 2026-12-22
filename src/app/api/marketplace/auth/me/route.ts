import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { logoutDmcAccount } from "@/lib/services/dmc-auth.service";

export async function GET() {
  return jsonError("Unauthorized", 401);
}

export async function PATCH() {
  return jsonError("Unauthorized", 401);
}

export async function DELETE() {
  try {
    await logoutDmcAccount();
    return jsonOk({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
