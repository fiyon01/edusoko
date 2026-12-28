import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import PwaRegister from "@/components/pwa-register";
import GlobalToast from "@/components/global-toast";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "EduSoko — School essentials, shared smarter",
    template: "%s | EduSoko",
  },
  description:
    "Discover, buy, sell, exchange and give away school essentials. EduSoko is a marketplace for families, learners and educators in Kenya.",
  applicationName: "EduSoko",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/edusoko-mark.svg", type: "image/svg+xml" }],
    shortcut: ["/edusoko-mark.svg"],
    apple: [{ url: "/edusoko-mark.svg", type: "image/svg+xml" }],
  },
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
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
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
