"use client";

import { useId, useState } from "react";
import { CustomerChrome } from "@/components/CustomerChrome";

const faqs = [
  {
    category: "Booking",
    icon: "booking",
    questions: [
      {
        q: "How do I book a service?",
        a: "Pick a service from Browse Services, share your address and a preferred time slot, and confirm your request - it takes under a minute. No sign-up is needed to get started.",
      },
      {
        q: "How does TownNeed assign a service provider?",
        a: "We don't run an open bidding marketplace. Once you submit a request, our local dispatch team manually matches you with a verified, nearby professional suited to the job.",
      },
      {
        q: "Can I reschedule my booking?",
        a: "Yes. You can reschedule free of charge up to 3 hours before your scheduled slot from the My Bookings page, or by contacting support.",
      },
      {
        q: "Can I cancel my booking?",
        a: "Yes. Cancellations made more than 3 hours before the scheduled time are free. Cancelling within 3 hours, or after the technician has arrived, may attract a small convenience fee.",
      },
    ],
  },
  {
    category: "Payments",
    icon: "payments",
    questions: [
      {
        q: "When do I need to make payment?",
        a: "TownNeed works on a pay-after-service model. You don't pay anything upfront - payment is collected only after the job is completed to your satisfaction.",
      },
      {
        q: "Are there any hidden charges?",
        a: "No. The visiting charge is shown upfront at booking, and any additional parts or labor costs are shared transparently by the professional before work begins.",
      },
    ],
  },
  {
    category: "Safety & Quality",
    icon: "safety",
    questions: [
      {
        q: "Are all service providers verified?",
        a: "Yes. Every professional on TownNeed goes through identity verification and a background check before they're allowed to accept their first job.",
      },
      {
        q: "What if I'm not satisfied with the service?",
        a: "Let us know and we'll arrange a free re-visit to make it right, at no extra cost to you.",
      },
      {
        q: "Is my personal information secure?",
        a: "Yes. Your contact details and address are shared only with the professional assigned to your booking, and are never sold or shared with third parties.",
      },
    ],
  },
  {
    category: "Service Area",
    icon: "area",
    questions: [
      {
        q: "Where is TownNeed currently available?",
        a: "TownNeed currently operates exclusively in Singapore Township, Indore, connecting you with trusted local professionals in your neighborhood.",
      },
      {
        q: "Will TownNeed expand to other areas?",
        a: "Yes. We're focused on doing right by Singapore Township first, and plan to expand to more neighborhoods as we grow.",
      },
    ],
  },
];

function CategoryIcon({ type }) {
  switch (type) {
    case "booking":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <rect x="4" y="5.2" width="16" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
          <path d="M4 9.5h16" stroke="currentColor" strokeWidth="1.7" />
          <path d="M8.5 3.5v3.4M15.5 3.5v3.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M8.5 13.5l2 2 4.5-4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "payments":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <rect x="3.5" y="6" width="17" height="12.6" rx="2.2" stroke="currentColor" strokeWidth="1.7" />
          <path d="M3.5 10h17" stroke="currentColor" strokeWidth="1.7" />
          <path d="M7 14.5h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "safety":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <path d="M12 3.2l7.2 2.6v5.4c0 4.8-3.1 8.7-7.2 10.1-4.1-1.4-7.2-5.3-7.2-10.1V5.8L12 3.2z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M8.7 12.2l2.3 2.3 4.6-4.9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "area":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <path d="M12 21s-6.5-5.6-6.5-10.7A6.5 6.5 0 0 1 12 3.8a6.5 6.5 0 0 1 6.5 6.5C18.5 15.4 12 21 12 21z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <circle cx="12" cy="10.3" r="2.3" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      );
    default:
      return null;
  }
}

function FAQItem({ q, a, defaultOpen = false }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div className="border-b border-tn-border/60 last:border-b-0">
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        aria-expanded={isOpen}
        aria-controls={panelId}
        className="group flex w-full items-center justify-between gap-4 py-4.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-tn-blue focus-visible:ring-offset-2 rounded-lg"
      >
        <span className={`text-[15.5px] font-semibold transition-colors ${isOpen ? "text-tn-blue-deep" : "text-tn-ink group-hover:text-tn-blue-deep"}`}>
          {q}
        </span>
        <span
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border transition-all duration-300 ${
            isOpen ? "rotate-180 border-tn-blue bg-tn-blue-tint text-tn-blue-deep" : "border-tn-border text-tn-muted group-hover:border-tn-blue group-hover:text-tn-blue-deep"
          }`}
        >
          <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
            <path d="M5 8l5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>

      <div
        id={panelId}
        className={`grid transition-all duration-300 ease-in-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="overflow-hidden">
          <p className="pb-4.5 pr-10 text-[14.5px] leading-relaxed text-tn-muted">{a}</p>
        </div>
      </div>
    </div>
  );
}

export default function HelpPage() {
  return (
    <CustomerChrome active="help">
      <main className="relative overflow-hidden bg-gradient-to-b from-tn-blue-tint/30 via-white to-white py-16 md:py-20">
        <div className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-tn-blue/10 blur-[100px]" />
        <div className="pointer-events-none absolute -right-20 top-40 h-80 w-80 rounded-full bg-tn-green/10 blur-[110px]" />

        <div className="tn-container relative max-w-[860px]">
          <div className="mb-14 text-center animate-fade-in-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-tn-blue-tint-2 bg-white px-4 py-1.5 font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-tn-blue-deep shadow-sm">
              Support
            </span>
            <h1 className="mt-4 font-display text-[34px] font-bold tracking-tight text-tn-blue-deep sm:text-[40px]">
              Frequently Asked Questions
            </h1>
            <p className="mt-3 text-[15.5px] leading-relaxed text-tn-muted">
              Have questions? Find quick answers about bookings, payments, service providers, and more.
            </p>
          </div>

          <div className="space-y-8">
            {faqs.map((cat, catIdx) => (
              <section
                key={cat.category}
                style={{ animationDelay: `${(catIdx + 1) * 100}ms` }}
                className="animate-fade-in-up"
              >
                <div className="mb-3 flex items-center gap-3 px-1">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-gradient-to-br from-tn-blue-tint to-tn-blue-tint-2 text-tn-blue shadow-sm">
                    <CategoryIcon type={cat.icon} />
                  </span>
                  <h2 className="text-[19px] font-bold text-tn-ink">{cat.category}</h2>
                </div>

                <div className="rounded-[20px] border border-tn-border bg-white px-6 shadow-[0_1px_2px_rgba(16,19,26,0.05)] transition-shadow duration-300 hover:shadow-card sm:px-7">
                  {cat.questions.map((faq, idx) => (
                    <FAQItem key={faq.q} q={faq.q} a={faq.a} defaultOpen={catIdx === 0 && idx === 0} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </main>
    </CustomerChrome>
  );
}
