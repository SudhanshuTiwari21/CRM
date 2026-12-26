import { PageHero } from "@/components/marketing/page-hero";
import { faqs } from "@/lib/voyndra-site";

export const metadata = { title: "FAQ" };

export default function FaqPage() {
  return (
    <>
      <PageHero eyebrow="FAQ" title="Questions agencies ask first" summary="Short answers about the workspace, branding, mail, and trial." />
      <section className="mx-auto max-w-3xl space-y-3 px-4 py-12 sm:px-6">
        {faqs.map((item) => (
          <details key={item.q} className="v-card px-5 py-4">
            <summary className="cursor-pointer font-medium">{item.q}</summary>
            <p className="mt-2 text-sm text-[#0C2230]/70">{item.a}</p>
          </details>
        ))}
      </section>
    </>
  );
}
