import Link from "next/link";
import { cookies } from "next/headers";
import { ServiceCitySelect } from "@/components/ServiceCitySelect";
import { SERVICE_CITY_COOKIE } from "@/lib/service-city";
import { CustomerChrome } from "@/components/CustomerChrome";
import { categories as fallbackCategories, categoryImages, serviceProviders as fallbackVendors, trustPoints } from "@/lib/site-data";
import { apiJson } from "@/lib/api";

export const metadata = {
  title: "TownNeed - Trusted local services, booked in minutes",
  description: "Book verified plumbers, electricians, cleaners, and AC technicians in your city. Same-day dispatch, background-checked professionals, pay only after the job is done.",
  alternates: {
    canonical: "/",
  },
};
export const dynamic = "force-dynamic";

function TrustIcon({ type }) {
  switch (type) {
    case "shield":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
          <path d="M12 3.5l7 2.5v5.2c0 4.6-3 8.4-7 9.8-4-1.4-7-5.2-7-9.8V6l7-2.5z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M9 12l2.2 2.2L15.5 9.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "clock":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
          <circle cx="12" cy="12" r="8.3" stroke="currentColor" strokeWidth="1.7" />
          <path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "thumb":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
          <path d="M7 20V10.5H4.5V20H7zm0 0h9.2a2 2 0 0 0 1.96-1.6l1.1-5.4a2 2 0 0 0-1.96-2.4H14l.6-3.3a1.7 1.7 0 0 0-3.2-1L9 9.5H7" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      );
    default:
      return null;
  }
}

function TrustCardIcon({ type }) {
  switch (type) {
    case "shield":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <path d="M12 3.2l7.2 2.6v5.4c0 4.8-3.1 8.7-7.2 10.1-4.1-1.4-7.2-5.3-7.2-10.1V5.8L12 3.2z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M8.7 12.2l2.3 2.3 4.6-4.9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "team":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <circle cx="9" cy="8.3" r="3" stroke="currentColor" strokeWidth="1.7" />
          <path d="M3.8 19.5c0-3.1 2.3-5.3 5.2-5.3s5.2 2.2 5.2 5.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="16.3" cy="8.8" r="2.3" stroke="currentColor" strokeWidth="1.7" />
          <path d="M15 14.6c2.5 0 4.7 1.8 5.2 4.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "wallet":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <path d="M4 8.2a2 2 0 0 1 2-2h11.3a1 1 0 0 1 1 1v2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="4" y="6.2" width="16" height="12.6" rx="2.2" stroke="currentColor" strokeWidth="1.7" />
          <path d="M15 12.2h3.2a1 1 0 0 1 1 1v1.6a1 1 0 0 1-1 1H15a1.8 1.8 0 0 1 0-3.6z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        </svg>
      );
    case "refresh":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <path d="M4.5 12a7.5 7.5 0 0 1 12.6-5.5M19.5 12a7.5 7.5 0 0 1-12.6 5.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M17.4 3.8v3.2h-3.2M6.6 20.2V17h3.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return null;
  }
}

