import { InquiryForm } from "@/components/marketing/inquiry-form";
import { PageHero } from "@/components/marketing/page-hero";

export const metadata = { title: "Book a demo" };

export default function ContactPage() {
  return (
    <>
      <PageHero
        eyebrow="Contact"
        title="Book a demo or send a question"
        summary="Tell Voyndra about the agency and what the team needs to see. A reply goes to the work email on the form."
      />
      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2">
        <div className="v-card p-6">
          <h2 className="text-xl font-medium">Demo request</h2>
          <div className="mt-4">
            <InquiryForm kind="demo" />
          </div>
        </div>
        <div className="v-card p-6">
          <h2 className="text-xl font-medium">General question</h2>
          <div className="mt-4">
            <InquiryForm kind="contact" />
          </div>
        </div>
      </section>
    </>
  );
}
