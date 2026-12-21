import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { PulseProvider } from "@/lib/pulse-store";
import { ToastProvider } from "@/components/ToastProvider";
import { AppShell } from "@/components/AppShell";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Swiggy Campus Pulse — Student Hub",
  description:
    "Time-synchronized 15-min campus drop-waves, QR thermal drop-racks, Mess-Skip CampusCredit, MCP Squad Copilot, and DineCash Arena.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FC8019",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={plusJakartaSans.variable}>
      <body className="font-sans antialiased">
        <PulseProvider>
          <ToastProvider>
            <AppShell>{children}</AppShell>
          </ToastProvider>
        </PulseProvider>
      </body>
    </html>
  );
}
