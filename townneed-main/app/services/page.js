"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Bug, Cog, Hammer, LayoutGrid, PaintBucket, ShieldCheck, Snowflake, Sparkles, Wrench, Zap } from "lucide-react";
import { CustomerChrome } from "@/components/CustomerChrome";
import { apiJson } from "@/lib/api";
import { ServiceCitySelect } from "@/components/ServiceCitySelect";
import { readServiceCity, SERVICE_CITY_CHANGED } from "@/lib/service-city";
import { categories as fallbackCategories, categoryImages } from "@/lib/site-data";

const fallbackServices = [];

function isTransportCategory(category) {
  const label = String(category?.categoryLabel || category?.label || category?.name || "").trim().toLowerCase();
  return category?.bookingType === "transport" || label === "transport" || label === "transport services";
}

function ArrowRightIcon({ className }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className}>
      <path d="M4 10h12M11 5l5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const CATEGORY_ICONS = {
  plumbing: Wrench,
  electrical: Zap,
  cleaning: Sparkles,
  ac: Snowflake,
  carpentry: Hammer,
  pest: Bug,
  appliance: Cog,
  painting: PaintBucket,
};

function CategoryIcon({ icon, className }) {
  const Icon = CATEGORY_ICONS[icon] || LayoutGrid;
  return <Icon className={className} />;
}

function formatMoney(value) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return `Rs ${parsed.toLocaleString("en-IN")}`;
}

function ServiceCard({ item, categoryIconMap, city }) {
  const bookingParams = new URLSearchParams({
    service: item.categoryLabel,
    serviceName: item.name,
    serviceId: String(item.id),
    city,
  });
  const isTransportService = item.bookingType === "transport"
    || item.categoryLabel === "Transport Services"
    || item.categoryLabel === "Transport"
    || item.name === "Transport Services"
    || Boolean(item.transportSubcategoryId);
  const bookingHref = isTransportService
    ? "/transport" + (item.transportSubcategoryId ? `?subcategory=${item.transportSubcategoryId}` : "")
    : `/booking?${bookingParams}`;
  const photoSrc = item.image || categoryImages[item.categoryLabel];
  const categoryIcon = categoryIconMap[item.categoryLabel];
  const price = formatMoney(item.price);
  const mrp = formatMoney(item.mrp);

  return (
    <div className={`group relative overflow-hidden flex flex-col gap-5 rounded-[24px] border border-tn-border bg-white p-4 shadow-[0_1px_2px_rgba(16,19,26,0.05)] transition-all duration-300 hover:-translate-y-2 hover:border-tn-blue/40 hover:shadow-[0_24px_50px_-18px_rgba(5,84,251,0.28)] animate-fade-in-up sm:flex-row sm:items-center sm:p-0 ${isTransportService ? "cursor-pointer" : ""}`} onClick={(event) => { if (isTransportService && !event.target.closest("a,button")) window.location.assign(bookingHref); }}>
      <div className="w-full sm:w-auto sm:shrink-0">
        <div className="relative w-full overflow-hidden rounded-[20px] bg-gradient-to-br from-tn-blue to-tn-blue-deep shadow-[0_10px_22px_-8px_rgba(5,84,251,0.5)] sm:w-[220px]">
          {photoSrc ? (
            <img
              src={photoSrc}
              alt={item.name}
              className="block h-auto w-full transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div className="grid aspect-square w-full place-items-center font-display text-[22px] font-bold text-white">
              {item.name?.slice(0, 2).toUpperCase() || "TN"}
            </div>
          )}
          {photoSrc ? (
            <span className="absolute bottom-1.5 left-1.5 grid h-7 w-7 place-items-center rounded-[9px] bg-white text-tn-blue shadow-sm">
              <CategoryIcon icon={categoryIcon} className="h-4 w-4" />
            </span>
          ) : null}
        </div>
      </div>

      <div className="min-w-0 flex-1 sm:py-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <h4 className="text-[19px] font-bold leading-snug text-tn-ink sm:text-[22px] sm:leading-normal">{isTransportService ? <Link href={bookingHref} className="hover:text-tn-blue">{item.name}</Link> : item.name}</h4>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13.5px] font-semibold text-tn-blue-deep sm:mt-1">
          <span>{item.categoryLabel}</span>
          {(item.subcategoryLabels || []).map((label) => (
            <span key={label} className="inline-flex rounded-full border border-tn-blue-tint-2 bg-tn-blue-tint px-3 py-1 font-mono text-[11.5px] font-semibold text-tn-blue-deep">
              {label}
            </span>
          ))}
        </div>

        {item.description ? <p className="mt-2 max-w-[52ch] text-[13.5px] text-tn-muted">{item.description}</p> : null}

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-tn-green-deep">
          <span>✔ Verified</span>
          <span className="text-tn-border">&middot;</span>
          <span>🛡 Background Checked</span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-dashed border-tn-border/70 pt-3 text-[12.5px] text-tn-muted">
          {price ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="font-mono text-[15px] font-bold text-tn-ink">{price}</span>
              {mrp ? <span className="font-mono text-[12.5px] text-tn-faint line-through">{mrp}</span> : null}
            </span>
          ) : null}
          <span>
            Payment: <span className="font-semibold text-tn-ink">After service completion</span>
          </span>
          <span className="inline-flex items-center gap-1">
            📍 <span className="font-semibold text-tn-ink">Nearest verified vendor will be assigned</span>
          </span>
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end sm:px-3">
        <Link
          href={bookingHref}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-tn-blue to-tn-blue-deep px-7 py-3 text-[14.5px] font-bold text-white shadow-[0_10px_24px_-8px_rgba(5,84,251,0.5)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-10px_rgba(5,84,251,0.6)] sm:w-auto"
        >
          Book Now
          <ArrowRightIcon className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
        </Link>
        <span className="text-center text-[12px] font-semibold text-tn-muted sm:text-right">⚡ Responds in ~5 min</span>
        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-tn-green-deep">
          <ShieldCheck className="h-3.5 w-3.5" />
          100% Secure Service
        </span>
      </div>
    </div>
  );
}

function ServicesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [services, setServices] = useState(fallbackServices);
  const [categories, setCategories] = useState(fallbackCategories);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [loading, setLoading] = useState(true);
  const [cities, setCities] = useState([]);
  const [city, setCity] = useState("");
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [citiesError, setCitiesError] = useState("");
  const [servicesError, setServicesError] = useState("");
  const total = services.length;
  const urlCategory = searchParams.get("category") || "all";

  useEffect(() => {
    setSelectedCategory(urlCategory);
  }, [urlCategory]);

  useEffect(() => {
    if (urlCategory !== "all" && isTransportCategory({ label: urlCategory })) {
      router.replace("/transport");
    }
  }, [router, urlCategory]);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };

    const savedCity = readServiceCity(document.cookie);
    apiJson("/api/v1/customer/cities", options).then(({ data }) => {
      const supported = Array.isArray(data) ? data.map((item) => typeof item === "string" ? item : item.name).filter(Boolean) : [];
      setCities(supported.length ? supported : (savedCity ? [savedCity] : []));
      const selected = supported.find((name) => name.toLowerCase() === savedCity.toLowerCase()) || savedCity || "";
      setLoading(Boolean(selected));
      setCity(selected);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setCities(savedCity ? [savedCity] : []);
        setCity(savedCity || "");
        setLoading(Boolean(savedCity));
        setCitiesError("Could not load service cities.");
      }
    }).finally(() => {
      if (!controller.signal.aborted) setCitiesLoading(false);
    });

    apiJson("/api/v1/meta", options).then((result) => {
      if (result.categories?.length) setCategories(result.categories.filter((category) => !isTransportCategory(category)));
    }).catch(() => {});

    function applyFirstCity(event) {
      setLoading(true);
      setCity(event.detail);
    }
    window.addEventListener(SERVICE_CITY_CHANGED, applyFirstCity);

    return () => {
      controller.abort();
      window.removeEventListener(SERVICE_CITY_CHANGED, applyFirstCity);
    };
  }, []);

  useEffect(() => {
    if (!city) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    apiJson(`/api/v1/services?city=${encodeURIComponent(city)}`, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setServices(Array.isArray(data) ? data.filter((service) => !isTransportCategory(service)) : fallbackServices);
      })
      .catch(() => {
        if (!controller.signal.aborted) setServicesError("Could not load services for this city.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [city]);

  function handleCityChange(value) {
    setServices(fallbackServices);
    setServicesError("");
    setLoading(Boolean(value));
    setCity(value);
    window.dispatchEvent(new CustomEvent(SERVICE_CITY_CHANGED, { detail: value }));
    handleCategorySelect("all");
  }

  const filteredServices = useMemo(() => {
    if (selectedCategory === "all") {
      return services;
    }

    return services.filter((service) => String(service.categoryLabel || "").trim() === selectedCategory);
  }, [selectedCategory, services]);

  const filterChips = useMemo(() => {
    const categoriesWithServices = new Set(services.map((service) => String(service.categoryLabel || "").trim()));

    return [
      { value: "all", label: "All", icon: null },
      ...categories
        .filter((category) => categoriesWithServices.has(category.label))
        .map((category) => ({
          value: category.label,
          label: category.label,
          icon: category.icon,
        })),
    ];
  }, [categories, services]);

  const categoryIconMap = useMemo(() => {
    const map = {};
    categories.forEach((category) => {
      map[category.label] = category.icon;
    });
    return map;
  }, [categories]);

  function handleCategorySelect(value) {
    setSelectedCategory(value);

    if (value === "all") {
      router.replace("/services", { scroll: false });
      return;
    }

    if (isTransportCategory(categories.find((category) => category.label === value))) {
      router.push("/transport");
      return;
    }
    router.replace(`/services?category=${encodeURIComponent(value)}`, { scroll: false });
  }

  const filterScrollRef = useRef(null);
  const filterDrag = useRef({ isDown: false, startX: 0, scrollLeft: 0 });

  function handleFilterDragStart(event) {
    const el = filterScrollRef.current;
    if (!el) return;
    filterDrag.current = { isDown: true, startX: event.pageX - el.offsetLeft, scrollLeft: el.scrollLeft };
  }

  function handleFilterDragMove(event) {
    const el = filterScrollRef.current;
    if (!el || !filterDrag.current.isDown) return;
    event.preventDefault();
    const x = event.pageX - el.offsetLeft;
    el.scrollLeft = filterDrag.current.scrollLeft - (x - filterDrag.current.startX);
  }

  function handleFilterDragEnd() {
    filterDrag.current.isDown = false;
  }

  return (
    <CustomerChrome active="services" showFooter={false}>
      <main className="pb-24">
        <div className="relative overflow-hidden bg-gradient-to-b from-tn-blue-tint/30 via-white to-white pb-2">
          <div className="pointer-events-none absolute -left-20 top-0 h-64 w-64 rounded-full bg-tn-blue/10 blur-[90px]" />
          <div className="pointer-events-none absolute -right-16 top-10 h-64 w-64 rounded-full bg-tn-green/10 blur-[100px]" />
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.05]"
            style={{
              backgroundImage: "radial-gradient(theme(colors.tn-border) 1.5px, transparent 1.5px)",
              backgroundSize: "26px 26px",
              maskImage: "radial-gradient(50rem 20rem at 30% 0%, black, transparent)",
            }}
          />

          <div className="tn-container relative pt-7">
            <div className="mb-3 flex items-center gap-1.5 text-[12.5px] font-semibold text-tn-muted">
              <Link href="/" className="transition-colors hover:text-tn-blue-deep">
                🏠 Home
              </Link>
              <span>/</span>
              <span className="text-tn-blue-deep">Services</span>
            </div>

            <div className="flex flex-col gap-5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-6">
              <div>
                <h1 className="font-display text-[34px] font-bold tracking-tight text-tn-blue-deep sm:text-[40px] lg:text-[48px]">
                  Our Services
                </h1>
                <p className="mt-2 max-w-[52ch] text-[15.5px] text-tn-muted">
                  Verified home services available in your area today.
                </p>
              </div>

              <ServiceCitySelect cities={cities} city={city} onChange={handleCityChange} loading={citiesLoading} error={citiesError} className="order-2 sm:order-none" />

              <div className="order-3 flex w-full flex-wrap gap-2.5 sm:order-none sm:w-auto">
                <span className="inline-flex items-center gap-2 rounded-full border border-tn-green-tint-2 bg-tn-green-tint px-4 py-2 font-mono text-[12.5px] font-semibold text-tn-green-deep">
                  🧰 {total} Services Available
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-tn-blue-tint-2 bg-white px-4 py-2 font-mono text-[12.5px] font-semibold text-tn-blue-deep shadow-sm">
                  ⚡ Same Day Service
                </span>
              </div>
            </div>

            <p className="mt-4 text-[13px] text-tn-muted">
              {city && (loading ? "Loading services..." : `${filteredServices.length} of ${total} services available in ${city}`)}
            </p>
          </div>
        </div>

        <div className="tn-container pt-6">
          <div className="relative mb-6">
            <div
              ref={filterScrollRef}
              onMouseDown={handleFilterDragStart}
              onMouseMove={handleFilterDragMove}
              onMouseUp={handleFilterDragEnd}
              onMouseLeave={handleFilterDragEnd}
              className="flex flex-nowrap cursor-grab gap-3 overflow-x-auto overscroll-x-contain scroll-smooth pt-1 pb-2 active:cursor-grabbing [-webkit-overflow-scrolling:touch] [touch-action:pan-x] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {filterChips.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => handleCategorySelect(item.value)}
                  className={`inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-5 font-mono text-[13px] font-semibold transition-all duration-300 hover:-translate-y-0.5 ${
                    selectedCategory === item.value
                      ? "border-tn-blue bg-tn-blue text-white shadow-[0_10px_24px_-10px_rgba(5,84,251,0.5)]"
                      : "border-tn-border bg-white text-tn-muted hover:border-tn-blue hover:text-tn-blue-deep hover:shadow-sm"
                  }`}
                >
                  <CategoryIcon icon={item.icon} className="h-4 w-4" />
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-5">
            {filteredServices.map((item) => (
              <ServiceCard key={item.id} item={item} categoryIconMap={categoryIconMap} city={city} />
            ))}
            {!citiesLoading && !loading && filteredServices.length === 0 ? (
              <div className="rounded-[14px] border border-dashed border-tn-border bg-tn-surface p-5 text-[13px] text-tn-muted">
                {servicesError || (!city ? "Select your city to see available services." : filteredServices.length === 0 && total > 0 ? "No services found for this category." : `No services are available in ${city} yet.`)}
              </div>
            ) : null}
          </div>
        </div>

        <div className="tn-container mt-8 border-t border-tn-border pt-5 text-[12.5px] text-tn-muted">
          <div className="flex flex-wrap justify-between gap-2">
            <span>Copyright 2026 TownNeed. All rights reserved.</span>
            <span>Our team confirms every detail with you before any work begins</span>
          </div>
        </div>
      </main>
    </CustomerChrome>
  );
}

export default function ServicesPage() {
  return (
    <Suspense fallback={null}>
      <ServicesContent />
    </Suspense>
  );
}
