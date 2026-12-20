import { requireAuth } from "@/lib/auth";
import { loadUserAccess } from "@/lib/role-access";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";

export async function GET() {
  try {
    const session = await requireAuth();
    const access = await loadUserAccess(session.user.id);
    if (!access) return jsonError("Unauthorized", 401);
    return jsonOk({
      roleName: access.roleName,
      fullAccess: access.fullAccess,
      permissions: access.permissions,
      brandId: access.brandId,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
