import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "EduSoko — Give school essentials a second life",
    template: "%s | EduSoko",
  },
  description:
    "Buy, sell, exchange and give away school essentials. A smarter marketplace for families, learners and educators in Kenya.",
  applicationName: "EduSoko",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "EduSoko",
  },
};

export const viewport: Viewport = {
  themeColor: "#174b3a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
