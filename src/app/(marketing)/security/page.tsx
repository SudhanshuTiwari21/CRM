import { PageHero } from "@/components/marketing/page-hero";

export const metadata = { title: "Security" };

export default function SecurityPage() {
  return (
    <>
      <PageHero
        eyebrow="Security"
        title="Login, second step, and separate agency data"
        summary="Voyndra protects the agency desk with signed-in access, a second verification step, and records that stay inside one brand."
      />
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="mb-8 overflow-hidden rounded-[28px] bg-[#07141d] p-6 text-white sm:p-8">
          <p className="v-kicker">Sign-in path</p>
          <div className="mt-6 grid gap-3 md:grid-cols-3">
            {[
              ["01", "Password", "Staff use the login saved for that agency."],
              ["02", "Passkey", "The primary second step after the password."],
              ["03", "Email code", "A one-time code when a passkey is unavailable."],
            ].map(([step, title, copy]) => (
              <div key={step} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <p className="text-[#E0B15A]">{step}</p>
                <h2 className="mt-2 text-xl font-semibold">{title}</h2>
                <p className="mt-2 text-sm text-white/60">{copy}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[
            ["Credential changes", "Changing login email or password asks for the second step again."],
            ["Roles", "Agents and custom roles see only the actions their permissions allow."],
            ["Data separation", "One agency workspace cannot read another agency’s customers, bookings, or settings."],
            ["Agency mailbox", "Sign-in codes and staff mail stay on the agency’s configured mailbox."],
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
