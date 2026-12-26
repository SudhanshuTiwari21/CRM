import Link from "next/link";
import { PageHero } from "@/components/marketing/page-hero";

export const metadata = { title: "Login" };

const choices = [
  { href: "/btr/login", kicker: "Agency login", title: "Book to Roam", copy: "Open the Book to Roam workspace login.", color: "#0C2230", mark: "BR" },
  { href: "/tr/login", kicker: "Agency login", title: "TechRecoil", copy: "Open the TechRecoil workspace login.", color: "#0F3D4C", mark: "TR" },
  { href: "/super-admin", kicker: "Voyndra staff", title: "Super admin", copy: "The platform console is issued separately from agency logins.", color: "#07141d", mark: "VY" },
];

export default function LoginChooserPage() {
  return (
    <>
      <PageHero
        eyebrow="Login"
        title="Choose where to sign in"
        summary="Agency staff use their own CRM login. Voyndra staff use the super-admin entrance."
      />
      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-12 sm:px-6 md:grid-cols-3">
        {choices.map((choice) => (
          <Link key={choice.href} href={choice.href} className="v-card overflow-hidden">
            <div className="flex h-24 items-end px-5 py-4 text-white" style={{ background: choice.color }}>
              <span className="rounded-xl bg-white/10 px-2 py-1 text-sm font-semibold text-[#E0B15A]">{choice.mark}</span>
            </div>
            <div className="p-6">
              <p className="text-sm text-[#0E8A80]">{choice.kicker}</p>
              <h2 className="mt-2 text-2xl font-medium">{choice.title}</h2>
              <p className="mt-2 text-sm text-[#0C2230]/70">{choice.copy}</p>
            </div>
          </Link>
        ))}
      </section>
    </>
  );
}
