import "./globals.css";
import { WhatsAppWidget } from "@/components/WhatsAppWidget";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: "TownNeed - Trusted local services, booked in minutes",
  description: "Hyperlocal help for plumbing, electrical, cleaning, AC repair & service and more.",
  alternates: {
    canonical: "/",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      </head>
      <body className="bg-tn-bg font-body text-tn-ink antialiased">
        {children}
        <WhatsAppWidget />
      </body>
    </html>
  );
}
