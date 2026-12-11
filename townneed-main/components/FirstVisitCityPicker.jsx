"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, MapPin, Search } from "lucide-react";
import { apiJson } from "@/lib/api";
import { readServiceCity, saveServiceCity, SERVICE_CITY_CHANGED } from "@/lib/service-city";

export function FirstVisitCityPicker() {
  const dialogRef = useRef(null);
  const router = useRouter();
  const [cities, setCities] = useState([]);
  const [city, setCity] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef(null);

  const filteredCities = useMemo(() => {
    const isSelectedValueBeingDisplayed = isOpen && city && query === city;
    const normalizedQuery = isSelectedValueBeingDisplayed ? "" : query.trim().toLowerCase();
    return cities.filter((name) => !normalizedQuery || name.toLowerCase().includes(normalizedQuery));
  }, [cities, city, isOpen, query]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const savedCity = readServiceCity(document.cookie);
    if (!savedCity && !dialog.open) dialog.showModal();

    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiJson("/api/v1/customer/cities", {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]),
    }).then(({ data }) => {
      if (!controller.signal.aborted) {
        const available = Array.isArray(data) ? data.map((item) => typeof item === "string" ? item : item.name).filter(Boolean) : [];
        setCities(available);
        if (savedCity && !available.some((name) => name.toLowerCase() === savedCity.toLowerCase())) {
          saveServiceCity("");
          setCity("");
          setQuery("");
          if (!dialog.open) dialog.showModal();
          window.dispatchEvent(new CustomEvent(SERVICE_CITY_CHANGED, { detail: "" }));
        }
        setError("");
      }
    }).catch(() => {
      if (!controller.signal.aborted) setError("Could not load cities.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [attempt]);

  function confirmCity(event) {
    event.preventDefault();
    if (!cities.includes(city)) return;

    saveServiceCity(city);
    dialogRef.current.close();
    window.dispatchEvent(new CustomEvent(SERVICE_CITY_CHANGED, { detail: city }));
    router.refresh();
  }

  function chooseCity(name) {
    setCity(name);
    setQuery(name);
    setIsOpen(false);
    setActiveIndex(-1);
  }

  function handleQueryChange(event) {
    setQuery(event.target.value);
    setCity("");
    setIsOpen(true);
    setActiveIndex(0);
  }

  function handleInputKeyDown(event) {
    if (event.key === "Escape") {
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setIsOpen(true);
      if (filteredCities.length) {
        setActiveIndex((current) => {
          const direction = event.key === "ArrowDown" ? 1 : -1;
          return (current + direction + filteredCities.length) % filteredCities.length;
        });
      }
      return;
    }

    if (event.key === "Enter" && isOpen && filteredCities.length) {
      event.preventDefault();
      chooseCity(filteredCities[Math.max(activeIndex, 0)]);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="welcome-city-title"
      aria-describedby="welcome-city-description"
      onCancel={(event) => event.preventDefault()}
      className="m-auto w-[min(92vw,500px)] rounded-[24px] border border-slate-200/90 bg-white p-5 text-tn-ink shadow-[0_24px_80px_rgba(13,38,96,0.2)] backdrop:bg-slate-950/55 backdrop:backdrop-blur-sm sm:p-8"
    >
      <form onSubmit={confirmCity} className="animate-[cityPickerIn_240ms_ease-out]">
        <div className="mb-5 flex justify-center">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-tn-blue-tint text-tn-blue-deep ring-8 ring-tn-blue-tint/45">
            <MapPin aria-hidden="true" className="h-8 w-8" strokeWidth={2.4} />
          </div>
        </div>
        <div className="text-center">
          <h2 id="welcome-city-title" className="font-display text-[25px] font-bold tracking-[-0.02em] text-tn-blue-deep">
            Select Your City
          </h2>
          <p id="welcome-city-description" className="mx-auto mt-2 whitespace-nowrap text-[clamp(11px,3.2vw,13px)] leading-6 text-tn-muted">
            Discover trusted services and professionals near you.
          </p>
        </div>

        <div className="mt-7">
          <label htmlFor="welcome-city" className="mb-2 block text-[13px] font-semibold text-tn-ink">Service city</label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-tn-faint" />
            <input
              ref={inputRef}
              id="welcome-city"
              role="combobox"
              aria-autocomplete="list"
              aria-controls="welcome-city-options"
              aria-expanded={isOpen}
              aria-activedescendant={activeIndex >= 0 ? `welcome-city-option-${activeIndex}` : undefined}
              value={query}
              onChange={handleQueryChange}
              onFocus={() => setIsOpen(true)}
              onKeyDown={handleInputKeyDown}
              disabled={loading || !cities.length}
              placeholder={loading ? "Loading cities..." : "Search or select your city"}
              className="h-[46px] w-full rounded-[13px] border border-slate-200 bg-white pl-11 pr-11 text-sm text-tn-ink outline-none transition-all placeholder:text-tn-faint hover:border-slate-300 focus:border-tn-blue focus:ring-4 focus:ring-tn-blue/10 disabled:cursor-not-allowed disabled:bg-slate-50"
            />
            <button
              type="button"
              aria-label={isOpen ? "Close city options" : "Open city options"}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setIsOpen((current) => !current);
                inputRef.current?.focus();
              }}
              className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-tn-muted transition-colors hover:bg-tn-blue-tint hover:text-tn-blue-deep focus:outline-none focus:ring-2 focus:ring-tn-blue/20"
            >
              <ChevronDown aria-hidden="true" className={`h-[18px] w-[18px] transition-transform ${isOpen ? "rotate-180" : ""}`} />
            </button>
            {isOpen && !loading && cities.length ? (
              <div id="welcome-city-options" role="listbox" className="absolute z-10 mt-2 max-h-52 w-full overflow-y-auto rounded-[14px] border border-slate-200 bg-white p-1.5 shadow-[0_16px_36px_rgba(13,38,96,0.14)]">
                {filteredCities.length ? filteredCities.map((name, index) => (
                  <button
                    key={name}
                    id={`welcome-city-option-${index}`}
                    type="button"
                    role="option"
                    aria-selected={city === name}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => chooseCity(name)}
                    className={`flex w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-left text-sm text-tn-ink transition-colors focus:outline-none ${activeIndex === index ? "bg-tn-blue-tint" : "hover:bg-tn-blue-tint"}`}
                  >
                    <span>{name}</span>
                    {city === name ? <Check aria-hidden="true" className="h-4 w-4 text-tn-blue" /> : null}
                  </button>
                )) : <p className="px-3 py-3 text-sm text-tn-muted">No cities match your search.</p>}
              </div>
            ) : null}
          </div>
        </div>

        {!loading && cities.length ? (
          <div className="mt-5">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-tn-faint">Popular cities</p>
            <div className="flex flex-wrap gap-2">
              {cities.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => chooseCity(name)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] font-semibold transition-all focus:outline-none focus:ring-4 focus:ring-tn-blue/10 ${city === name ? "border-tn-blue bg-tn-blue text-white shadow-card" : "border-slate-200 bg-white text-tn-blue-deep hover:border-tn-blue/40 hover:bg-tn-blue-tint"}`}
                >
                  {city === name ? <Check aria-hidden="true" className="h-3.5 w-3.5" /> : null}
                  {name}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {!loading && !cities.length ? (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-[12px] bg-tn-red-tint px-3 py-2.5 text-sm">
            <p role="status" className="text-tn-muted">{error || "Service cities are not available yet."}</p>
            <button type="button" onClick={() => setAttempt((current) => current + 1)} className="font-semibold text-tn-blue-deep">Retry</button>
          </div>
        ) : null}

        <button type="submit" disabled={!city || loading} className="tn-btn tn-btn-primary mt-6 h-[46px] w-full rounded-[13px] text-[14px] shadow-card transition-all hover:-translate-y-0.5 hover:shadow-deep disabled:cursor-not-allowed disabled:translate-y-0 disabled:opacity-45">
          Continue
        </button>
        <p className="mt-3 text-center text-xs text-tn-faint">You can change your city anytime.</p>
      </form>
    </dialog>
  );
}
