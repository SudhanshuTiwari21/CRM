import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Providers } from "@/components/providers";
import { BrandingProvider } from "@/components/branding/branding-provider";
import { auth } from "@/lib/auth";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Book to Roam CRM",
  description: "Book to Roam - travel CRM for flights, hotels, and buses",
};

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
