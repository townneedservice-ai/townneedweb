import Link from "next/link";
import { cookies } from "next/headers";
import { HeroBookingCard } from "@/components/HeroBookingCard";
import { SERVICE_CITY_COOKIE } from "@/lib/service-city";
import { CustomerChrome } from "@/components/CustomerChrome";
import { AnimatedNumber } from "@/components/AnimatedNumber";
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

function transportVehicleImage(label) {
  const value = String(label || "").toLowerCase();
  if (value.includes("auto")) return "/vehicles/auto-rickshaw.png";
  if (value.includes("e-rick") || value.includes("electric")) return "/vehicles/e-rickshaw.png";
  if (value.includes("load")) return "/vehicles/loading-auto.png";
  if (value.includes("cab") || value.includes("taxi")) return "/vehicles/cab.png";
  return null;
}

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
    case "clock":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "thumb":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <path d="M7 20V10.5H4.5V20H7zm0 0h9.2a2 2 0 0 0 1.96-1.6l1.1-5.4a2 2 0 0 0-1.96-2.4H14l.6-3.3a1.7 1.7 0 0 0-3.2-1L9 9.5H7" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      );
    case "bolt":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-7 w-7">
          <path d="M13.2 2.8 5.4 13.1c-.55.73-.03 1.77.88 1.77h4.46l-.96 6.33c-.15.98 1.1 1.5 1.64.67l7.75-11.82c.48-.74-.05-1.71-.93-1.71h-4.54l1.2-6.5c.17-.94-1.12-1.4-1.7-.64Z" />
        </svg>
      );
    case "star":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-7 w-7">
          <path d="m12 3 2.75 5.57 6.15.9-4.45 4.33 1.05 6.12L12 17.03l-5.5 2.89 1.05-6.12L3.1 9.47l6.15-.9L12 3Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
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

function CategoryLineIcon({ type }) {
  const common = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" };
  switch (type) {
    case "plumbing":
      return <svg {...common}><path d="M6 4v5a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V4" /><path d="M4 4h4M16 4h4M12 12v8M9 20h6" /></svg>;
    case "electrical":
      return <svg {...common}><path d="m13 2-7 11h6l-1 9 7-11h-6l1-9Z" /></svg>;
    case "ac":
      return <svg {...common}><rect x="3" y="5" width="18" height="10" rx="2" /><path d="M7 19h10M7 9h10M8 12h.01M11 12h.01" /></svg>;
    case "appliance":
      return <svg {...common}><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M5 8h14M9 5h.01M9 12h6v6H9z" /></svg>;
    case "pest":
      return <svg {...common}><ellipse cx="12" cy="13" rx="4" ry="6" /><path d="M8 10 4 7M8 14l-4 2M16 10l4-3M16 14l4 2M12 7V4M10 4h4" /></svg>;
    case "event":
      return <svg {...common}><path d="M4 20V9l8-5 8 5v11" /><path d="M8 20v-6h8v6M3 20h18M7 9h.01M12 7h.01M17 9h.01" /></svg>;
    case "transport":
      return <svg {...common}><path d="M5 17h14l-1-7H6l-1 7ZM7 10l1-3h8l1 3M7 17v2M17 17v2M8 14h.01M16 14h.01" /></svg>;
    default:
      return <svg {...common}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8 12 2.5 2.5L16 9" /></svg>;
  }
}

