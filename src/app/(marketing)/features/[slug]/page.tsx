import Link from "next/link";
import { notFound } from "next/navigation";
import { FeatureVisual } from "@/components/marketing/feature-visual";
import { PageHero } from "@/components/marketing/page-hero";
import { featurePages } from "@/lib/voyndra-site";

export function generateStaticParams() {
  return featurePages.map((feature) => ({ slug: feature.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const feature = featurePages.find((item) => item.slug === slug);
  return { title: feature?.title || "Feature" };
}

export default async function FeatureDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const feature = featurePages.find((item) => item.slug === slug);
  if (!feature) notFound();

  return (
    <>
      <PageHero eyebrow={feature.eyebrow} title={feature.title} summary={feature.summary} />
      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[0.9fr_1.1fr]">
        <FeatureVisual kind={feature.slug} />
        <div>
          <ul className="space-y-3">
            {feature.points.map((point) => (
              <li key={point} className="v-card px-5 py-4 text-sm text-[#0C2230]/80">
                {point}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex gap-3">
            <Link href="/signup" className="v-btn px-5 py-2.5 text-sm">Start trial</Link>
            <Link href="/features" className="rounded-full border border-[#0C2230]/15 px-5 py-2.5 text-sm font-medium">All features</Link>
          </div>
        </div>
      </section>
    </>
  );
}
