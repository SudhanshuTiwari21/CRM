import { auth, requirePermission } from "@/lib/auth";
import { loadUserAccess, accessAllows } from "@/lib/role-access";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { fromDbBrand, getActiveDbBrand, getAgencySettings } from "@/lib/brand-context";
import { agencyLogoDisplaySrc } from "@/lib/agency-logo";
import { consumeTicket, settingsEmailChanged } from "@/lib/passkey-2fa";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return jsonError("Unauthorized", 401);
    const access = await loadUserAccess(session.user.id);
    if (!access) return jsonError("Unauthorized", 401);

    const brandId = await getActiveDbBrand();
    const [agency, templates, users] = await Promise.all([
      getAgencySettings(),
      prisma.emailTemplate.findMany({ where: { brandId } }),
      accessAllows(access, "users", "view")
        ? prisma.user.findMany({
            where: { brandId },
            select: { id: true, name: true, email: true, role: true, active: true, createdAt: true },
            orderBy: { createdAt: "desc" },
          })
        : prisma.user.findMany({
            where: { brandId, active: true },
            select: { id: true, name: true, active: true },
            orderBy: { name: "asc" },
          }),
    ]);

    const agencyForClient = agency
      ? {
          ...agency,
          flightByteApiKey: undefined,
          logoUrl: agencyLogoDisplaySrc(agency.logoUrl, fromDbBrand(brandId), agency.updatedAt),
        }
      : agency;

    const safeAgency =
      accessAllows(access, "settings", "view")
        ? agencyForClient
        : { ...agencyForClient, webhookApiKey: undefined, bankAccount: undefined, bankIfsc: undefined };

    return jsonOk({ agency: safeAgency, templates, users, brandId });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requirePermission("settings", "edit");
    const body = await request.json();
    const { agency, templates, twoFactorTicket } = body;
    const brandId = await getActiveDbBrand();

    if (agency) {
      const current = await prisma.agencySettings.findUnique({ where: { brandId } });
      if (settingsEmailChanged(current, agency as Record<string, unknown>)) {
        const ticket = typeof twoFactorTicket === "string" ? twoFactorTicket : "";
        if (!(await consumeTicket(session.user.id, ticket, "stepup"))) {
          return jsonError("Confirm with a passkey or email code before changing an email address", 403);
        }
      }
      const {
        id: _id,
        brandId: _b,
        logoUrl: _logo,
        updatedAt: _updated,
        flightByteApiKey: _flightByteApiKey,
        ...safeAgency
      } = agency as Record<string, unknown>;
      await prisma.agencySettings.upsert({
        where: { brandId },
        update: safeAgency,
        create: { brandId, companyName: "Book to Roam", ...safeAgency },
      });
    }

    if (templates && Array.isArray(templates)) {
      for (const t of templates) {
        await prisma.emailTemplate.upsert({
          where: { brandId_key: { brandId, key: t.key } },
          update: { subject: t.subject, body: t.body },
          create: {
            brandId,
            key: t.key,
            subject: t.subject,
            body: t.body,
          },
        });
      }
    }

    return jsonOk({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
