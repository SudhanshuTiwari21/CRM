import { Sora } from "next/font/google";
import { CookieBanner } from "@/components/marketing/cookie-banner";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { VOYNDRA } from "@/lib/voyndra-site";
import "./voyndra.css";

const sora = Sora({ subsets: ["latin"], variable: "--font-sora" });

export const metadata = {
  title: {
    default: "Voyndra — the travel agency desk",
    template: "%s · Voyndra",
  },
  description: VOYNDRA.description,
};

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${sora.variable} voyndra-site min-h-screen`}>
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
      <CookieBanner />
    </div>
  );
}
