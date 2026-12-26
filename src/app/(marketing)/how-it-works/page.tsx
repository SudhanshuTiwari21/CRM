import Link from "next/link";
import { PageHero } from "@/components/marketing/page-hero";

export const metadata = { title: "How it works" };

const steps = [
  ["Request access", "The agency owner sends a trial or demo request with company details and the preferred plan."],
  ["Workspace opens", "Voyndra creates the agency workspace, login URL, and owner invite."],
  ["Required setup", "The owner adds the logo, secures the login, connects Gmail, sets the support email, and saves invoice details."],
  ["Optional setup", "WhatsApp, extra users, flight tracking, and email templates can be finished later."],
  ["Go live", "Staff sign in to the agency CRM and work bookings, invoices, and support from that desk."],
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHero
        eyebrow="How it works"
        title="From signup to a live agency desk"
        summary="The owner finishes the required setup before the workspace goes live. Optional connections can wait until the team needs them."
      />
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ol className="relative space-y-4 before:absolute before:bottom-6 before:left-[27px] before:top-6 before:w-px before:bg-[#1EC8B8]/40">
          {steps.map(([title, copy], index) => (
            <li key={title} className="v-card relative flex gap-4 p-5">
              <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0C2230] text-sm font-semibold text-[#E0B15A]">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <h2 className="text-xl font-medium">{title}</h2>
                <p className="mt-2 text-sm text-[#0C2230]/70">{copy}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link href="/onboarding" className="mt-6 inline-flex text-sm font-semibold text-[#0E8A80]">
          Preview the agency setup flow
        </Link>
      </section>
    </>
  );
}
