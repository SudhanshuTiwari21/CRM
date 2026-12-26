import Link from "next/link";
import { ProductShot } from "@/components/marketing/product-shot";

export const metadata = { title: "Product" };

export default function ProductPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-[#07141d] text-white">
        <img src="/photos/agency-desk.jpg" alt="Travel desk with a world map on the wall" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-[#07141d]/72" />
        <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="text-sm font-medium text-[#E0B15A]">Product</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold sm:text-5xl">The agency desk, on a screen your team can actually open</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-white/78">
            Sell the trip, confirm the booking, invoice the customer, and answer the follow-up from the same branded workspace.
          </p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl space-y-10 px-4 py-12 sm:px-6">
        <ProductShot src="/product/dashboard.png" alt="Agency operations dashboard" caption="Customer names are hidden." />
        <div className="grid gap-4 md:grid-cols-2">
          <ProductShot src="/product/bookings.png" alt="Booking list" caption="Customer names and PNRs are hidden." />
          <ProductShot src="/product/trip-plan.png" alt="Package trip plan" />
          <ProductShot src="/product/invoices.png" alt="Invoice list" caption="Passenger names are hidden." />
          <ProductShot src="/product/payments.png" alt="Payment recording screen" />
        </div>
        <div className="flex gap-3">
          <Link href="/features" className="v-btn px-5 py-2.5 text-sm">Browse features</Link>
          <Link href="/signup" className="rounded-full border border-[#0C2230]/15 px-5 py-2.5 text-sm font-medium">Start 1 month free</Link>
        </div>
      </section>
    </>
  );
}
