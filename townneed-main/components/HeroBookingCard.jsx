"use client";

import Link from "next/link";
import { ChevronDown, Grid2x2, MapPin, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { saveServiceCity, SERVICE_CITY_CHANGED } from "@/lib/service-city";

export function HeroBookingCard({ cities = [], city = "", categories = [], popularCategories = [] }) {
  const router = useRouter();
  const [selectedCity, setSelectedCity] = useState(city);
  const serviceOptions = popularCategories.length ? popularCategories : categories;
  const isTransport = (label) => {
    const category = categories.find((item) => item.label === label);
    return category?.bookingType === "transport" || label === "Transport Services";
  };

  useEffect(() => {
    setSelectedCity(city);
  }, [city]);

  useEffect(() => {
    const handleCityEvent = (event) => setSelectedCity(event.detail || "");
    window.addEventListener(SERVICE_CITY_CHANGED, handleCityEvent);
    return () => window.removeEventListener(SERVICE_CITY_CHANGED, handleCityEvent);
  }, []);

  function handleCityChange(event) {
    const value = event.target.value;
    setSelectedCity(value);
    saveServiceCity(value);
    window.dispatchEvent(new CustomEvent(SERVICE_CITY_CHANGED, { detail: value }));
    router.refresh();
  }

  return (
    <div className="w-full rounded-[22px] border border-white bg-white/95 p-3 shadow-[0_18px_40px_rgba(5,84,251,0.16)] backdrop-blur-md sm:p-4 lg:rounded-[26px] lg:p-6">
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
        <label className="min-w-0">
          <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-tn-ink lg:text-[14px]"><MapPin className="h-3.5 w-3.5 text-tn-blue lg:h-5 lg:w-5" /> Select City</span>
          <span className="relative block">
            <select value={selectedCity} onChange={handleCityChange} className="h-10 w-full appearance-none rounded-[10px] border border-tn-border bg-white px-3 pr-8 text-[13px] font-semibold text-tn-ink outline-none transition-colors focus:border-tn-blue focus:ring-2 focus:ring-tn-blue/10 lg:h-14 lg:rounded-[14px] lg:px-4 lg:text-[17px]">
              <option value="">Select City</option>
              {cities.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tn-muted" />
          </span>
        </label>

        <label className="min-w-0">
          <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-tn-ink lg:text-[14px]"><Grid2x2 className="h-3.5 w-3.5 text-tn-blue lg:h-5 lg:w-5" /> Choose a Service</span>
          <span className="relative block">
            <select defaultValue="" onChange={(event) => { if (event.target.value) router.push(isTransport(event.target.value) ? "/transport" : `/services?category=${encodeURIComponent(event.target.value)}`); }} className="h-10 w-full appearance-none rounded-[10px] border border-tn-border bg-white px-3 pr-8 text-[13px] font-semibold text-tn-ink outline-none transition-colors focus:border-tn-blue focus:ring-2 focus:ring-tn-blue/10 lg:h-14 lg:rounded-[14px] lg:px-4 lg:text-[17px]">
              <option value="">Select Service</option>
              {serviceOptions.map((item) => <option key={item.label} value={item.label}>{item.label}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tn-muted" />
          </span>
        </label>

        <Link href="/services" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-tn-blue px-5 text-[13px] font-bold text-white shadow-[0_10px_22px_-8px_rgba(5,84,251,0.6)] transition-all hover:-translate-y-0.5 hover:bg-tn-blue-deep sm:col-span-2 lg:col-span-1 lg:min-h-14 lg:min-w-[230px] lg:rounded-[14px] lg:text-[17px]">
          <Search className="h-4 w-4 lg:h-5 lg:w-5" /> Book a Service
        </Link>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-tn-border/70 pt-2.5">
        <span className="mr-1 text-[11px] font-semibold text-tn-muted lg:text-[15px]">Popular:</span>
        {popularCategories.slice(0, 5).map((item) => (
          <Link key={item.label} href={isTransport(item.label) ? "/transport" : `/services?category=${encodeURIComponent(item.label)}`} className="rounded-full border border-tn-border bg-tn-bg/50 px-2.5 py-1 text-[11px] font-semibold text-tn-blue-deep transition-colors hover:border-tn-blue hover:bg-tn-blue-tint lg:px-4 lg:py-2 lg:text-[14px]">
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
