import { PageHero } from "@/components/marketing/page-hero";

export const metadata = { title: "Integrations" };

const items = [
  ["Gmail", "GM", "Send booking mail, support replies, and sign-in codes from the agency mailbox.", "Available"],
  ["WhatsApp", "WA", "Send approved template messages from the agency WhatsApp Business number.", "Available"],
  ["Flight tracker", "FT", "Follow booked flights when the agency saves its tracker API key.", "Available"],
  ["Support inbox", "IN", "Incoming mail to the agency support address opens a ticket.", "Available"],
  ["Airline APIs", "AI", "Live airline shopping and ticketing stay outside this launch.", "Later"],
  ["Custom domain", "CD", "A branded agency domain can be added after the core workspace is live.", "Later"],
];

export default function IntegrationsPage() {
  return (
    <>
      <PageHero
        eyebrow="Integrations"
        title="Connect the accounts the agency already uses"
        summary="Each agency brings its own Gmail and WhatsApp. Flight tracking is available when the agency adds its tracker key. Live airline booking connections come later."
      />
      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-12 sm:px-6 md:grid-cols-2">
        {items.map(([title, mark, copy, status]) => (
          <div key={title} className="v-card flex gap-4 p-6">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0C2230] text-sm font-semibold text-[#1EC8B8]">
              {mark}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-medium">{title}</h2>
                <span className={`rounded-full px-3 py-1 text-xs ${status === "Available" ? "bg-[#1EC8B8]/15 text-[#0E8A80]" : "bg-[#EEF4F6] text-[#0C2230]/60"}`}>
                  {status}
                </span>
              </div>
              <p className="mt-2 text-sm text-[#0C2230]/70">{copy}</p>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
