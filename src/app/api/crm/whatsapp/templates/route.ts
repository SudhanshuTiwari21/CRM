import { requireAdmin } from "@/lib/auth";
import { getWhatsAppConfig } from "@/lib/whatsapp-config";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-utils";

async function graphGet(version: string, token: string, path: string) {
  const res = await fetch(`https://graph.facebook.com/${version}/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  return { status: res.status, data };
}

export async function GET() {
  try {
    await requireAdmin();
    const config = await getWhatsAppConfig();
    if (!config.accessToken) return jsonError("WhatsApp token is missing", 400);

    const version = config.apiVersion;
    const token = config.accessToken;
    const phone = config.phoneNumberId
      ? await graphGet(
          version,
          token,
          `${config.phoneNumberId}?fields=id,display_phone_number,verified_name,status,health_status,name_status`
        )
      : null;
    const debugRes = await fetch(
      `https://graph.facebook.com/${version}/debug_token?input_token=${encodeURIComponent(token)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const debugJson = (await debugRes.json()) as {
      data?: {
        app_id?: string;
        granular_scopes?: { scope?: string; target_ids?: string[] }[];
        scopes?: string[];
      };
    };
    const me = await graphGet(version, token, "me?fields=id,name");
    const businesses = await graphGet(version, token, "me/businesses?fields=id,name");
    const meId = typeof me.data?.id === "string" ? me.data.id : "";
    const assigned = meId
      ? await graphGet(
          version,
          token,
          `${meId}/assigned_whatsapp_business_accounts?fields=id,name,message_templates{name,status,language,category,components}`
        )
      : null;
    const mine = await graphGet(
      version,
      token,
      "me/whatsapp_business_accounts?fields=id,name,message_templates{name,status,language,category,components}"
    );

    const businessIds: string[] = Array.isArray(businesses.data?.data)
      ? businesses.data.data.map((item: { id: string }) => item.id)
      : [];

    const accounts: unknown[] = [];
    const templates: unknown[] = [];
    const probes: Record<string, unknown> = {
      phoneStatus: phone?.status ?? null,
      phoneError: phone?.data?.error?.message ?? null,
      phoneName: phone?.data?.verified_name ?? null,
      phoneHealth: phone?.data?.health_status ?? null,
      phoneKeys: phone?.data ? Object.keys(phone.data) : [],
      meStatus: me.status,
      meError: me.data?.error?.message ?? null,
      businessesStatus: businesses.status,
      businessesError: businesses.data?.error?.message ?? null,
      businessCount: businessIds.length,
      assignedStatus: assigned?.status ?? null,
      assignedError: assigned?.data?.error?.message ?? null,
      assignedCount: Array.isArray(assigned?.data?.data) ? assigned.data.data.length : 0,
      mineStatus: mine.status,
      mineError: mine.data?.error?.message ?? null,
      mineCount: Array.isArray(mine.data?.data) ? mine.data.data.length : 0,
      scopes: debugJson.data?.scopes || [],
      granular: (debugJson.data?.granular_scopes || []).map((scope) => ({
        scope: scope.scope,
        targetCount: scope.target_ids?.length || 0,
        targets: scope.target_ids || [],
      })),
    };

    for (const businessId of businessIds) {
      for (const edge of ["owned_whatsapp_business_accounts", "client_whatsapp_business_accounts"]) {
        const listed = await graphGet(
          version,
          token,
          `${businessId}/${edge}?fields=id,name,message_templates{name,status,language,category,components}`
        );
        accounts.push({
          edge,
          status: listed.status,
          error: listed.data?.error?.message ?? null,
          count: Array.isArray(listed.data?.data) ? listed.data.data.length : 0,
        });
        for (const account of listed.data?.data || []) {
          for (const template of account.message_templates?.data || []) {
            templates.push({
              accountName: account.name,
              name: template.name,
              status: template.status,
              language: template.language,
              category: template.category,
              components: template.components,
            });
          }
        }
      }
    }

    for (const account of [...(assigned?.data?.data || []), ...(mine.data?.data || [])]) {
      for (const template of account.message_templates?.data || []) {
        templates.push({
          accountName: account.name,
          name: template.name,
          status: template.status,
          language: template.language,
          category: template.category,
          components: template.components,
        });
      }
    }

    const businessId = phone?.data?.health_status?.entities?.find(
      (entity: { entity_type?: string; id?: string }) => entity.entity_type === "BUSINESS"
    )?.id;
    if (businessId) {
      const owned = await graphGet(
        version,
        token,
        `${businessId}/owned_whatsapp_business_accounts?fields=id,name&limit=50`
      );
      probes.ownedStatus = owned.status;
      probes.ownedError = owned.data?.error?.message ?? null;
      probes.ownedAccounts = (owned.data?.data || []).map((account: { id: string; name?: string }) => ({
        id: account.id,
        name: account.name,
      }));
      for (const account of owned.data?.data || []) {
        const listed = await graphGet(
          version,
          token,
          `${account.id}/message_templates?fields=name,status,language,category&limit=100`
        );
        for (const template of listed.data?.data || []) {
          templates.push({
            accountId: account.id,
            accountName: account.name,
            name: template.name,
            status: template.status,
            language: template.language,
            category: template.category,
          });
        }
      }
    }

    const wabaId = phone?.data?.health_status?.entities?.find(
      (entity: { entity_type?: string; id?: string }) => entity.entity_type === "WABA"
    )?.id;
    if (wabaId) {
      const listed = await graphGet(
        version,
        token,
        `${wabaId}/message_templates?fields=name,status,language,category,components&limit=100`
      );
      probes.templateListStatus = listed.status;
      probes.templateListError = listed.data?.error?.message ?? null;
      for (const template of listed.data?.data || []) {
        templates.push({
          name: template.name,
          status: template.status,
          language: template.language,
          category: template.category,
          components: (template.components || []).map(
            (component: { type?: string; format?: string; text?: string }) => ({
              type: component.type,
              format: component.format,
              text: component.text,
            })
          ),
        });
      }
    }

    return jsonOk({ probes, accounts, templates });
  } catch (error) {
    return handleApiError(error);
  }
}
