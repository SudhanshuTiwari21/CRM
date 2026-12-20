import type { NextAuthConfig } from "next-auth";

type UserRole = "ADMIN" | "AGENT";
type CrmBrand = "BOOK_TO_ROAM" | "TECHRECOIL";

/**
 * Edge-safe auth config - no Prisma/bcrypt. Used by middleware only.
 * Full providers live in auth.ts.
 */
export const authConfig = {
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id!;
        token.role = user.role as UserRole;
        token.brandId = (user as { brandId?: CrmBrand }).brandId || "BOOK_TO_ROAM";
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as UserRole;
        session.user.brandId = token.brandId as "BOOK_TO_ROAM" | "TECHRECOIL";
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
