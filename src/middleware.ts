import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { BRAND_STORAGE_KEY } from "@/lib/branding";
import {
  brandIdFromSlug,
  isUnprefixedCrmPath,
  parseCrmPath,
  type BrandSlug,
} from "@/lib/crm-path";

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

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const parsed = parseCrmPath(pathname);

  if (parsed.slug) {
    const brandId = brandIdFromSlug(parsed.slug);
    if (parsed.path === "/login" || parsed.path.startsWith("/login/")) {
      return withBrandCookie(NextResponse.next(), parsed.slug);
    }

    const url = req.nextUrl.clone();
    url.pathname = parsed.path === "/" ? "/dashboard" : parsed.path;
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-crm-brand", brandId);
    requestHeaders.set("x-crm-slug", parsed.slug);
    const res = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    return withBrandCookie(res, parsed.slug);
  }

  if (pathname === "/login") {
    const url = req.nextUrl.clone();
    url.pathname = `/${slugFromCookie(req)}/login`;
    return NextResponse.redirect(url);
  }

  if (isUnprefixedCrmPath(pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = `/${slugFromCookie(req)}${pathname}`;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