function ServiceIcon({ type }) {
  switch (type) {
    case "plumbing":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7">
          <defs>
            <linearGradient id="chrome" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="50%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id="water" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          {/* Metallic tap body */}
          <path fill="url(#chrome)" d="M8 10h12a3 3 0 0 1 3 3v2h-18v-2a3 3 0 0 1 3-3z" />
          <path fill="url(#chrome)" d="M12 4h4v6h-4z" />
          {/* Valve handle */}
          <circle cx="14" cy="3" r="2.5" fill="#EF4444" />
          <path fill="#EF4444" d="M11 3h6v1h-6z" />
          {/* Faucet mouth */}
          <path fill="url(#chrome)" d="M20 15h4v6h-4z" />
          {/* Water drop */}
          <path fill="url(#water)" d="M22 23c0 2-1.8 3.5-3.5 3.5S15 25 15 23c0-2.5 3.5-6.5 3.5-6.5s3.5 4 3.5 6.5z" opacity="0.85" />
        </svg>
      );
    case "electrical":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7">
          <defs>
            <radialGradient id="glow" cx="50%" cy="40%" r="50%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="60%" stopColor="#EAB308" />
              <stop offset="100%" stopColor="#CA8A04" opacity="0" />
            </radialGradient>
            <linearGradient id="brass" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          {/* Glowing aura */}
          <circle cx="16" cy="12" r="11" fill="url(#glow)" opacity="0.6" />
          {/* Bulb glass */}
          <path fill="none" stroke="#CA8A04" strokeWidth="1.8" d="M10 12a6 6 0 0 1 12 0c0 3.2-2 4.5-3.2 6.5h-5.6C12 16.5 10 15.2 10 12z" />
          {/* Filament */}
          <path fill="none" stroke="#EF4444" strokeWidth="1.5" strokeLinecap="round" d="M13 14l2-4 2 4" />
          {/* Metallic screw base */}
          <rect x="13" y="19.5" width="6" height="5" rx="1.5" fill="url(#brass)" />
          <path fill="#4b5563" d="M14.5 24.5h3v1.5h-3z" />
        </svg>
      );
    case "cleaning":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7">
          <defs>
            <linearGradient id="bottle" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          {/* Spray head */}
          <path fill="#E2E8F0" d="M12 7h6l2 4h-10z" />
          <path fill="#0284C7" d="M18 5h-4v2h4z" />
          {/* Trigger */}
          <path fill="#E2E8F0" d="M13 9l-2.5 3.5h2.5z" />
          {/* Bottle body */}
          <path fill="url(#bottle)" d="M11 11.5h10l-1.5 13.5a2.5 2.5 0 0 1-2.5 2.5h-2a2.5 2.5 0 0 1-2.5-2.5z" />
          {/* Sparkles */}
          <path fill="#FBBF24" d="M24 6l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" />
          <path fill="#FBBF24" d="M7 16l0.8 1.6 1.6 0.8-1.6 0.8-0.8 1.6-0.8-1.6-1.6-0.8 1.6-0.8z" opacity="0.8" />
        </svg>
      );
    case "ac":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7">
          <defs>
            <linearGradient id="ac-body" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#E2E8F0" />
            </linearGradient>
            <linearGradient id="cool-air" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#93C5FD" opacity="0.6" />
              <stop offset="100%" stopColor="#3B82F6" opacity="0" />
            </linearGradient>
          </defs>
          {/* AC Unit main body */}
          <rect x="4" y="8" width="24" height="11" rx="2" fill="url(#ac-body)" stroke="#CBD5E1" strokeWidth="1.2" />
          {/* Display panel */}
          <rect x="23" y="11" width="3" height="1.8" fill="#22C55E" rx="0.5" />
          {/* Vents */}
          <line x1="6" y1="15" x2="26" y2="15" stroke="#94A3B8" strokeWidth="1.5" />
          {/* Cool airflow waves */}
          <path fill="url(#cool-air)" d="M6 19.5c1 1.5 2 1.5 3 0s2-1.5 3 0 2 1.5 3 0 2-1.5 3 0 2 1.5 3 0s2-1.5 3 0v4.5H6z" />
        </svg>
      );
    case "carpentry":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7">
          <defs>
            <linearGradient id="wood" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>
            <linearGradient id="metal" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          {/* Hammer head */}
          <path fill="url(#metal)" d="M8 8h10l1.5 4.5-1.5 1.5h-10z" />
          {/* Claw */}
          <path fill="url(#metal)" d="M18 8c1.5 1 2.5 3 2.5 5h-2z" />
          {/* Handle */}
          <rect x="11.5" y="13.5" width="3" height="14.5" rx="1.5" fill="url(#wood)" />
          {/* Handle grip */}
          <rect x="11.5" y="22" width="3" height="6" fill="#1E293B" rx="1" />
        </svg>
      );
    case "pest":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7">
          <defs>
            <linearGradient id="shield" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#4ADE80" />
              <stop offset="100%" stopColor="#15803D" />
            </linearGradient>
          </defs>
          {/* Protective Shield */}
          <path fill="url(#shield)" d="M16 4C10.5 4 6.5 6 6.5 12c0 6 5.5 13 9.5 15 4-2 9.5-9 9.5-15 0-6-4-8-9.5-8z" />
          {/* Star tick mark */}
          <path fill="#FFFFFF" d="M13.5 15.5l2 2 4.5-5" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "appliance":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7">
          <defs>
            <linearGradient id="app-body" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F1F5F9" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
          </defs>
          {/* Washing machine outer cabinet */}
          <rect x="6" y="5" width="20" height="23" rx="2.5" fill="url(#app-body)" stroke="#94A3B8" strokeWidth="1.2" />
          {/* Dashboard dials */}
          <circle cx="10" cy="8" r="1.5" fill="#3B82F6" />
          <line x1="14" y1="8" x2="22" y2="8" stroke="#94A3B8" strokeWidth="1.5" />
          {/* Door outer ring */}
          <circle cx="16" cy="18" r="6.5" fill="#475569" />
          {/* Door inner glass */}
          <circle cx="16" cy="18" r="4.5" fill="#93C5FD" opacity="0.85" />
          {/* Highlight shine */}
          <path fill="#FFFFFF" d="M14.5 15c1-1 2.2-1 2.2-1s-1.2 2-2.2 2z" opacity="0.6" />
        </svg>
      );
    case "painting":
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7">
          <defs>
            <linearGradient id="paint" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#EF4444" />
            </linearGradient>
          </defs>
          {/* Wet paint stroke background */}
          <path fill="url(#paint)" d="M5 6c4-1.5 14-1.5 18 0.5s4 3 4 3v3.5s-2-2-5-2S12 13 8 11.5 5 9 5 9z" opacity="0.9" />
          {/* Roller bracket */}
          <path fill="none" stroke="#475569" strokeWidth="1.8" strokeLinecap="round" d="M18 10h5v8.5h-7" />
          {/* Roller cylinder */}
          <rect x="7" y="7" width="13" height="5" rx="1.5" fill="url(#paint)" stroke="#EA580C" strokeWidth="0.8" />
          {/* Roller Handle */}
          <rect x="14.5" y="18.5" width="2.5" height="8.5" rx="1" fill="#1E293B" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7">
          <defs>
            <linearGradient id="general" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <rect x="5" y="9" width="22" height="15" rx="3" fill="url(#general)" opacity="0.9" />
          <path fill="none" stroke="#1D4ED8" strokeWidth="1.8" d="M11 9V7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2" />
          <circle cx="16" cy="16.5" r="2.6" fill="#FFFFFF" opacity="0.9" />
        </svg>
      );
  }
}

