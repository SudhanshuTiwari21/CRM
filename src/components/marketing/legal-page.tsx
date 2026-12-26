import { PageHero } from "@/components/marketing/page-hero";

export function LegalPage({
  title,
  summary,
  sections,
}: {
  title: string;
  summary: string;
  sections: { heading: string; body: string }[];
}) {
  return (
    <>
      <PageHero eyebrow="Legal" title={title} summary={summary} />
      <section className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6">
        {sections.map((section) => (
          <div key={section.heading} className="v-card p-5">
            <h2 className="text-xl font-semibold">{section.heading}</h2>
            <p className="mt-2 text-sm leading-6 text-[#0C2230]/70">{section.body}</p>
          </div>
        ))}
      </section>
    </>
  );
}
