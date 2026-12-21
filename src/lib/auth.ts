import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { prisma } from "@/lib/db";
import { authConfig } from "@/lib/auth.config";
import { getBypassSession, isAuthDisabled } from "@/lib/auth-bypass";
import type { UserRole } from "@prisma/client";
import { accessAllows, loadUserAccess } from "@/lib/role-access";
import type { CrmModule, PermissionAction } from "@/lib/permissions";
import { consumeTicket } from "@/lib/passkey-2fa";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      role: UserRole;
      brandId: "BOOK_TO_ROAM" | "TECHRECOIL";
    };
  }
  interface User {
    role: UserRole;
    brandId: "BOOK_TO_ROAM" | "TECHRECOIL";
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id: string;
    role: UserRole;
    brandId: "BOOK_TO_ROAM" | "TECHRECOIL";
  }
}

const nextAuth = NextAuth({
  ...authConfig,
  secret: process.env.AUTH_SECRET,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        brand: { label: "Brand", type: "text" },
        otp: { label: "Authentication code", type: "text" },
        ticket: { label: "Login ticket", type: "text" },
      },
      async authorize(credentials) {
        try {
          if (!credentials?.email || !credentials?.password) return null;

          const requestedBrand = credentials.brand === "TECHRECOIL" || credentials.brand === "techrecoil"
            ? "TECHRECOIL"
            : credentials.brand === "BOOK_TO_ROAM" || credentials.brand === "book-to-roam"
              ? "BOOK_TO_ROAM"
              : null;

          const brandCookie = (await import("next/headers").then((m) => m.cookies()).catch(() => null))
            ?.get?.("crm-active-brand")?.value;
          const cookieBrand =
            brandCookie === "techrecoil"
              ? "TECHRECOIL"
              : brandCookie === "book-to-roam"
                ? "BOOK_TO_ROAM"
                : null;

          const brandId = requestedBrand || cookieBrand;
          if (!brandId) return null;

          const email = String(credentials.email).trim().toLowerCase();
          const user = await prisma.user.findFirst({
            where: { email, brandId, active: true },
          });

          if (!user) return null;

          const valid = await compare(credentials.password as string, user.passwordHash);
          if (!valid) return null;

          const ticket = typeof credentials.ticket === "string" ? credentials.ticket : "";
          const secondFactorOk = await consumeTicket(user.id, ticket, "login");
          if (!secondFactorOk) return null;

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            brandId: user.brandId,
          };
        } catch (error) {
          console.error("[auth] authorize failed:", error);
          return null;
        }
      },
    }),
  ],
});

export const { handlers, signIn, signOut } = nextAuth;

export async function auth() {
  if (isAuthDisabled()) {
    return getBypassSession();
  }
  return nextAuth.auth();
}

export async function requireAuth() {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Unauthorized");
  }
  return session;
}

export async function requireAdmin() {
  const session = await requireAuth();
  const access = await loadUserAccess(session.user.id);
  if (!access?.fullAccess) {
    throw new Error("Forbidden");
  }
  return session;
}

export async function requirePermission(module: CrmModule, action: PermissionAction) {
  const session = await requireAuth();
  const access = await loadUserAccess(session.user.id);
  if (!access || !accessAllows(access, module, action)) {
    throw new Error("Forbidden");
  }
  return session;
}

export async function requireAnyPermission(
  checks: Array<{ module: CrmModule; action: PermissionAction }>
) {
  const session = await requireAuth();
  const access = await loadUserAccess(session.user.id);
  if (!access || !checks.some((check) => accessAllows(access, check.module, check.action))) {
    throw new Error("Forbidden");
  }
  return session;
}
