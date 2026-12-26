import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { TechRecoilMailBanner } from "@/components/layout/techrecoil-mail-banner";
import { PermissionRouteGate, PermissionsProvider } from "@/components/auth/permissions-provider";
import { auth } from "@/lib/auth";
import { isAuthDisabled } from "@/lib/auth-bypass";
import { fromDbBrand } from "@/lib/brand-context";
import { dashboardPathForSlug, loginPathForSlug, slugFromBrandId, type BrandSlug } from "@/lib/crm-path";

/** Dashboard pages use Prisma/auth - skip static prerender at build time (Vercel). */
export const dynamic = "force-dynamic";

async function requestSlug(): Promise<BrandSlug> {
  const headerList = await headers();
  return headerList.get("x-crm-slug") === "tr" ? "tr" : "btr";
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const slug = await requestSlug();
  const session = await auth();
  if (!session?.user) redirect(loginPathForSlug(slug));

  if (!isAuthDisabled()) {
    const sessionSlug = slugFromBrandId(fromDbBrand(session.user.brandId));
    if (sessionSlug !== slug) {
      redirect(`${loginPathForSlug(slug)}?callbackUrl=${encodeURIComponent(dashboardPathForSlug(slug))}`);
    }
  }

  return (
    <PermissionsProvider>
      <div className="flex min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/[0.03] via-background to-background">
        <Sidebar />
        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-[1600px] px-4 py-6 pt-20 lg:px-8 lg:py-8 lg:pt-8">
            <TechRecoilMailBanner />
            <PermissionRouteGate>{children}</PermissionRouteGate>
          </div>
        </main>
      </div>
    </PermissionsProvider>
  );
}
