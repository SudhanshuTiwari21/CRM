import type { Session } from "next-auth";
import type { CrmBrand, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";

/** Auth is off unless DISABLE_AUTH=false (demo default). */
export function isAuthDisabled() {
  return process.env.DISABLE_AUTH !== "false";
}

const bypassCache = new Map<CrmBrand, Session>();

async function bypassBrand(): Promise<CrmBrand> {
  try {
    const { cookies, headers } = await import("next/headers");
    const headerBrand = (await headers()).get("x-crm-brand");
    if (headerBrand === "techrecoil") return "TECHRECOIL";
    if (headerBrand === "book-to-roam") return "BOOK_TO_ROAM";
    const cookie = (await cookies()).get("crm-active-brand")?.value;
    if (cookie === "techrecoil") return "TECHRECOIL";
  } catch {
    // Outside a request, keep the default agency.
  }
  return "BOOK_TO_ROAM";
}

export async function getBypassSession(): Promise<Session> {
  const brandId = await bypassBrand();
  const cached = bypassCache.get(brandId);
  if (cached) return cached;

  const user = await prisma.user.findFirst({
    where: { role: "ADMIN", active: true, brandId },
    orderBy: { createdAt: "asc" },
  });

  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const session: Session = {
    expires,
    user: {
      id: user?.id ?? "bypass",
      email: user?.email ?? (brandId === "TECHRECOIL" ? "admin.tr@techrecoil.in" : "admin@techrecoil.in"),
      name: user?.name ?? "Admin",
      role: (user?.role ?? "ADMIN") as UserRole,
      brandId: user?.brandId ?? brandId,
    },
  };

  bypassCache.set(brandId, session);
  return session;
}
