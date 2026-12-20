import { requirePermission } from "@/lib/auth";
import { getWhatsAppConfig } from "@/lib/whatsapp-config";
import { handleApiError, jsonError, jsonOk } from "@/lib/api-utils";

async function graphGet(version: string, token: string, path: string) {
  const res = await fetch(`https://graph.facebook.com/${version}/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  return { status: res.status, data };
}

function samplePdf() {
  return Buffer.from(`%PDF-1.1
1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj
2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj
3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] >>endobj
xref
0 4
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
trailer<< /Size 4 /Root 1 0 R >>
startxref
186
%%EOF`);
}

export async function POST() {
  try {
    await requirePermission("settings", "edit");
    const config = await getWhatsAppConfig();
    if (!config.accessToken || !config.phoneNumberId) {
      return jsonError("WhatsApp is not configured", 400);
    }

    const version = config.apiVersion;
    const token = config.accessToken;
    const phone = await graphGet(version, token, `${config.phoneNumberId}?fields=health_status`);
    const wabaId = phone.data?.health_status?.entities?.find(
      (entity: { entity_type?: string; id?: string }) => entity.entity_type === "WABA"
    )?.id;
    const appId = phone.data?.health_status?.entities?.find(
      (entity: { entity_type?: string; id?: string }) => entity.entity_type === "APP"
    )?.id;
    if (!wabaId || !appId) return jsonError("WhatsApp business account was not found", 400);

    const pdf = samplePdf();
    const sessionRes = await fetch(
      `https://graph.facebook.com/${version}/${appId}/uploads?file_length=${pdf.length}&file_type=application/pdf`,
      { method: "POST", headers: { Authorization: `Bearer ${token}` } }
    );
    const session = (await sessionRes.json()) as { id?: string; error?: { message?: string } };
    if (!session.id) {
      return jsonOk({ step: "upload-session", status: sessionRes.status, error: session.error?.message || session });
    }

    const uploadRes = await fetch(`https://graph.facebook.com/${version}/${session.id}`, {
      method: "POST",
      headers: {
        Authorization: `OAuth ${token}`,
        file_offset: "0",
        "Content-Type": "application/pdf",
      },
      body: pdf,
    });
    const uploaded = (await uploadRes.json()) as { h?: string; error?: { message?: string } };
    if (!uploaded.h) {
      return jsonOk({ step: "upload", status: uploadRes.status, error: uploaded.error?.message || uploaded });
    }

    const createRes = await fetch(`https://graph.facebook.com/${version}/${wabaId}/message_templates`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "booking_confirmation",
        language: "en",
        category: "UTILITY",
        components: [
          {
            type: "HEADER",
            format: "DOCUMENT",
            example: { header_handle: [uploaded.h] },
          },
          {
            type: "BODY",
            text: "Dear {{1}},\n\nYour flight booking with Booktoroam is confirmed.\n\nBooking ID: {{2}}\nPNR: {{3}}\nAirline: {{4}}\nRoute: {{5}}\nTravel Date: {{6}}\nPassengers: {{7}}\nAmount: {{8}}\n\nYour e-ticket and invoice have been sent to your email.\n\nTeam Booktoroam",
            example: {
              body_text: [["Rahul", "FB-2026-000100", "ABC123", "IndiGo", "CCU-DEL", "25-Dec-2026", "2", "Rs. 12,500"]],
            },
          },
          {
            type: "BUTTONS",
            buttons: [{ type: "URL", text: "Visit website", url: "https://booktoroam.com/" }],
          },
        ],
      }),
    });
    const created = await createRes.json();
    return jsonOk({ step: "create", status: createRes.status, created });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET() {
  try {
    await requirePermission("settings", "view");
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

    const byId = await graphGet(
      version,
      token,
      "1803544140705532?fields=id,name,status,language,category,components,quality_score"
    );
    const meta = await fetch(
      `https://graph.facebook.com/${version}/1803544140705532?metadata=1&fields=id,name,status`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const metaJson = (await meta.json()) as {
      metadata?: { connections?: Record<string, string>; fields?: unknown; type?: string };
      error?: { message?: string };
    };
    probes.bookingConfirmationMeta = {
      status: meta.status,
      error: metaJson.error?.message ?? null,
      type: metaJson.metadata?.type ?? null,
      connections: metaJson.metadata?.connections ?? null,
    };
    const ownerProbe = await graphGet(
      version,
      token,
      "1803544140705532?fields=id,name,status,whatsapp_business_account,waba_id,account_id"
    );
    const appId = phone?.data?.health_status?.entities?.find(
      (entity: { entity_type?: string; id?: string }) => entity.entity_type === "APP"
    )?.id;
    const businessIdForAccounts = phone?.data?.health_status?.entities?.find(
      (entity: { entity_type?: string; id?: string }) => entity.entity_type === "BUSINESS"
    )?.id;
    const accountProbes: Record<string, unknown> = {};
    if (appId) {
      for (const path of [
        `${appId}?fields=id,name`,
        `${appId}/accounts`,
        `${appId}/whatsapp_business_accounts`,
      ]) {
        const result = await graphGet(version, token, path);
        accountProbes[path] = {
          status: result.status,
          error: result.data?.error?.message ?? null,
          keys: result.data ? Object.keys(result.data) : [],
          data: result.data?.data ?? null,
        };
      }
    }
    if (businessIdForAccounts) {
      for (const edge of [
        "owned_whatsapp_business_accounts",
        "client_whatsapp_business_accounts",
        "whatsapp_business_accounts",
      ]) {
        const result = await graphGet(
          version,
          token,
          `${businessIdForAccounts}/${edge}?fields=id,name&limit=50`
        );
        accountProbes[edge] = {
          status: result.status,
          error: result.data?.error?.message ?? null,
          data: result.data?.data ?? null,
        };
      }
    }
    probes.accountProbes = accountProbes;

    probes.bookingConfirmationOwner = {
      status: ownerProbe.status,
      error: ownerProbe.data?.error?.message ?? null,
      keys: ownerProbe.data ? Object.keys(ownerProbe.data) : [],
      data: ownerProbe.data?.error ? null : ownerProbe.data,
    };

    if (wabaId) {
      const named = await graphGet(
        version,
        token,
        `${wabaId}/message_templates?name=booking_confirmation&fields=id,name,status,language,category,components`
      );
      probes.namedOnSendingAccount = {
        status: named.status,
        error: named.data?.error?.message ?? null,
        data: named.data?.data ?? null,
      };
      const phones = await graphGet(
        version,
        token,
        `${wabaId}/phone_numbers?fields=id,display_phone_number,verified_name,status`
      );
      probes.sendingPhones = {
        status: phones.status,
        error: phones.data?.error?.message ?? null,
        data: phones.data?.data ?? null,
      };
    }

    probes.bookingConfirmation = {
      status: byId.status,
      error: byId.data?.error?.message ?? null,
      template: byId.data?.error ? null : byId.data,
    };

    const otherPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || "1136249989578939";
    if (otherPhoneId) {
      const otherPhone = await graphGet(
        version,
        token,
        `${otherPhoneId}?fields=id,display_phone_number,verified_name,health_status`
      );
      const otherWaba = otherPhone.data?.health_status?.entities?.find(
        (entity: { entity_type?: string; id?: string }) => entity.entity_type === "WABA"
      )?.id;
      const otherTemplates = otherWaba
        ? await graphGet(
            version,
            token,
            `${otherWaba}/message_templates?fields=name,status,language,category&limit=100`
          )
        : null;
      probes.otherPhone = {
        configuredPhoneSuffix: config.phoneNumberId.slice(-6),
        envPhonePresent: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID),
        envPhoneSuffix: otherPhoneId.slice(-6),
        status: otherPhone.status,
        error: otherPhone.data?.error?.message ?? null,
        display: otherPhone.data?.display_phone_number ?? null,
        name: otherPhone.data?.verified_name ?? null,
        wabaId: otherWaba ?? null,
        templates: (otherTemplates?.data?.data || []).map(
          (template: { name?: string; status?: string; language?: string }) => ({
            name: template.name,
            status: template.status,
            language: template.language,
          })
        ),
        templateError: otherTemplates?.data?.error?.message ?? null,
      };
    }

    return jsonOk({ probes, accounts, templates });
  } catch (error) {
    return handleApiError(error);
  }
}
