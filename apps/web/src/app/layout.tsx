import type { Metadata } from "next";
import { SessionProvider } from "next-auth/react";
import AppShell from "@/components/layout/AppShell";
import { BRAND, BRAND_NAME } from "@/lib/brand";
import { SITE_ORIGIN } from "@/lib/site-metadata";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: BRAND_NAME,
  description: BRAND.description,
  robots: { index: false, follow: false, noarchive: true, nosnippet: true },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      className="h-full antialiased"
      data-scroll-behavior="smooth"
    >
      <body className="min-h-full">
        <SessionProvider>
          <AppShell>{children}</AppShell>
        </SessionProvider>
      </body>
    </html>
  );
}