function ArrowRightIcon({ className }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className}>
      <path d="M4 10h12M11 5l5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const FEATURED_HOME_CATEGORY_LABELS = [
  "Water & Utility Services",
  "Plumbing",
  "Electrical",
  "AC repair & service",
  "Appliance repair",
  "Event Services",
];

export default async function HomePage() {
  let categories = fallbackCategories;
  let vendorCount = fallbackVendors.length;

  const savedCity = (await cookies()).get(SERVICE_CITY_COOKIE)?.value || "";
  const [metaResult, vendorsResult, citiesResult, servicesResult] = await Promise.allSettled([
    apiJson("/api/v1/meta"),
    apiJson("/api/v1/vendors"),
    apiJson("/api/v1/cities"),
    savedCity ? apiJson(`/api/v1/services?city=${encodeURIComponent(savedCity)}`) : null,
  ]);
  const cities = citiesResult.status === "fulfilled" ? citiesResult.value.data : [];
  const city = cities.find((name) => name.toLowerCase() === savedCity.toLowerCase()) || "";
  const serviceLabels = new Set(
    servicesResult.status === "fulfilled" ? (servicesResult.value?.data || []).map((service) => service.categoryLabel) : []
  );

  if (metaResult.status === "fulfilled") {
    categories = metaResult.value.categories || fallbackCategories;
  } else {
    categories = fallbackCategories;
  }

  if (vendorsResult.status === "fulfilled") {
    vendorCount = Array.isArray(vendorsResult.value.data) ? vendorsResult.value.data.length : vendorCount;
  } else {
    vendorCount = fallbackVendors.length;
  }

  const featuredCategories = categories
    .filter((item) => city && serviceLabels.has(item.label))
    .sort((a, b) => Number(FEATURED_HOME_CATEGORY_LABELS.includes(b.label)) - Number(FEATURED_HOME_CATEGORY_LABELS.includes(a.label)));

  return (
    <CustomerChrome active="home">
      <main className="overflow-hidden">
        {/* Hero Section */}
        <section className="relative pt-5 pb-5">
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-tn-blue-tint/40 via-tn-blue-tint/10 to-white" />
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(45rem_50rem_at_top,theme(colors.tn-blue-tint/20),transparent)] animate-fade-in-up" />
          <div className="pointer-events-none absolute -left-16 top-16 -z-10 h-64 w-64 rounded-full bg-tn-blue/10 blur-[100px]" />
          <div className="pointer-events-none absolute right-0 bottom-0 -z-10 h-72 w-72 rounded-full bg-tn-green/10 blur-[110px]" />
          <div className="tn-container grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-3 rounded-full border border-tn-green-tint-2 bg-white/70 px-5 py-2 font-mono text-[13px] font-semibold uppercase tracking-[0.06em] text-tn-green-deep shadow-sm backdrop-blur-md animate-fade-in-up">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tn-green opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-tn-green"></span>
                </span>
                Active in your neighborhood
              </div>

              <h1 className="text-4xl font-bold leading-[1.05] text-tn-blue-deep md:text-[56px] tracking-tight animate-fade-in-up delay-100">
                Your town's help,
                <span className="block bg-gradient-to-r from-tn-green-deep via-tn-green to-emerald-400 bg-clip-text text-transparent">
                  on its way in minutes.
                </span>
              </h1>

              <p className="max-w-[46ch] text-[17.5px] leading-relaxed text-tn-muted animate-fade-in-up delay-200">
                Plumbers, electricians, cleaners and more &mdash; verified locally, assigned by our team, and at your door the same day.
              </p>

              <ServiceCitySelect cities={cities} city={city} error={citiesResult.status === "rejected" ? "Could not load service cities." : ""} />

              <div className="flex flex-wrap gap-2.5 animate-fade-in-up delay-300">
                {featuredCategories.slice(0, 4).map(({ label: item }) => (
                  <Link
                    key={item}
                    href={`/services?category=${encodeURIComponent(item)}`}
                    className="inline-flex items-center gap-2 rounded-full border border-tn-border/70 bg-white px-4 py-2 text-[13px] font-semibold text-tn-muted shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-tn-blue hover:text-tn-blue-deep hover:shadow-[0_10px_24px_-10px_rgba(5,84,251,0.35)]"
                  >
                    {item}
                  </Link>
                ))}
              </div>

              <div className="flex flex-wrap gap-3 pt-1 animate-fade-in-up delay-300">
                <Link
                  href="/services"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-tn-blue to-tn-blue-deep px-7 py-3.5 text-[15px] font-bold text-white shadow-[0_14px_30px_-10px_rgba(5,84,251,0.5)] transition-all duration-300 hover:-translate-y-0.5 hover:scale-[1.03] hover:shadow-[0_20px_40px_-10px_rgba(5,84,251,0.6)]"
                >
                  Book a Service
                </Link>
                <Link
                  href="#categories"
                  className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-tn-blue/25 bg-white px-7 py-3.5 text-[15px] font-bold text-tn-blue-deep transition-all duration-300 hover:-translate-y-0.5 hover:border-tn-blue hover:bg-tn-blue-tint/30"
                >
                  Browse Services
                </Link>
              </div>

              <div className="flex flex-wrap gap-3 pt-1 animate-fade-in-up delay-300">
                {[
                  { icon: "shield", title: "Verified Professionals", subtitle: "Background checked" },
                  { icon: "clock", title: "Fast Response", subtitle: "Same-day service" },
                  { icon: "thumb", title: "Satisfaction Guaranteed", subtitle: "Pay after job's done" },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="group flex min-w-[168px] flex-1 items-center gap-3 rounded-[16px] border border-tn-border/70 bg-white/80 p-3 shadow-sm backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:border-tn-blue/40 hover:shadow-card"
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-tn-blue-tint text-tn-blue transition-transform duration-300 group-hover:scale-110">
                      <TrustIcon type={item.icon} />
                    </span>
                    <div className="min-w-0 text-[13px] leading-tight">
                      <div className="font-bold leading-snug text-tn-ink">{item.title}</div>
                      <div className="truncate text-tn-muted">{item.subtitle}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-x-8 gap-y-3 pt-2 animate-fade-in-up delay-300">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-tn-green-tint text-tn-green-deep">
                    <TrustIcon type="shield" />
                  </span>
                  <span className="text-[13.5px] font-semibold text-tn-ink">{vendorCount} Verified Local Vendors</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-tn-blue-tint text-tn-blue-deep">
                    <TrustIcon type="clock" />
                  </span>
                  <span className="text-[13.5px] font-semibold text-tn-ink">{categories.length}+ Service Categories</span>
                </div>
              </div>
            </div>

            <div className="relative hidden h-[260px] items-center justify-center overflow-hidden rounded-[28px] animate-fade-in-up delay-200 sm:flex sm:h-[350px] lg:h-[460px] xl:h-[520px]">
              {/* Soft radial glow behind technician */}
              <div className="pointer-events-none absolute inset-0 [background:radial-gradient(60%_60%_at_50%_45%,rgba(5,84,251,0.14),transparent_70%)]" />

              {/* Decorative dot grid, top right corner accent */}
              <div className="pointer-events-none absolute right-4 top-4 hidden h-24 w-24 opacity-70 lg:block [background-image:radial-gradient(theme(colors.tn-border)_1.5px,transparent_1.5px)] [background-size:12px_12px]" />

              {/* Soft contact shadow under technician */}
              <div className="pointer-events-none absolute bottom-3 left-1/2 h-6 w-2/3 -translate-x-1/2 rounded-full bg-tn-blue-deep/20 blur-2xl" />

              <img
                src="/ellipse-img.png"
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-0 h-full w-full object-cover object-right"
              />

              <img
                src="/hero-worker.png"
                alt="TownNeed verified professional"
                className="animate-hero-float relative h-full w-full object-contain object-center transition-transform duration-[1200ms] hover:scale-[1.03]"
              />
            </div>
          </div>
        </section>

        {/* Categories Section */}
        <section id="categories" className="relative overflow-hidden bg-gradient-to-b from-tn-blue-tint/30 via-white to-white py-[72px]">
          {/* Soft floating blur circles */}
          <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-tn-blue/10 blur-[100px]" />
          <div className="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-tn-green/10 blur-[110px]" />

          {/* Subtle dotted pattern */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage: "radial-gradient(theme(colors.tn-border) 1.5px, transparent 1.5px)",
              backgroundSize: "28px 28px",
              maskImage: "radial-gradient(60rem 30rem at 50% 0%, black, transparent)",
            }}
          />

          <div className="tn-container relative">
            <div className="mb-[43px] flex flex-wrap items-end justify-between gap-5">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-tn-amber-tint bg-white px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-tn-amber shadow-sm animate-fade-in-up">
                  ⭐ Most Booked Services
                </span>
                <h2 className="mt-3.5 font-display text-[29px] font-bold tracking-tight text-tn-blue-deep animate-fade-in-up delay-100 sm:text-[34px]">
                  Popular Services Near You
                </h2>
                <p className="mt-2 max-w-[52ch] text-[14px] leading-relaxed text-tn-muted animate-fade-in-up delay-200">
                  Verified local professionals ready to help with your everyday needs.
                </p>
              </div>
              <Link
                href="/services"
                className="tn-btn hidden border border-tn-border bg-white px-[18px] py-2 text-[12px] font-semibold text-tn-blue-deep shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-tn-blue hover:shadow-card sm:inline-flex"
              >
                View all services
              </Link>
            </div>

            <div className="grid gap-[22px] sm:grid-cols-2 xl:grid-cols-3">
              {featuredCategories.length === 0 ? (
                <p className="text-sm text-tn-muted">
                  {city ? `No services are available in ${city} yet.` : "Select your city to see available services."}
                </p>
              ) : null}
              {featuredCategories.map((item, idx) => {
                const tag = idx === 0 ? "🔥 Popular" : idx === 2 ? "⭐ Best Seller" : idx === 3 ? "⚡ Fast Service" : null;
                const imageSrc = item.image || categoryImages[item.label];

                return (
                  <Link
                    key={item.label}
                    href={`/services?category=${encodeURIComponent(item.label)}`}
                    style={{ animationDelay: `${(idx + 1) * 100}ms` }}
                    className="group relative flex items-center gap-[18px] rounded-[22px] border border-tn-border bg-white p-[18px] shadow-[0_1px_2px_rgba(16,19,26,0.05)] transition-all duration-300 hover:-translate-y-2 hover:border-tn-blue/50 hover:shadow-[0_20px_45px_-16px_rgba(5,84,251,0.28)] animate-fade-in-up"
                  >
                    {tag ? (
                      <span className="absolute -top-2 left-[18px] z-10 rounded-full border border-tn-border bg-white px-2 py-1 font-mono text-[9.5px] font-bold text-tn-ink shadow-sm">
                        {tag}
                      </span>
                    ) : null}

                    <div className="min-w-0 flex-1">
                      <h4 className="text-[18px] font-bold leading-snug text-tn-ink">{item.label}</h4>
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-tn-muted">{item.meta}</p>

                      <div className="mt-3.5 flex items-center gap-1 text-[13px] font-bold text-tn-blue">
                        Book Now
                        <ArrowRightIcon className="h-[14px] w-[14px] transition-transform duration-300 group-hover:translate-x-1.5" />
                      </div>
                    </div>

                    <div className="w-[108px] shrink-0 overflow-hidden rounded-[16px] bg-gradient-to-br from-tn-blue-tint to-tn-blue-tint-2 shadow-sm transition-transform duration-300 group-hover:scale-105">
                      {imageSrc ? (
                        <img src={imageSrc} alt={item.label} className="block h-auto w-full" loading="lazy" />
                      ) : (
                        <div className="grid aspect-square place-items-center text-tn-blue [&>svg]:h-8 [&>svg]:w-8">
                          <ServiceIcon type={item.icon} />
                        </div>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>

            <Link
              href="/services"
              className="tn-btn tn-btn-primary mt-7 flex w-full items-center justify-center sm:hidden"
            >
              View all services
            </Link>
          </div>
        </section>

        {/* How it Works Section */}
        <section id="how" className="relative overflow-hidden border-y border-tn-border/60 bg-tn-bg/30 py-20">
          <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-tn-blue-tint/40 blur-3xl" />
          <div className="tn-container relative">
            <div className="mb-14 text-center max-w-[600px] mx-auto">
              <span className="inline-flex items-center rounded-full border border-tn-border bg-white px-3 py-1 text-[12px] font-semibold tracking-wide text-tn-blue-deep">
                How it works
              </span>
              <h2 className="mt-3 text-[32px] font-bold text-tn-blue-deep tracking-tight">How TownNeed works</h2>
              <p className="mt-2 text-[15.5px] text-tn-muted">
                Three steps between "I need this fixed" and someone at your door.
              </p>
            </div>

            <div className="grid gap-12 md:grid-cols-3 relative">
              <div className="pointer-events-none absolute top-8 left-[16.5%] right-[16.5%] hidden h-[2px] overflow-hidden rounded-full bg-tn-border/70 md:block">
                <div className="h-full w-full origin-left scale-x-0 animate-grow-x bg-gradient-to-r from-tn-blue via-tn-green to-tn-amber" style={{ animationDelay: "300ms" }} />
              </div>
              {[
                {
                  num: "1",
                  title: "Tell us the job",
                  text: "Pick a service, share your address and a good time slot. Takes under a minute.",
                  accent: "blue",
                  icon: (
                    <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
                      <path d="M8 4h8a1 1 0 0 1 1 1v16H7V5a1 1 0 0 1 1-1z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                      <path d="M9 3h6v2.5a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V3z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                      <path d="M9.5 12h5M9.5 15.5h5M9.5 19h3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                    </svg>
                  ),
                },
                {
                  num: "2",
                  title: "We assign the right vendor",
                  text: "Our local ops team matches you with a verified pro nearby - no bidding, no back-and-forth.",
                  accent: "green",
                  icon: (
                    <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
                      <circle cx="12" cy="8.5" r="3.3" stroke="currentColor" strokeWidth="1.7" />
                      <path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                      <path d="M16.5 9.5l1.4 1.4 2.6-2.9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ),
                },
                {
                  num: "3",
                  title: "Track them to your door",
                  text: "Follow live status from assigned to arrived, and pay only once the job is done.",
                  accent: "amber",
                  icon: (
                    <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
                      <path d="M12 21s-6.5-5.6-6.5-10.7A6.5 6.5 0 0 1 12 3.8a6.5 6.5 0 0 1 6.5 6.5C18.5 15.4 12 21 12 21z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                      <circle cx="12" cy="10.3" r="2.3" stroke="currentColor" strokeWidth="1.7" />
                    </svg>
                  ),
                },
              ].map(({ num, title, text, accent, icon }, idx) => {
                const ring = {
                  blue: "from-tn-blue to-tn-blue-deep shadow-[0_10px_25px_-8px_rgba(22,58,140,0.55)]",
                  green: "from-tn-green to-tn-green-deep shadow-[0_10px_25px_-8px_rgba(30,158,90,0.5)]",
                  amber: "from-tn-amber to-[#8a5a15] shadow-[0_10px_25px_-8px_rgba(180,118,31,0.5)]",
                }[accent];
                const badgeText = {
                  blue: "text-tn-blue-deep",
                  green: "text-tn-green-deep",
                  amber: "text-tn-amber",
                }[accent];
                return (
                  <div
                    key={num}
                    style={{ animationDelay: `${(idx + 1) * 150}ms` }}
                    className="group relative z-10 flex flex-col items-center text-center animate-fade-in-up"
                  >
                    <div className="relative mb-5">
                      <div className={`grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br text-white ring-4 ring-tn-bg transition-transform duration-300 group-hover:scale-110 group-hover:-translate-y-1 ${ring}`}>
                        {icon}
                      </div>
                      <span className={`absolute -top-1.5 -right-1.5 grid h-6 w-6 place-items-center rounded-full border border-tn-border bg-white font-mono text-[11px] font-bold shadow-sm ${badgeText}`}>
                        {num}
                      </span>
                    </div>
                    <h4 className="text-[17px] font-bold text-tn-ink mb-2">{title}</h4>
                    <p className="max-w-[260px] text-[14px] leading-relaxed text-tn-muted">{text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Trust Section */}
        <section id="trust" className="relative overflow-hidden bg-gradient-to-b from-tn-bg/60 via-white to-white py-24">
          {/* Soft floating blur shapes */}
          <div className="pointer-events-none absolute -left-28 top-0 h-80 w-80 rounded-full bg-tn-blue/10 blur-[110px]" />
          <div className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-tn-green/10 blur-[120px]" />

          {/* Subtle checkmark texture */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage:
                "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'%3E%3Cpath d='M10 23l7 7 17-17' stroke='%230D2660' stroke-width='2.5' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")",
              backgroundSize: "56px 56px",
            }}
          />

          <div className="tn-container relative">
            <div className="mb-16 text-center max-w-[640px] mx-auto">
              <span className="inline-flex items-center gap-2 rounded-full border border-tn-blue-tint-2 bg-white px-4 py-1.5 font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-tn-blue-deep shadow-sm animate-fade-in-up">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tn-blue opacity-60"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-tn-blue"></span>
                </span>
                Built on trust
              </span>
              <h2 className="mt-4 font-display text-[34px] font-bold leading-[1.1] tracking-tight text-tn-blue-deep animate-fade-in-up delay-100 sm:text-[40px] lg:text-[48px]">
                Why people trust TownNeed
              </h2>
              <p className="mt-4 text-[16px] leading-relaxed text-tn-muted animate-fade-in-up delay-200 sm:text-[18px]">
                Verified, reliable, and friendly neighborhood helpers at your convenience.
              </p>
            </div>

            <div className="grid gap-8 sm:grid-cols-2">
              {trustPoints.map((item, idx) => (
                <div
                  key={item.tag}
                  style={{ animationDelay: `${(idx + 1) * 130}ms` }}
                  className="group relative flex h-full flex-col rounded-[24px] border border-tn-border bg-white/80 p-[30px] shadow-[0_1px_2px_rgba(16,19,26,0.05)] backdrop-blur-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-tn-blue/40 hover:shadow-[0_24px_48px_-16px_rgba(5,84,251,0.28)] animate-fade-in-up"
                >
                  <div className="mb-6 flex items-center justify-between">
                    <div className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-tn-blue to-tn-blue-deep text-white shadow-[0_10px_24px_-8px_rgba(5,84,251,0.55)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
                      <TrustCardIcon type={item.icon} />
                    </div>
                    <span className="font-mono text-[13px] font-bold text-tn-border transition-colors duration-300 group-hover:text-tn-blue-tint-2">
                      {item.tag}
                    </span>
                  </div>
                  <h4 className="text-[20px] font-bold text-tn-ink sm:text-[22px]">{item.title}</h4>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-tn-muted sm:text-[16px]">{item.meta}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </CustomerChrome>
  );
}
