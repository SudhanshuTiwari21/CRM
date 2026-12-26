import Link from "next/link";
import { agencyLogoDisplaySrc } from "@/lib/agency-logo";
import { getAgencySettings } from "@/lib/brand-context";
import { getBrandPreset } from "@/lib/branding";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [btrAgency, trAgency] = await Promise.all([
    getAgencySettings("book-to-roam"),
    getAgencySettings("techrecoil"),
  ]);

  const crmLinks = [
    {
      href: "/btr/dashboard",
      preset: getBrandPreset("book-to-roam"),
      logoSrc: agencyLogoDisplaySrc(btrAgency.logoUrl, "book-to-roam", btrAgency.updatedAt),
      label: btrAgency.companyName || "Book to Roam",
      description: "Book to Roam operations dashboard",
    },
    {
      href: "/tr/dashboard",
      preset: getBrandPreset("techrecoil"),
      logoSrc: agencyLogoDisplaySrc(trAgency.logoUrl, "techrecoil", trAgency.updatedAt),
      label: trAgency.companyName || "TechRecoil",
      description: "TechRecoil operations dashboard",
    },
  ];

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">
      <div className="w-full max-w-3xl space-y-8">
        <div className="space-y-2 text-center">
          <p className="text-sm uppercase tracking-[0.2em] text-white/50">Travel CRM</p>
          <h1 className="text-3xl font-semibold tracking-tight">Choose a dashboard</h1>
          <p className="text-sm text-white/60">Each agency has its own login and workspace.</p>
        </div>
        <p className="text-center text-sm">
          <Link href="/onboarding" className="text-sky-300 underline-offset-4 hover:underline">
            Preview agency onboarding
          </Link>
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {crmLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-white/25 hover:bg-white/10"
            >
              <div className="mb-5 flex h-16 items-center">
                <img
                  src={item.logoSrc}
                  alt={item.label}
                  className="max-h-14 w-auto max-w-full object-contain"
                />
              </div>
              <h2 className="text-lg font-semibold">{item.label}</h2>
              <p className="mt-1 text-sm text-white/55">{item.description}</p>
              <p className="mt-4 text-sm font-medium text-sky-300">{item.href}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
