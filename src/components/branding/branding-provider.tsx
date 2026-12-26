"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  BRANDING_UPDATED_EVENT,
  getBrandPreset,
  type BrandId,
  type BrandPreset,
} from "@/lib/branding";
import {
  brandIdFromSlug,
  parseCrmPath,
  slugFromBrandId,
  withCrmPrefix,
  type BrandSlug,
} from "@/lib/crm-path";
import { fromDbBrand } from "@/lib/brand-context-client";
import { isMarketingPath } from "@/lib/voyndra-site";

interface BrandingContextValue {
  brandId: BrandId;
  brand: BrandPreset;
  slug: BrandSlug;
  ready: boolean;
  crmHref: (path: string) => string;
  loginPath: string;
  dashboardPath: string;
  refreshBranding: () => void;
}

const BrandingContext = createContext<BrandingContextValue | null>(null);

export function BrandingProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const pathSlug = parseCrmPath(pathname).slug;
  const sessionSlug = session?.user?.brandId ? slugFromBrandId(fromDbBrand(session.user.brandId)) : null;
  const slug: BrandSlug = pathSlug || sessionSlug || "btr";
  const brandId = brandIdFromSlug(slug);

  const [brand, setBrand] = useState<BrandPreset>(getBrandPreset(brandId));
  const [ready, setReady] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const refreshBranding = useCallback(() => {
    setRefreshKey((value) => value + 1);
  }, []);

  useEffect(() => {
    const onUpdated = () => refreshBranding();
    window.addEventListener(BRANDING_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(BRANDING_UPDATED_EVENT, onUpdated);
  }, [refreshBranding]);

  useEffect(() => {
    let cancelled = false;
    const preset = getBrandPreset(brandId);
    setBrand(preset);

    async function load() {
      try {
        const res = await fetch(`/api/public/branding/${slug}`, { cache: "no-store" });
        const data = await res.json();
        if (!res.ok || cancelled) return;
        setBrand({
          ...preset,
          label: data.label || preset.label,
          companyName: data.companyName || preset.companyName,
          logoSrc: data.logoSrc || preset.logoSrc,
        });
      } catch {
        if (!cancelled) setBrand(preset);
      } finally {
        if (!cancelled) setReady(true);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [brandId, slug, refreshKey]);

  useEffect(() => {
    if (isMarketingPath(pathname)) {
      delete document.documentElement.dataset.brand;
      return;
    }
    document.documentElement.dataset.brand = brandId;
    if (pathname === "/onboarding" || pathname.startsWith("/onboarding/")) {
      document.title = "Agency onboarding preview";
    } else {
      document.title = `${brand.companyName} CRM`;
    }
    return () => {
      delete document.documentElement.dataset.brand;
    };
  }, [brand.companyName, brandId, pathname]);

  const value = useMemo<BrandingContextValue>(
    () => ({
      brandId,
      brand,
      slug,
      ready,
      crmHref: (path: string) => withCrmPrefix(slug, path),
      loginPath: `/${slug}/login`,
      dashboardPath: `/${slug}/dashboard`,
      refreshBranding,
    }),
    [brand, brandId, ready, refreshBranding, slug]
  );

  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
}

export function useBranding() {
  const ctx = useContext(BrandingContext);
  if (!ctx) {
    throw new Error("useBranding must be used within BrandingProvider");
  }
  return ctx;
}