function ArrowRightIcon({ className }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className}>
      <path d="M4 10h12M11 5l5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function GridIcon({ className }) {
  return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className}><rect x="3" y="3" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" /><rect x="12" y="3" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" /><rect x="3" y="12" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" /><rect x="12" y="12" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" /></svg>;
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
  const [metaResult, vendorsResult, citiesResult, servicesResult, prioritiesResult] = await Promise.allSettled([
    apiJson("/api/v1/meta"),
    apiJson("/api/v1/vendors"),
    apiJson("/api/v1/customer/cities"),
    savedCity ? apiJson(`/api/v1/services?city=${encodeURIComponent(savedCity)}`) : null,
    savedCity ? apiJson(`/api/v1/category-priorities?city=${encodeURIComponent(savedCity)}`) : null,
  ]);
  const customerCities = citiesResult.status === "fulfilled" && Array.isArray(citiesResult.value?.data) ? citiesResult.value.data : [];
  const cities = customerCities.map((item) => typeof item === "string" ? item : item.name).filter(Boolean);
  const city = cities.find((name) => name.toLowerCase() === savedCity.toLowerCase()) || "";
  const serviceLabels = new Set(
    servicesResult.status === "fulfilled" ? (servicesResult.value?.data || []).map((service) => service.categoryLabel) : []
  );
  const serviceHighlights = new Map();
  const addServiceHighlights = (label, labels = []) => {
    const key = String(label || "").trim().toLowerCase();
    if (!key) return;
    const current = serviceHighlights.get(key) || [];
    for (const value of labels) {
      if (value && !current.includes(value) && current.length < 3) current.push(value);
    }
    serviceHighlights.set(key, current);
  };
  if (servicesResult.status === "fulfilled") {
    for (const service of servicesResult.value?.data || []) {
      addServiceHighlights(service.categoryLabel, service.subcategoryLabels || []);
    }
  }
  const catalogCategories = metaResult.status === "fulfilled" ? metaResult.value.categories || [] : [];
  const catalogSubcategories = metaResult.status === "fulfilled" ? metaResult.value.subcategories || [] : [];
  for (const subcategory of catalogSubcategories) {
    const parent = catalogCategories.find((category) => category.id === subcategory.parentId);
    if (parent && (parent.bookingType === "transport" || parent.label === "Transport Services")) {
      addServiceHighlights(parent.label, [subcategory.label]);
    }
  }

  if (metaResult.status === "fulfilled") {
    categories = (metaResult.value.categories || fallbackCategories).filter((item) => item.bookingType !== "transport" && item.label !== "Transport Services");
  } else {
    categories = fallbackCategories;
  }

  if (vendorsResult.status === "fulfilled") {
    vendorCount = Array.isArray(vendorsResult.value.data) ? vendorsResult.value.data.length : vendorCount;
  } else {
    vendorCount = fallbackVendors.length;
  }

  const selectedCityAvailability = customerCities.find((item) => String(item?.name || "").toLowerCase() === savedCity.toLowerCase());
  const cityPriorities = prioritiesResult.status === "fulfilled" ? prioritiesResult.value?.data || [] : [];
  const priorityMap = new Map(cityPriorities.map((item) => [Number(item.categoryId), Number(item.priority)]));
  const transportEnabled = Boolean(city && selectedCityAvailability?.isTransportEnabled);
  const transportParentIds = new Set(catalogCategories.filter((item) => item.bookingType === "transport").map((item) => item.id));
  const transportVehicles = catalogSubcategories
    .filter((item) => transportParentIds.has(item.parentId))
    .sort((a, b) => a.id - b.id);

  const featuredCategories = categories
    .filter((item) => city && serviceLabels.has(item.label))
    .sort((a, b) => {
      const aPriority = priorityMap.get(a.id);
      const bPriority = priorityMap.get(b.id);
      if (aPriority != null && bPriority != null) return aPriority - bPriority;
      if (aPriority != null) return -1;
      if (bPriority != null) return 1;
      return Number(FEATURED_HOME_CATEGORY_LABELS.includes(b.label)) - Number(FEATURED_HOME_CATEGORY_LABELS.includes(a.label));
    });

  return (
    <CustomerChrome active="home">
      <main className="overflow-hidden">
        {/* Hero Section */}
        <section className="relative overflow-hidden pb-0 pt-6 sm:pt-7 lg:pt-9">
          <img
            src="/townneed-hero-bg.png"
            alt=""
            aria-hidden="true"
            fetchPriority="high"
            className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover object-center"
          />
          <div className="pointer-events-none absolute -left-16 top-16 -z-10 h-64 w-64 rounded-full bg-tn-blue/10 blur-[100px]" />
          <div className="pointer-events-none absolute right-0 bottom-0 -z-10 h-72 w-72 rounded-full bg-tn-green/10 blur-[110px]" />
          <div className="tn-container mx-0 max-w-none grid items-start gap-5 px-5 pb-7 lg:grid-cols-[1.1fr_0.9fr] lg:gap-0 lg:px-10 lg:pb-5 xl:px-16">
            <div className="space-y-4">
              <div className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border border-tn-green-tint-2 bg-tn-green-tint/80 px-3.5 py-2 text-[11px] font-bold text-tn-green-deep shadow-sm animate-fade-in-up sm:text-[12px] lg:h-11 lg:px-4 lg:text-[14px]">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-tn-green text-white">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5" fill="currentColor">
                    <path d="M13.2 2.8 5.4 13.1c-.55.73-.03 1.77.88 1.77h4.46l-.96 6.33c-.15.98 1.1 1.5 1.64.67l7.75-11.82c.48-.74-.05-1.71-.93-1.71h-4.54l1.2-6.5c.17-.94-1.12-1.4-1.7-.64Z" />
                  </svg>
                </span>
                Trusted Local Service Platform
              </div>

              <h1 className="max-w-[21ch] text-[clamp(2.25rem,4.3vw,4rem)] font-bold leading-[1.02] tracking-[-0.045em] text-tn-blue-deep animate-fade-in-up delay-100">
                Your Town’s Help,
                <span className="relative block bg-gradient-to-r from-tn-blue via-[#1769ee] to-tn-blue-deep bg-clip-text text-transparent">
                  On Its Way in Minutes.
                  <span aria-hidden="true" className="absolute -bottom-2 left-[58%] hidden h-1.5 w-28 -rotate-2 rounded-full bg-tn-amber sm:block" />
                </span>
              </h1>

              <p className="max-w-[49ch] text-[15px] leading-6 text-tn-muted animate-fade-in-up delay-200 sm:text-[16px] lg:text-[21px] lg:leading-7">
                Plumbers, electricians, cleaners and more &mdash; verified locally, assigned by our team, and at your door the same day.
              </p>

              <div className="w-full max-w-[910px] animate-fade-in-up delay-200">
                <HeroBookingCard
                  cities={cities}
                  city={city}
                  categories={categories}
                  popularCategories={featuredCategories.length ? featuredCategories : categories}
                />
              </div>

              <div className="hidden flex-wrap gap-3 pt-1 animate-fade-in-up delay-300">
                <Link
                  href="/services"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-tn-blue px-7 py-3.5 text-[15px] font-bold text-white shadow-[0_14px_30px_-10px_rgba(5,84,251,0.5)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-tn-blue-deep hover:shadow-[0_20px_40px_-10px_rgba(5,84,251,0.6)]"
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

              <div className="hidden grid-cols-1 gap-3 pt-1 animate-fade-in-up delay-300 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { icon: "shield", title: "Verified Professionals", subtitle: "Background checked" },
                  { icon: "clock", title: "Fast Response", subtitle: "Quick service booking" },
                  { icon: "thumb", title: "Satisfaction Guaranteed", subtitle: "Pay after service" },
                  { icon: "shield", title: "Local & Trusted", subtitle: "Verified vendors in your town" },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="group flex min-h-[76px] items-center gap-3 rounded-[18px] border border-white/90 bg-white/90 p-3 shadow-[0_8px_25px_rgba(13,38,96,0.08)] backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:border-tn-blue/40 hover:shadow-card"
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

              <div className="hidden flex-wrap items-center gap-x-8 gap-y-3 pt-2 animate-fade-in-up delay-300">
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

            <div className="relative flex h-[clamp(280px,34vw,570px)] items-end justify-center overflow-visible rounded-[32px] animate-fade-in-up delay-200 lg:self-start">
              {/* Soft radial glow behind technician */}
              <div className="pointer-events-none absolute inset-0 [background:radial-gradient(60%_60%_at_50%_45%,rgba(5,84,251,0.14),transparent_70%)]" />

              {/* Decorative dot grid, top right corner accent */}
              <div className="pointer-events-none absolute right-4 top-4 hidden h-24 w-24 opacity-70 lg:block [background-image:radial-gradient(theme(colors.tn-border)_1.5px,transparent_1.5px)] [background-size:12px_12px]" />

              {/* Soft contact shadow under technician */}
              <div className="pointer-events-none absolute bottom-3 left-1/2 h-6 w-2/3 -translate-x-1/2 rounded-full bg-tn-blue-deep/20 blur-2xl" />

              <img
                src="/townneed-technician.png"
                alt="TownNeed verified professional"
                loading="eager"
                className="animate-hero-float relative z-[1] h-[100%] w-[100%] object-contain object-bottom transition-transform duration-[1200ms] hover:scale-[1.025]"
              />

              <img
                src="/townneed-same-day-badge.png"
                alt="Same Day Service"
                className="absolute bottom-12 right-0 z-10 hidden w-[190px] max-w-[34vw] object-contain drop-shadow-[0_10px_18px_rgba(13,38,96,0.12)] lg:block xl:w-[220px]"
              />
            </div>
          </div>

          <div className="tn-container mx-0 max-w-none relative -mt-2 grid gap-3 px-5 pb-7 sm:grid-cols-2 lg:-mt-10 lg:grid-cols-4 lg:px-14 xl:px-20">
            {[
              { icon: "shield", title: "Verified Professionals", subtitle: "Background checked", tone: "text-tn-blue", bg: "bg-tn-blue-tint" },
              { icon: "bolt", title: "Fast Response", subtitle: "Quick service booking", tone: "text-tn-amber", bg: "bg-tn-amber-tint" },
              { icon: "star", title: "Satisfaction Guaranteed", subtitle: "Pay only after service", tone: "text-tn-amber", bg: "bg-tn-amber-tint" },
              { icon: "team", title: "Local & Trusted", subtitle: "Verified vendors in your town", tone: "text-tn-blue", bg: "bg-tn-blue-tint" },
            ].map((item) => (
              <div key={item.title} className="group flex min-h-[88px] items-center gap-3 rounded-[18px] border border-white/90 bg-white/95 p-3.5 shadow-[0_10px_28px_rgba(13,38,96,0.1)] transition-all duration-300 hover:-translate-y-1 hover:shadow-card lg:min-h-[124px] lg:gap-5 lg:rounded-[22px] lg:px-7">
                <span className={`grid h-11 w-11 shrink-0 rounded-full ${item.bg} ${item.tone} place-items-center transition-transform duration-300 group-hover:scale-110 lg:h-16 lg:w-16`}>
                  <TrustCardIcon type={item.icon} />
                </span>
                <div className="min-w-0 text-[13px] leading-tight lg:text-[17px]">
                  <div className="font-bold leading-snug text-tn-ink">{item.title}</div>
                  <div className="text-tn-muted lg:mt-1">{item.subtitle}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="relative bg-gradient-to-r from-tn-blue-deep via-tn-blue to-[#1769ee] py-5 text-white lg:py-8">
            <div className="tn-container mx-0 max-w-none grid gap-4 px-5 sm:grid-cols-2 lg:grid-cols-4 lg:px-14 xl:px-20">
              <div className="flex items-center gap-3 border-white/30 sm:border-r lg:pl-5">
                <span className="text-2xl">👥</span>
                <span><strong className="block text-xl leading-none"><AnimatedNumber value={vendorCount} />+</strong><small className="text-white/80">Verified Vendors</small></span>
              </div>
              <div className="flex items-center gap-3 border-white/30 sm:border-r lg:pl-5">
                <span className="text-2xl">▦</span>
                <span><strong className="block text-xl leading-none"><AnimatedNumber value={categories.length} />+</strong><small className="text-white/80">Service Categories</small></span>
              </div>
              <div className="flex items-center gap-3 border-white/30 lg:border-r lg:pl-5">
                <span className="text-2xl">⌖</span>
                <span><strong className="block text-base leading-none">Your Town</strong><small className="text-white/80">{city || "Nearby"}</small></span>
              </div>
              <div className="flex items-center gap-3 lg:pl-5">
                <span className="text-2xl">◉</span>
                <span><strong className="block text-base leading-none">Dedicated Support</strong><small className="text-white/80">For a hassle-free experience</small></span>
              </div>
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
            <div className="mb-[28px] flex flex-wrap items-end justify-between gap-5">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-gradient-to-r from-amber-50 to-emerald-50 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-tn-amber shadow-sm animate-fade-in-up">
                  <span aria-hidden="true">🔥</span> Explore Our Top Services
                </span>
                <h2 className="mt-3.5 font-display text-[29px] font-bold tracking-tight text-tn-blue-deep animate-fade-in-up delay-100 sm:text-[34px]">
                  Popular Services <span className="relative text-tn-blue">Near You<span aria-hidden="true" className="absolute -bottom-2 left-0 h-1.5 w-full -rotate-2 rounded-full bg-tn-amber" /></span>
                </h2>
                <p className="mt-2 max-w-[52ch] text-[14px] leading-relaxed text-tn-muted animate-fade-in-up delay-200">
                  Verified local professionals ready to help with your everyday needs.
                </p>
              </div>
              <Link
                href="/services"
                className="tn-btn hidden border border-tn-blue bg-white px-[18px] py-2 text-[12px] font-semibold text-tn-blue-deep shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-tn-blue-tint hover:shadow-card sm:inline-flex"
              >
                <GridIcon className="h-4 w-4" /> View All Services <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-[22px] sm:grid-cols-2 xl:grid-cols-3">
              {featuredCategories.length === 0 ? (
                <p className="text-sm text-tn-muted">
                  {city ? `No services are available in ${city} yet.` : "Select your city to see available services."}
                </p>
              ) : null}
              {featuredCategories.map((item) => {
                const normalizedLabel = item.label.toLowerCase();
                const isTransport = item.bookingType === "transport" || normalizedLabel === "transport services" || normalizedLabel === "transport";
                const imageSrc = categoryImages[item.label] || item.image;
                const highlights = serviceHighlights.get(normalizedLabel) || (Array.isArray(item.highlights) ? item.highlights.slice(0, 3) : []);
                const visual = normalizedLabel.includes("plumb")
                  ? { theme: "from-blue-100 via-blue-50 to-sky-100", accent: "bg-blue-600", icon: "plumbing" }
                  : normalizedLabel.includes("electrical")
                    ? { theme: "from-amber-100 via-yellow-50 to-orange-100", accent: "bg-amber-500", icon: "electrical" }
                    : normalizedLabel.includes("ac repair")
                      ? { theme: "from-slate-100 via-blue-50 to-sky-100", accent: "bg-blue-600", icon: "ac" }
                      : normalizedLabel.includes("appliance")
                        ? { theme: "from-purple-100 via-fuchsia-50 to-violet-100", accent: "bg-purple-600", icon: "appliance" }
                        : normalizedLabel.includes("event")
                          ? { theme: "from-pink-100 via-rose-50 to-pink-50", accent: "bg-pink-600", icon: "event" }
                          : isTransport
                            ? { theme: "from-orange-50 via-rose-50 to-amber-50", accent: "bg-orange-500", icon: "transport" }
                            : { theme: "from-emerald-100 via-green-50 to-lime-100", accent: "bg-emerald-600", icon: item.icon };

                return (
                  <Link
                    key={item.label}
                    href={item.bookingType === "transport" || item.label === "Transport Services" ? "/transport" : `/services?category=${encodeURIComponent(item.label)}`}
                    style={{ animationDelay: "100ms" }}
                    className={`group relative grid min-h-[210px] grid-cols-1 gap-4 overflow-hidden rounded-[20px] border border-white/80 bg-gradient-to-br ${visual.theme} p-5 shadow-[0_10px_28px_-18px_rgba(13,38,96,0.35)] transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_20px_40px_-18px_rgba(5,84,251,0.34)] sm:h-[220px] sm:min-h-0 sm:grid-cols-[minmax(0,52fr)_minmax(0,48fr)] sm:gap-4 animate-fade-in-up`}
                  >
                    <div className="relative z-10 flex min-w-0 flex-col">
                      <div className="flex items-center gap-2">
                        <span className={`grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl ${visual.accent} text-white shadow-sm [&>svg]:h-5 [&>svg]:w-5`}><CategoryLineIcon type={visual.icon} /></span>
                        <h4 className="text-[20px] font-bold leading-tight text-tn-blue-deep">{item.label}</h4>
                      </div>
                      {highlights.length > 0 ? <ul className="mt-2 grid max-w-full gap-0.5 text-[14px] font-medium leading-[22px] text-tn-ink/80">
                        {highlights.map((highlight) => <li key={highlight} className="flex items-start gap-1.5"><span className="mt-0.5 grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full bg-tn-green text-[9px] font-bold leading-none text-white">✓</span><span>{highlight}</span></li>)}
                      </ul> : !isTransport ? <p className="mt-2 max-w-full text-[12px] leading-relaxed text-tn-muted">{item.meta}</p> : null}

                      <div className={`relative z-10 mt-auto inline-flex min-h-9 w-fit items-center gap-1 rounded-full ${visual.accent} px-4 py-1.5 text-[13px] font-semibold text-white shadow-sm transition-opacity group-hover:opacity-90`}>
                        Book Now
                        <ArrowRightIcon className="h-[14px] w-[14px] transition-transform duration-300 group-hover:translate-x-1.5" />
                      </div>
                    </div>

                    <div className={`relative -mr-5 -mb-5 min-h-[150px] min-w-0 self-end overflow-hidden rounded-tl-[70px] rounded-br-[18px] bg-white/25 transition-transform duration-300 group-hover:scale-105 before:absolute before:-right-12 before:top-[-18%] before:h-[145%] before:w-[125%] before:rounded-l-[48%] before:bg-white/35 sm:h-full sm:min-h-0 ${isTransport ? "" : ""}`}>
                      {imageSrc ? (
                        <img src={imageSrc} alt={item.label} className="relative z-10 block h-[150px] w-full object-contain object-bottom sm:h-full" loading="eager" />
                      ) : (
                        <div className="grid h-[150px] place-items-center text-tn-blue [&>svg]:h-10 [&>svg]:w-10 sm:h-full">
                          <CategoryLineIcon type={visual.icon} />
                        </div>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>

            {transportEnabled && transportVehicles.length > 0 ? (
              <section className="relative mt-7 w-full min-w-0 max-w-full overflow-hidden rounded-[24px] border border-blue-100 bg-blue-50 shadow-[0_12px_30px_-20px_rgba(5,84,251,0.45)] sm:mt-8">
                <img src="/transport/city-road-skyline-transparent.png" alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full object-cover object-bottom" />

                <div className="relative z-10 grid gap-3 p-3.5 sm:hidden">
                  <div className="text-center">
                    <h3 className="flex items-center justify-center gap-2 text-[20px] font-bold leading-tight text-tn-blue-deep">
                      <span className="grid h-7 w-7 place-items-center text-tn-blue" aria-hidden="true"><CategoryLineIcon type="transport" /></span> Book Your Ride
                    </h3>
                    <p className="mt-1 text-[17px] font-bold text-tn-blue">Transport Services</p>
                    <p className="mx-auto mt-2 max-w-[30ch] text-[13px] leading-snug text-tn-ink/80">Affordable, safe and convenient local transport in your city.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {transportVehicles.slice(0, 4).map((vehicle) => {
                      const image = transportVehicleImage(vehicle.label);
                      return (
                        <div key={vehicle.id} className="grid min-h-[108px] min-w-0 grid-rows-[76px_auto] rounded-[14px] bg-white/95 px-2 py-1.5 text-center shadow-sm">
                          <div className="grid min-h-0 place-items-center overflow-hidden">
                            {image ? <img src={image} alt="" className="h-full w-full object-contain object-center" loading="eager" /> : <span className="px-1 text-xs text-tn-muted">{vehicle.label}</span>}
                          </div>
                          <p className="mt-1.5 truncate text-[12px] font-semibold text-tn-ink" title={vehicle.label}>{vehicle.label}</p>
                        </div>
                      );
                    })}
                  </div>
                  <Link href="/transport" className="relative z-20 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-tn-blue px-4 py-2.5 text-[14px] font-bold text-white shadow-sm">
                    Book Transport Now <ArrowRightIcon className="ml-1 h-4 w-4" />
                  </Link>
                </div>

                <div className="relative hidden aspect-[3/1] min-h-[250px] sm:block">
                  <img src="/transport/book-your-ride-banner-transparent.png" alt="Book Your Ride Transport Services" className="absolute inset-0 z-10 h-full w-full object-contain" loading="eager" />
                  <span className="pointer-events-none absolute right-[7%] top-[22%] z-20 hidden h-7 w-6 -translate-y-1/2 place-items-center text-rose-500 drop-shadow-md lg:grid" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-full w-full">
                      <path d="M12 22s7-6.1 7-12A7 7 0 1 0 5 10c0 5.9 7 12 7 12Z" />
                      <circle cx="12" cy="10" r="2.7" fill="white" />
                    </svg>
                  </span>
                  <Link href="/transport" aria-label="Book Transport Now" className="absolute inset-0 z-30" />
                </div>
                <div className="pointer-events-none absolute -bottom-16 -left-8 h-28 w-[56%] rotate-[4deg] rounded-[50%] bg-white/70" />
                <div className="pointer-events-none absolute -right-10 bottom-[-62px] h-32 w-[60%] rotate-[-5deg] rounded-[50%] bg-white/70" />
              </section>
            ) : null}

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
