import { InquiryForm } from "@/components/marketing/inquiry-form";
import { PageHero } from "@/components/marketing/page-hero";

export const metadata = { title: "Start trial" };

export default function SignupPage() {
  return (
    <>
      <PageHero
        eyebrow="Trial"
        title="Start with 1 month free"
        summary="Send the agency details and chosen plan. The first month is free. After that, India pricing is in rupees and pricing outside India stays in USD. Voyndra reviews the request, then the owner receives the setup steps."
      />
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="v-card p-6">
          <InquiryForm kind="trial" />
        </div>
      </section>
    </>
  );
}
