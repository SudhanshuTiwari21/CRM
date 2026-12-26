import Link from "next/link";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { ProductShot } from "@/components/marketing/product-shot";

export const metadata = { title: "Pricing" };

const reasons = [
  {
    title: "Bookings stop living in chat",
    copy: "Starter is for the desk that still copies a flight from WhatsApp into a sheet, then hunts for the invoice.",
    photo: "/photos/map-planning.jpg",
    alt: "Trip planning spread across a map, passport, and laptop",
  },
  {
    title: "The customer hears from the agency",
    copy: "Agency is for the team that sells every day and needs the ticket, the delay, and the reply to leave from the agency WhatsApp number.",
    photo: "/photos/woman-texting.jpg",
    alt: "Customer checking a phone for an agency reply",
  },
  {
    title: "A bigger team can share the work",
    copy: "Scale is for more consultants, more monthly bookings, and destination partners quoting the same package in private.",
    photo: "/photos/office-team.jpg",
    alt: "Agency team working together at one table",
  },
];

export default function PricingPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-[#07141d] text-white">
        <img src="/photos/passport-tickets.jpg" alt="Passport and boarding passes ready for a ticketed trip" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-[#07141d]/58" />
        <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="text-sm font-medium text-[#E0B15A]">Pricing</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold sm:text-5xl">Pay for the desk that stops the daily chase</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-white/78">
            Every plan starts with 1 month free. Agencies in India pay in rupees after that. Visitors outside India keep the USD prices. Taxes are extra where they apply.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="max-w-2xl text-3xl font-semibold">What you are actually buying</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {reasons.map((reason) => (
            <article key={reason.title} className="overflow-hidden rounded-2xl bg-white">
              <img src={reason.photo} alt={reason.alt} className="h-40 w-full object-cover" />
              <div className="p-5">
                <h3 className="text-xl font-semibold">{reason.title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#0C2230]/70">{reason.copy}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
        <PricingCards />
        <p className="mt-8 text-sm">
          <Link href="/compare" className="font-semibold text-[#0E8A80]">
            Compare every plan limit
          </Link>
        </p>
      </section>

      <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-14 sm:px-6 lg:grid-cols-2">
        <div>
          <h2 className="text-3xl font-semibold">The price is for the working desk, not a slide</h2>
          <p className="mt-4 text-sm leading-7 text-[#0C2230]/70">
            After the free month, the plan covers the agency workspace: bookings, packages, invoices, and support. WhatsApp and flight tracking start on Agency, because that is when the customer expects the ticket on the agency number and the team needs to know if the flight moved.
          </p>
          <Link href="/signup" className="v-btn mt-6 px-5 py-3 text-sm">
            Start 1 month free
          </Link>
        </div>
        <ProductShot src="/product/booking-detail.png" alt="A booking file with ticket status, payment pending, and resend actions" caption="Customer details on this screen are hidden." />
      </section>
    </>
  );
}
