import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { OpsProvider } from "@/components/ops/OpsProvider";
import { OpsShell } from "@/components/ops/OpsShell";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Swiggy Campus Pulse Ops — Kitchen KOT, Rider Rack-Drop & Admin",
  description:
    "Phase 4 operational console for Swiggy Campus Pulse: batched Partner Kitchen KOT, 5-minute Rider Thermal Rack-Drop, and Campus Admin, Mess-Skip & 3P Sponsor Portal.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1C1C24",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="font-sans antialiased">
        <OpsProvider>
          <OpsShell>{children}</OpsShell>
        </OpsProvider>
      </body>
    </html>
  );
}
