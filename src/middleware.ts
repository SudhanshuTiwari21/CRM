import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import NextAuth from "next-auth";
import { BRAND_STORAGE_KEY } from "@/lib/branding";
import { authConfig } from "@/lib/auth.config";
import { isAuthDisabled } from "@/lib/auth-flag";
import {
  brandIdFromSlug,
  isUnprefixedCrmPath,
  loginPathForSlug,
  parseCrmPath,
  slugFromSessionBrand,
  type BrandSlug,
} from "@/lib/crm-path";

const { auth } = NextAuth({
  ...authConfig,
  secret: process.env.AUTH_SECRET,
});

function slugFromCookie(req: NextRequest): BrandSlug {
  return req.cookies.get(BRAND_STORAGE_KEY)?.value === "techrecoil" ? "tr" : "btr";
}

function withBrandCookie(res: NextResponse, slug: BrandSlug) {
  res.cookies.set(BRAND_STORAGE_KEY, brandIdFromSlug(slug), {
    path: "/",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}

function isPublicPath(pathname: string) {
  if (pathname === "/" || pathname === "/login" || pathname.startsWith("/login/")) return true;
  if (pathname === "/onboarding" || pathname.startsWith("/onboarding/")) return true;
  if (pathname === "/btr/login" || pathname.startsWith("/btr/login/")) return true;
  if (pathname === "/tr/login" || pathname.startsWith("/tr/login/")) return true;
  if (pathname.startsWith("/api/auth")) return true;
  if (pathname.startsWith("/api/health")) return true;
  if (pathname.startsWith("/api/public")) return true;
  if (pathname.startsWith("/api/webhooks")) return true;
  if (pathname.startsWith("/api/cron")) return true;
  if (pathname === "/marketplace" || pathname.startsWith("/marketplace/")) return true;
  if (pathname.startsWith("/api/marketplace")) return true;
  return false;
}

function isProtectedPath(pathname: string) {
  if (isPublicPath(pathname)) return false;
  if (pathname.startsWith("/api/crm") || pathname.startsWith("/api/documents")) return true;
  const parsed = parseCrmPath(pathname);
  if (parsed.slug) return parsed.path !== "/login" && !parsed.path.startsWith("/login/");
  return isUnprefixedCrmPath(pathname);
}

function publicOrigin(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto") || (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

function loginRedirect(req: NextRequest, slug: BrandSlug) {
  const url = new URL(loginPathForSlug(slug), publicOrigin(req));
  url.searchParams.set("callbackUrl", `${req.nextUrl.pathname}${req.nextUrl.search}`);
  return withBrandCookie(NextResponse.redirect(url), slug);
}

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const parsed = parseCrmPath(pathname);
  const loggedIn = Boolean(req.auth?.user);
  const slug = parsed.slug ?? slugFromCookie(req);

  if (!isAuthDisabled() && isProtectedPath(pathname) && !loggedIn) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return loginRedirect(req, slug);
  }

  if (!isAuthDisabled() && loggedIn && parsed.slug && isProtectedPath(pathname)) {
    const sessionSlug = slugFromSessionBrand(req.auth?.user?.brandId);
    if (sessionSlug !== parsed.slug) {
      return loginRedirect(req, parsed.slug);
    }
  }

  if (parsed.slug) {
    const brandId = brandIdFromSlug(parsed.slug);
    if (parsed.path === "/login" || parsed.path.startsWith("/login/")) {
      const requestHeaders = new Headers(req.headers);
      requestHeaders.set("x-crm-brand", brandId);
      requestHeaders.set("x-crm-slug", parsed.slug);
      return withBrandCookie(NextResponse.next({ request: { headers: requestHeaders } }), parsed.slug);
    }

    const url = req.nextUrl.clone();
    url.pathname = parsed.path === "/" ? "/dashboard" : parsed.path;
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-crm-brand", brandId);
    requestHeaders.set("x-crm-slug", parsed.slug);
    const res = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    return withBrandCookie(res, parsed.slug);
  }

  if (isUnprefixedCrmPath(pathname) && pathname !== "/login" && !pathname.startsWith("/login/")) {
    const url = new URL(`/${slugFromCookie(req)}${pathname}`, publicOrigin(req));
    url.search = req.nextUrl.search;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
