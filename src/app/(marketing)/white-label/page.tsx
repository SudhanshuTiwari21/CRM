import { PageHero } from "@/components/marketing/page-hero";

export const metadata = { title: "White label" };

const brands = [
  ["Northline Travel", "#0C2230", "Own logo, login, and Gmail"],
  ["Saffron Desk", "#9A3412", "Own WhatsApp and invoice prefix"],
  ["Harbor & Co", "#0F3D4C", "Own customers and support inbox"],
];

export default function WhiteLabelPage() {
  return (
    <>
      <PageHero
        eyebrow="White label"
        title="The agency brand stays in front"
        summary="Staff and customers deal with the agency name. Voyndra is the platform behind the workspace."
      />
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-4 md:grid-cols-3">
          {brands.map(([name, color, copy]) => (
            <article key={name} className="v-card overflow-hidden">
              <div className="flex h-28 items-end p-5 text-white" style={{ background: color }}>
                <p className="text-xl font-semibold">{name}</p>
              </div>
              <p className="p-5 text-sm text-[#0C2230]/66">{copy}</p>
            </article>
          ))}
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {[
            ["Own name", "The CRM and customer documents use the agency display name."],
            ["Own logo", "The agency uploads its logo for the workspace and customer documents."],
            ["Own login", "Staff sign in with their own account. The login page opens that agency's desk."],
            ["Own data", "Customers, bookings, invoices, and tickets stay inside that agency."],
            ["Own mailbox", "Confirmations and support replies go out from the agency Gmail."],
            ["Own WhatsApp", "Messages use the agency WhatsApp Business number when it is configured."],
          ].map(([title, copy]) => (
            <div key={title} className="v-card p-6">
              <h2 className="text-xl font-medium">{title}</h2>
              <p className="mt-2 text-sm text-[#0C2230]/70">{copy}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
