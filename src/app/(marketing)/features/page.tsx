import Link from "next/link";
import { FeatureVisual } from "@/components/marketing/feature-visual";
import { PageHero } from "@/components/marketing/page-hero";
import { featurePages } from "@/lib/voyndra-site";

export const metadata = { title: "Features" };

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        eyebrow="Features"
        title="The modules an agency uses every day"
        summary="Bookings, packages, invoices, support, WhatsApp, roles, and brand isolation are the core of the Voyndra workspace."
      />
      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-12 sm:px-6 md:grid-cols-2">
        {featurePages.map((feature) => (
          <Link key={feature.slug} href={`/features/${feature.slug}`} className="v-card overflow-hidden">
            <FeatureVisual kind={feature.slug} />
            <div className="p-6">
              <p className="v-kicker">{feature.eyebrow}</p>
              <h2 className="mt-2 text-2xl font-semibold">{feature.title}</h2>
              <p className="mt-2 text-sm text-[#0C2230]/66">{feature.summary}</p>
            </div>
          </Link>
        ))}
      </section>
    </>
  );
}
