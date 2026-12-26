import Link from "next/link";
import { PageHero } from "@/components/marketing/page-hero";

export const metadata = { title: "Super admin" };

export default function SuperAdminEntryPage() {
  return (
    <>
      <PageHero
        eyebrow="Super admin"
        title="Platform access is separate"
        summary="Agency users do not sign in here. The Voyndra super-admin console opens in the next build module, with its own login and second step."
      />
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="v-card p-6 text-sm text-[#0C2230]/75">
          <p>If you work inside a travel agency, sign in with your work email. The same login opens the desk that belongs to that account.</p>
          <div className="mt-5">
            <Link href="/login" className="v-btn px-4 py-2 text-sm">
              Sign in
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
