import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import PwaRegister from "@/components/pwa-register";
import GlobalToast from "@/components/global-toast";
import "./globals.css";
import "./delivery.css";
import "./marketplace-admin.css";

const siteUrl = "https://edusoko.vercel.app";
const siteDescription =
  "Buy, sell, exchange and give away textbooks, revision books, uniforms, calculators, bags and other school essentials across Kenya.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "EduSoko — Kenya's School Essentials Marketplace",
    template: "%s | EduSoko",
  },
  description: siteDescription,
  applicationName: "EduSoko",
  category: "shopping",
  alternates: { canonical: "/" },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/edusoko-192.svg", type: "image/svg+xml", sizes: "192x192" },
      { url: "/icons/edusoko-512.svg", type: "image/svg+xml", sizes: "512x512" },
    ],
    shortcut: ["/icons/edusoko-192.svg"],
    apple: [{ url: "/icons/edusoko-192.svg", type: "image/svg+xml" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "EduSoko",
  },
  openGraph: {
    type: "website",
    siteName: "EduSoko",
    locale: "en_KE",
    title: "EduSoko — Kenya's School Essentials Marketplace",
    description: siteDescription,
    url: siteUrl,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "EduSoko — The marketplace for learning essentials" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "EduSoko — Kenya's School Essentials Marketplace",
    description: siteDescription,
    images: ["/opengraph-image"],
  },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
};

export const viewport: Viewport = {
  themeColor: "#174b3a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en-KE">
      <body>
        <PwaRegister />
        <GlobalToast />
        {children}
      </body>
    </html>
  );
}
