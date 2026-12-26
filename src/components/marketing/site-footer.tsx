import Link from "next/link";
import { VoyndraLogo } from "@/components/marketing/voyndra-logo";

const columns = [
  {
    title: "Product",
    links: [
      { href: "/product", label: "Overview" },
      { href: "/features", label: "Features" },
      { href: "/pricing", label: "Pricing" },
      { href: "/compare", label: "Compare plans" },
      { href: "/integrations", label: "Integrations" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/how-it-works", label: "How it works" },
      { href: "/white-label", label: "White label" },
      { href: "/security", label: "Security" },
      { href: "/faq", label: "FAQ" },
      { href: "/contact", label: "Book a demo" },
    ],
  },
  {
    title: "Access",
    links: [
      { href: "/signup", label: "Start trial" },
      { href: "/login", label: "Login" },
      { href: "/terms", label: "Terms" },
      { href: "/privacy", label: "Privacy" },
      { href: "/refund", label: "Refunds" },
      { href: "/cookies", label: "Cookies" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="bg-[#07141d] text-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="space-y-3">
          <VoyndraLogo light />
          <p className="max-w-xs text-sm text-white/60">
            The agency desk for bookings, tickets, invoices, refunds, and customer replies. Each brand keeps its own login and data.
          </p>
        </div>
        {columns.map((column) => (
          <div key={column.title}>
            <p className="text-sm font-medium text-[#1EC8B8]">{column.title}</p>
            <ul className="mt-3 space-y-2 text-sm text-white/60">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-white/40">
        © {new Date().getFullYear()} Voyndra. India prices are in INR. International prices are in USD. Every plan starts with 1 month free.
      </div>
    </footer>
  );
}
