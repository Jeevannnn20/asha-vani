import type { Metadata, Viewport } from "next";
import { GlossProvider } from "@/components/gloss";
import "./globals.css";

export const metadata: Metadata = {
  title: "आशा वाणी · Asha Vani",
  description: "ASHA workers log antenatal home visits by speaking Hindi or Bhojpuri. No typing.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0e6b5c",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi">
      <body className="min-h-dvh antialiased">
        <GlossProvider>{children}</GlossProvider>
      </body>
    </html>
  );
}
