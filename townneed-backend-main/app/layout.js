import "./globals.css";
import { Inter, IBM_Plex_Mono, Space_Grotesk } from "next/font/google";
import { WhatsAppWidget } from "@/components/WhatsAppWidget";

const display = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const body = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: "TownNeed - Trusted local services, booked in minutes",
  description: "Hyperlocal help for plumbing, electrical, cleaning, AC repair & service and more.",
  alternates: {
    canonical: "/",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="scroll-smooth">
      <body
        className={`${display.variable} ${body.variable} ${mono.variable} bg-tn-bg font-body text-tn-ink antialiased`}
      >
        {children}
        <WhatsAppWidget />
      </body>
    </html>
  );
}
