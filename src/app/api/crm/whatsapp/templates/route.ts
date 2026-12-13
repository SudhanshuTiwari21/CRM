import { requireAdmin } from "@/lib/auth";
import { getWhatsAppConfig } from "@/lib/whatsapp-config";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-utils";

export async function GET() {
  try {
    await requireAdmin();
    const config = await getWhatsAppConfig();
    if (!config.accessToken) return jsonError("WhatsApp token is missing", 400);

    const debugRes = await fetch(
      `https://graph.facebook.com/${config.apiVersion}/debug_token?input_token=${encodeURIComponent(config.accessToken)}`,
      { headers: { Authorization: `Bearer ${config.accessToken}` } }
    );
    const debugJson = (await debugRes.json()) as {
      data?: {
        granular_scopes?: { scope?: string; target_ids?: string[] }[];
      };
      error?: { message?: string };
    };

    const accountIds = [
      ...new Set(
        (debugJson.data?.granular_scopes || []).flatMap((scope) => scope.target_ids || [])
      ),
    ];

    const templates: unknown[] = [];
    const lookups: { id: string; status: number; error?: string }[] = [];

    for (const id of accountIds) {
      const res = await fetch(
        `https://graph.facebook.com/${config.apiVersion}/${id}/message_templates?fields=name,status,language,category,components&limit=50`,
        { headers: { Authorization: `Bearer ${config.accessToken}` } }
      );
      const data = (await res.json()) as { data?: unknown[]; error?: { message?: string } };
      lookups.push({ id: id.slice(-4), status: res.status, error: data.error?.message });
      if (data.data) templates.push(...data.data);
    }

    return jsonOk({
      phoneNumberIdSuffix: config.phoneNumberId ? config.phoneNumberId.slice(-4) : "",
      debugError: debugJson.error?.message || null,
      accountCount: accountIds.length,
      lookups,
      templates,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
