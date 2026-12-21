import type { Metadata } from "next";
import { headers } from "next/headers";
import { Inter } from "next/font/google";
import { Providers } from "@/components/providers";
import { BrandingProvider } from "@/components/branding/branding-provider";
import { auth } from "@/lib/auth";
import { getBrandPreset } from "@/lib/branding";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export async function generateMetadata(): Promise<Metadata> {
  const slug = (await headers()).get("x-crm-slug");
  const preset = getBrandPreset(slug === "tr" ? "techrecoil" : "book-to-roam");
  if (slug !== "tr" && slug !== "btr") {
    return {
      title: "Travel CRM",
      description: "Travel CRM for flights, hotels, and buses",
    };
  }
  return {
    title: `${preset.companyName} CRM`,
    description: `${preset.companyName} - travel CRM for flights, hotels, and buses`,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`}>
        <Providers session={session}>
          <BrandingProvider>{children}</BrandingProvider>
        </Providers>
      </body>
    </html>
  );
}
