import GlobalDosaMessenger from "@/app/consult/GlobalDosaMessenger";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import MobileBottomNav from "@/app/components/mobile/MobileBottomNav";
import ServiceActivityTracker from "@/app/components/logging/ServiceActivityTracker";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "운세인사이트 — AI 사주·운세",
  description: "만세력 기반 사주총평, 2027 토정비결, 재물운, 직업운, 부적 쇼핑몰",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}<MobileBottomNav />        <GlobalDosaMessenger />
        <ServiceActivityTracker />
      </body>
    </html>
  );
}


export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};
