import { ComparePrices } from "@/components/marketing/compare-prices";
import { PageHero } from "@/components/marketing/page-hero";
import { compareRows } from "@/lib/voyndra-site";

export const metadata = { title: "Compare plans" };

export default function ComparePage() {
  return (
    <>
      <PageHero
        eyebrow="Compare"
        title="What each plan includes"
        summary="Every plan starts with 1 month free. Starter gets bookings, invoices, and support out of chats. Agency adds WhatsApp and flight tracking. Scale adds higher limits and private partner bids."
      />
      <section className="mx-auto max-w-6xl overflow-x-auto px-4 py-12 sm:px-6">
        <table className="w-full min-w-[640px] overflow-hidden rounded-3xl border border-[#0C2230]/10 bg-white text-left text-sm">
          <thead className="bg-[#0C2230] text-white">
            <tr>
              <th className="px-4 py-3 font-medium">Feature</th>
              <th className="px-4 py-3 font-medium">Starter</th>
              <th className="px-4 py-3 font-medium">Agency</th>
              <th className="px-4 py-3 font-medium">Scale</th>
            </tr>
          </thead>
          <tbody>
            <ComparePrices />
            {compareRows.map((row) => (
              <tr key={row.label} className="border-t border-[#0C2230]/10">
                <td className="px-4 py-3 font-medium">{row.label}</td>
                <td className="px-4 py-3">{row.starter}</td>
                <td className="px-4 py-3">{row.agency}</td>
                <td className="px-4 py-3">{row.scale}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
