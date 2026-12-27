import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: {
    default: "MediaFlow — All Your Media Tools",
    template: "%s | MediaFlow"
  },
  description:
    "Guided, secure, and policy-compliant media tools for metadata inspection, video/audio conversion, thumbnails, and transcription.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" }
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f9fc" },
    { media: "(prefers-color-scheme: dark)", color: "#081224" }
  ],
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#1685e8] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
        >
          Skip to main content
        </a>
        <div className="mf-ambient" aria-hidden="true">
          <div
            className="mf-orb"
            style={{
              width: 260,
              height: 260,
              background: "radial-gradient(circle, #bce5ff, transparent 70%)",
              top: 80,
              left: -80
            }}
          />
          <div
            className="mf-orb"
            style={{
              width: 340,
              height: 340,
              background: "radial-gradient(circle, #d9d7ff, transparent 70%)",
              top: 340,
              right: -130,
              animationDelay: "-4s"
            }}
          />
          <div
            className="mf-orb"
            style={{
              width: 200,
              height: 200,
              background: "radial-gradient(circle, #b7f0ed, transparent 70%)",
              bottom: 60,
              left: "36%",
              animationDelay: "-7s"
            }}
          />
        </div>
        <Providers>
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6">
              {children}
            </main>
            <Footer />
          </div>
        </Providers>
      </body>
    </html>
  );
}
