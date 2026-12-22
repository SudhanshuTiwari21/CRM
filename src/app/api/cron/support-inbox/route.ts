export const runtime = "nodejs";

import { syncAllSupportInboxes } from "@/lib/services/support-inbox.service";
import { jsonError, jsonOk } from "@/lib/api-utils";

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return jsonError("Unauthorized", 401);
  }

  try {
    const result = await syncAllSupportInboxes();
    return jsonOk(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Support inbox sync failed";
    return jsonError(message, 500);
  }
}
