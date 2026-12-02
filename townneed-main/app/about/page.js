import Link from "next/link";
import { CustomerChrome } from "@/components/CustomerChrome";

export const metadata = {
  title: "About Us - TownNeed",
  description: "Learn about TownNeed's mission to connect Singapore Township, Indore with trusted, background-checked local service professionals.",
  alternates: {
    canonical: "/about",
  },
};

export default function AboutPage() {
  return (
    <CustomerChrome active="about">
      <main className="py-16 md:py-24">
        {/* Hero Section */}
        <section className="tn-container mb-16 text-center max-w-[800px] mx-auto animate-fade-in-up">
          <div className="inline-flex items-center gap-2 rounded-full border border-tn-blue-tint-2 bg-tn-blue-tint px-4 py-1.5 font-mono text-[12px] font-semibold uppercase tracking-wider text-tn-blue-deep mb-5">
            Our Story
          </div>
          <h1 className="text-4xl font-bold leading-tight text-tn-blue-deep md:text-[50px] tracking-tight mb-6">
            Connecting Singapore Township
            <span className="block bg-gradient-to-r from-tn-green-deep to-tn-green bg-clip-text text-transparent">with Trusted Local Services.</span>
          </h1>
          <div className="space-y-4 text-[17px] leading-relaxed text-tn-muted">
            <p>
              TownNeed was founded with a simple mission: to make finding trusted local service professionals quick, easy, and stress-free. Whether you need a plumber, electrician, water tanker, AC technician, carpenter, home cleaning, appliance repair, or any other essential service, TownNeed connects you with verified local experts serving Singapore Township, Indore.
            </p>
            <p>
              We understand how frustrating it can be to search through unreliable contacts, wait for responses, or deal with unverified service providers. That's why we've built a platform that brings trusted neighborhood professionals together in one place, making it easy to book reliable services with confidence.
            </p>
            <p>
              Our goal is not just to simplify service bookings but also to empower local businesses by helping skilled professionals connect with more customers in their community. Starting with Singapore Township, we are building a stronger, smarter, and more connected neighborhood&mdash;one booking at a time.
            </p>
          </div>
          <p className="mt-6 text-[16px] font-bold text-tn-blue-deep">
            Fast Service. Trusted Professionals. Stronger Communities. 🚀
          </p>
        </section>

        {/* Stats Grid */}
        <section className="bg-tn-blue-deep py-16 text-white mb-20">
          <div className="tn-container grid gap-8 sm:grid-cols-2 lg:grid-cols-4 text-center">
            {[
              ["📍", "Singapore Township", "Serving Indore's Trusted Community"],
              ["🛡️", "50+", "Verified Local Service Partners"],
              ["⚡", "30 mins", "Average Response Time"],
              ["🤝", "100%", "Local & Trusted Professionals"],
            ].map(([icon, stat, label], idx) => (
              <div key={label} style={{ animationDelay: `${(idx + 1) * 100}ms` }} className="space-y-2 animate-fade-in-up">
                <div className="text-2xl">{icon}</div>
                <div className="text-4xl font-bold font-mono text-tn-green">{stat}</div>
                <div className="text-[14px] text-white/60 font-medium">{label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Our Pillars */}
        <section className="tn-container mb-10">
          <div className="text-center max-w-[600px] mx-auto mb-12">
            <h2 className="text-[32px] font-bold text-tn-blue-deep">What drives us</h2>
            <p className="mt-2 text-[15px] text-tn-muted">We build services on absolute trust and local operations.</p>
          </div>

          <div className="grid gap-8 md:grid-cols-3">
            {[
              ["Human-Centered Dispatch", "Our ops team matches every job manually with the right expert. No automated bids, no generic lead trading."],
              ["100% Verified Vendors", "Every technician undergoes ID check, background checks, and an on-field skills check before their first visit."],
              ["Upfront Pricing & Guarantees", "We give transparent visiting fees and stand by our service. You pay only after the job is successfully finished."]
            ].map(([title, desc], idx) => (
              <div key={title} style={{ animationDelay: `${(idx + 1) * 150}ms` }} className="rounded-[22px] border border-tn-border bg-white p-7 shadow-soft hover:shadow-md transition-all duration-300 animate-fade-in-up">
                <div className="h-2 w-12 bg-tn-green rounded mb-6" />
                <h4 className="text-[18px] font-bold text-tn-ink mb-3">{title}</h4>
                <p className="text-[14px] leading-relaxed text-tn-muted">{desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </CustomerChrome>
  );
}
