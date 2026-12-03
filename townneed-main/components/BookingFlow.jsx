"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { bookingSlots, bookingSteps, GENERIC_ISSUE_PLACEHOLDER, matchServicePlaceholder } from "@/lib/site-data";
import { apiFetch } from "@/lib/api";
import { CUSTOMER_AUTH_COOKIE, setBrowserCookie } from "@/lib/session";

function Stepper({ activeStep }) {
  return (
    <div className="mb-10 flex items-center justify-between gap-2 overflow-x-auto pb-2">
      {bookingSteps.map((step, index) => {
        const done = index < activeStep;
        const active = index === activeStep;
        return (
          <div key={step} className="flex flex-1 items-center last:flex-none">
            <div className="flex items-center gap-3">
              <div
                className={`grid h-[32px] w-[32px] shrink-0 place-items-center rounded-full text-[13px] font-bold transition-all duration-300 ${
                  active
                    ? "bg-tn-blue text-white ring-4 ring-tn-blue-tint"
                    : done
                      ? "bg-tn-green text-white"
                      : "bg-tn-border text-tn-muted"
                }`}
              >
                {index + 1}
              </div>
              <div className={`whitespace-nowrap text-[13.5px] font-semibold transition-colors duration-300 ${active ? "text-tn-blue-deep font-bold" : "text-tn-muted"}`}>
                {step}
              </div>
            </div>
            {index < bookingSteps.length - 1 ? <div className={`mx-4 h-[2px] min-w-[30px] flex-1 transition-colors duration-500 ${done ? "bg-tn-green" : "bg-tn-border"}`} /> : null}
          </div>
        );
      })}
    </div>
  );
}

function getCurrentDate() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function parseSlotEndHour(slot) {
  const match = /^(\d{1,2})-(\d{1,2})\s*(AM|PM)$/i.exec(String(slot).trim());
  if (!match) return null;

  const start = Number(match[1]);
  const end = Number(match[2]);
  const endMeridiem = match[3].toUpperCase();
  const startMeridiem = start > end ? (endMeridiem === "PM" ? "AM" : "PM") : endMeridiem;
  const startHour24 = start === 12 ? (startMeridiem === "AM" ? 0 : 12) : startMeridiem === "PM" ? start + 12 : start;
  const endHour24 = end === 12 ? (endMeridiem === "AM" ? 0 : 12) : endMeridiem === "PM" ? end + 12 : end;

  return endHour24 <= startHour24 ? endHour24 + 24 : endHour24;
}

function isSlotPast(slot, dateValue, now) {
  const today = getCurrentDate();
  if (dateValue > today) return false;
  if (dateValue < today) return true;

  const endHour = parseSlotEndHour(slot);
  if (endHour === null) return false;

  return now.getHours() + now.getMinutes() / 60 >= endHour;
}

const CATEGORY_FIELD_CONFIG = {
  waterTanker: [
    { key: "tankerCapacity", label: "Tanker Capacity", reviewLabel: "Capacity", type: "select", options: ["1000 L", "2000 L", "5000 L", "6000 L", "7000 L", "10000 L"], placeholder: "Select capacity" },
    { key: "waterType", label: "Water Type", type: "select", options: ["Normal Water", "Drinking Water", "Bore Water"], placeholder: "Select water type" },
    { key: "deliveryTime", label: "Delivery Time", reviewLabel: "Delivery", type: "select", options: ["Today", "Tomorrow", "Within 2 days"], placeholder: "Select delivery time" },
  ],
  plumbing: [
    { key: "issueType", label: "Issue Type", type: "select", options: ["Leak fixing", "Tap repair", "Tank fitting", "Other"], placeholder: "Select issue type" },
    { key: "issueDescription", label: "Description", type: "textarea", placeholder: "Describe the plumbing issue" },
  ],
  electrical: [
    { key: "electricalServiceType", label: "Service Type", type: "select", options: ["Wiring", "Switch repair", "Fan installation", "Other"], placeholder: "Select service type" },
  ],
  acRepair: [
    { key: "acType", label: "AC Type", type: "select", options: ["Split AC", "Window AC", "Central AC"], placeholder: "Select AC type" },
    { key: "acServiceType", label: "Service Type", type: "select", options: ["AC service", "Gas refill", "AC installation", "Repair"], placeholder: "Select service type" },
  ],
  homeCleaning: [
    { key: "cleaningType", label: "Cleaning Type", type: "select", options: ["Deep cleaning", "Bathroom cleaning", "Kitchen cleaning", "Full home cleaning"], placeholder: "Select cleaning type" },
    { key: "propertySize", label: "Property Size", type: "select", options: ["1 BHK", "2 BHK", "3 BHK", "4+ BHK"], placeholder: "Select property size" },
  ],
  painting: [
    { key: "paintingScope", label: "Interior/Exterior", type: "select", options: ["Interior", "Exterior", "Both"], placeholder: "Select scope" },
    { key: "areaSize", label: "Area Size", type: "select", options: ["Under 500 sqft", "500-1000 sqft", "1000-2000 sqft", "2000+ sqft"], placeholder: "Select area size" },
  ],
  applianceRepair: [
    { key: "applianceType", label: "Appliance Type", type: "select", options: ["Washing machine", "Refrigerator", "TV", "Microwave", "Other"], placeholder: "Select appliance type" },
    { key: "applianceBrand", label: "Brand", type: "text", placeholder: "E.g. LG, Samsung, Whirlpool" },
  ],
  carpentry: [
    { key: "carpentryWorkType", label: "Work Type", type: "select", options: ["Furniture repair", "Door fitting", "Shelf installation", "Other"], placeholder: "Select work type" },
  ],
  pestControl: [
    { key: "pestType", label: "Pest Type", type: "select", options: ["Cockroach", "Termite", "Rodent", "General pest control"], placeholder: "Select pest type" },
  ],
};

function resolveCategoryKey(serviceName) {
  const value = String(serviceName || "").toLowerCase();
  if (value.includes("tanker")) return "waterTanker";
  if (value.includes("plumb")) return "plumbing";
  if (value.includes("electric")) return "electrical";
  if (value.includes("ac ") || value.includes("air condition")) return "acRepair";
  if (value.includes("clean")) return "homeCleaning";
  if (value.includes("paint")) return "painting";
  if (value.includes("appliance")) return "applianceRepair";
  if (value.includes("carpentry") || value.includes("carpenter")) return "carpentry";
  if (value.includes("pest")) return "pestControl";
  return null;
}

function CategoryField({ field, value, error, onChange, onBlur }) {
  const id = `booking-${field.key}`;
  const fieldProps = {
    id,
    "aria-required": true,
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${id}-error` : undefined,
  };

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-[13px] font-semibold text-tn-ink">
        {field.label} <span className="text-[#EF4444]">*</span>
      </label>
      {field.type === "select" ? (
        <select {...fieldProps} value={value} onChange={(event) => onChange(event.target.value)} onBlur={onBlur} className="tn-input">
          <option value="" disabled>
            {field.placeholder}
          </option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : field.type === "textarea" ? (
        <textarea
          {...fieldProps}
          rows={3}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          placeholder={field.placeholder}
          className="tn-input resize-none"
        />
      ) : (
        <input
          {...fieldProps}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          placeholder={field.placeholder}
          className="tn-input"
        />
      )}
      {error ? <p id={`${id}-error`} className="mt-1.5 text-[12.5px] text-[#EF4444]">{error}</p> : null}
    </div>
  );
}

const TRUST_INFO = [
  {
    title: "Vendor Confirmation",
    description: "The assigned service provider will contact you shortly to confirm availability and understand your requirements.",
  },
  {
    title: "Service Assessment",
    description: "The vendor will review your requirements and explain the work before starting the service.",
  },
  {
    title: "Payment",
    description: "Payment will be made only after the service has been completed.",
  },
];

const NEXT_STEPS = [
  "Your booking request will be sent to a verified local service provider.",
  "The vendor will contact you to confirm your booking.",
  "The vendor will understand your requirements and explain the service.",
  "The work will begin only after your confirmation.",
  "Payment will be made after the service is completed.",
];

const BOOKING_INFO_TRUST_POINTS = [
  "Verified Local Service Providers",
  "Smart Vendor Assignment Based on Availability",
  "Transparent Booking Process",
  "Dedicated Customer Support",
  "Secure & Reliable Booking Experience",
];

function TrustIcon({ index }) {
  return (
    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#2563EB]/10 text-[#2563EB]">
      {index === 0 ? (
        <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]" aria-hidden="true">
          <path d="M4 12l5 5L20 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : index === 1 ? (
        <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
          <path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]" aria-hidden="true">
          <path d="M12 3l7 2.6v5.3c0 4.6-3 8.5-7 9.9-4-1.4-7-5.3-7-9.9V5.6L12 3z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}

export function BookingFlow({ vendorName = "", serviceName = "", bookedServiceName = "", city, serviceId }) {
  const router = useRouter();
  const serviceLabel = bookedServiceName || serviceName || "Home service visit";
  const vendorLabel = vendorName || "To be assigned";
  const [step, setStep] = useState(0);
  const [slots, setSlots] = useState(bookingSlots);
  const [selectedSlot, setSelectedSlot] = useState("11-1 PM");
  const [selectedDate, setSelectedDate] = useState(getCurrentDate);
  const [address, setAddress] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [locality, setLocality] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => new Date());
  const [touched, setTouched] = useState({ address: false, customerName: false, locality: false, contactNumber: false });
  const [categoryFieldValues, setCategoryFieldValues] = useState({});
  const [categoryTouched, setCategoryTouched] = useState({});

  const categoryKey = useMemo(() => resolveCategoryKey(serviceName), [serviceName]);
  const categoryFieldDefs = useMemo(() => CATEGORY_FIELD_CONFIG[categoryKey] || [], [categoryKey]);

  const setCategoryFieldValue = (key, value) => {
    setCategoryFieldValues((current) => ({ ...current, [key]: value }));
  };

  const markCategoryFieldTouched = (key) => {
    setCategoryTouched((current) => ({ ...current, [key]: true }));
  };

  const categoryFieldErrors = useMemo(() => {
    const errors = {};
    categoryFieldDefs.forEach((field) => {
      const value = categoryFieldValues[field.key] || "";
      errors[field.key] = categoryTouched[field.key] && !value.trim() ? `${field.label} is required.` : "";
    });
    return errors;
  }, [categoryFieldDefs, categoryFieldValues, categoryTouched]);

  const issuePlaceholder = useMemo(() => {
    for (const field of categoryFieldDefs) {
      const matched = matchServicePlaceholder(categoryFieldValues[field.key]);
      if (matched) return matched;
    }
    return matchServicePlaceholder(serviceName) || GENERIC_ISSUE_PLACEHOLDER;
  }, [categoryFieldDefs, categoryFieldValues, serviceName]);

  const addressError = touched.address && !address.trim() ? "Service Address is required." : "";
  const customerNameError = touched.customerName && !customerName.trim() ? "Full Name is required." : "";
  const localityError = touched.locality && !locality.trim() ? "Locality is required." : "";
  const contactNumberError = touched.contactNumber
    ? contactNumber.length === 0
      ? "Contact Number is required."
      : contactNumber.length < 10
        ? "Please enter a valid 10-digit mobile number."
        : ""
    : "";
  const handleContinue = (event) => {
    event.preventDefault();
    const firstInvalidField = [
      ["address", address.trim()],
      ["customerName", customerName.trim()],
      ["locality", locality.trim()],
      ["contactNumber", contactNumber.length === 10],
      ...categoryFieldDefs.map(({ key }) => [key, categoryFieldValues[key]?.trim()]),
    ].find(([, valid]) => !valid);

    if (firstInvalidField) {
      setTouched({ address: true, customerName: true, locality: true, contactNumber: true });
      setCategoryTouched(
        Object.fromEntries(categoryFieldDefs.map(({ key }) => [key, true]))
      );
      document.getElementById(`booking-${firstInvalidField[0]}`)?.focus();
      return;
    }
    setStep(1);
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const availableSlots = useMemo(
    () => slots.filter((slot) => !isSlotPast(slot, selectedDate, now)),
    [slots, selectedDate, now]
  );

  useEffect(() => {
    if (availableSlots.length > 0 && !availableSlots.includes(selectedSlot)) {
      setSelectedSlot(availableSlots[0]);
    }
  }, [availableSlots, selectedSlot]);

  useEffect(() => {
    let active = true;

    apiFetch("/api/v1/meta")
      .then((response) => response.json())
      .then((data) => {
        if (active && Array.isArray(data?.bookingSlots) && data.bookingSlots.length > 0) {
          setSlots(data.bookingSlots);
          setSelectedSlot((current) => (data.bookingSlots.includes(current) ? current : data.bookingSlots[0]));
        }
      })
      .catch(() => {
        if (active) {
          setSlots(bookingSlots);
        }
      });
 
    return () => {
      active = false;
    };
  }, []);
 
  const formatDate = (value) => {
    if (!value) return "Select a date";
    const parsed = new Date(`${value}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };
 
  const summary = useMemo(() => {
    const categoryRows = categoryFieldDefs.map((field) => [field.reviewLabel || field.label, categoryFieldValues[field.key] || ""]);

    return [
      ["Service", serviceLabel],
      ...categoryRows,
      ["Address", address],
      ["Customer", customerName],
      ["Phone", contactNumber],
      ["Assigned Vendor", vendorLabel],
      ["Schedule", `${formatDate(selectedDate)} - ${selectedSlot}`],
      ["Booking Status", "Booking Request Ready"],
    ];
  }, [
    categoryFieldDefs,
    categoryFieldValues,
    serviceLabel,
    vendorLabel,
    address,
    customerName,
    contactNumber,
    selectedDate,
    selectedSlot,
  ]);
 
  const handleSubmit = async () => {
    setError("");
    setLoading(true);

    try {
      const categoryDetailsText = categoryFieldDefs
        .map((field) => `${field.label}: ${categoryFieldValues[field.key] || ""}`)
        .join(" | ");
      const combinedDescription = [categoryDetailsText, description.trim()].filter(Boolean).join(" - ");

      const response = await apiFetch("/api/v1/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          service: serviceName || serviceLabel,
          serviceName: bookedServiceName || undefined,
          city,
          serviceId,
          customerName,
          address,
          locality,
          contactNumber,
          description: combinedDescription,
          date: selectedDate,
          slot: selectedSlot,
          urgency: "normal",
        }),
      });
 
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Unable to create booking. Try again.");
        return;
      }
 
      if (typeof window !== "undefined" && result?.token && result?.user) {
        window.sessionStorage.setItem(
          "townneed-auth",
          JSON.stringify({
            token: result.token,
            user: result.user,
            booking: result.data,
          })
        );
        setBrowserCookie(CUSTOMER_AUTH_COOKIE, result.token);
      }
 
      router.push(`/confirmation?bookingId=${encodeURIComponent(result.data.reference || result.data.bookingId)}`);
    } catch (err) {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };
 
  return (
    <div className="mx-auto max-w-[760px] px-5 pb-24 pt-12">
      <p className="mb-4 text-sm font-semibold text-tn-ink">Service city: {city}</p>
      <Stepper activeStep={step} />
 
      {step === 0 ? (
        <form onSubmit={handleContinue} className="rounded-[24px] border border-tn-border bg-white p-7 shadow-soft">
          <h3 className="mb-6 text-[20px] font-bold text-tn-blue-deep tracking-tight">Where should we send help?</h3>
 
          <div className="space-y-4">
            <div>
              <label htmlFor="booking-address" className="mb-2 block text-[13px] font-semibold text-tn-ink">
                Service address <span className="text-[#EF4444]">*</span>
              </label>
              <input
                id="booking-address"
                aria-required="true"
                aria-invalid={Boolean(addressError)}
                aria-describedby={addressError ? "booking-address-error" : undefined}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                onBlur={() => setTouched((current) => ({ ...current, address: true }))}
                placeholder="House / Flat no., Street, Area"
                className="tn-input"
              />
              {addressError ? <p id="booking-address-error" className="mt-1.5 text-[12.5px] text-[#EF4444]">{addressError}</p> : null}
            </div>

            <div>
              <label htmlFor="booking-customerName" className="mb-2 block text-[13px] font-semibold text-tn-ink">
                Full Name <span className="text-[#EF4444]">*</span>
              </label>
              <input
                id="booking-customerName"
                aria-required="true"
                aria-invalid={Boolean(customerNameError)}
                aria-describedby={customerNameError ? "booking-customerName-error" : undefined}
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                onBlur={() => setTouched((current) => ({ ...current, customerName: true }))}
                placeholder="Your full name"
                className="tn-input"
              />
              {customerNameError ? <p id="booking-customerName-error" className="mt-1.5 text-[12.5px] text-[#EF4444]">{customerNameError}</p> : null}
            </div>

            <div>
              <label htmlFor="booking-locality" className="mb-2 block text-[13px] font-semibold text-tn-ink">
                Locality <span className="text-[#EF4444]">*</span>
              </label>
              <input
                id="booking-locality"
                aria-required="true"
                aria-invalid={Boolean(localityError)}
                aria-describedby={localityError ? "booking-locality-error" : undefined}
                value={locality}
                onChange={(event) => setLocality(event.target.value)}
                onBlur={() => setTouched((current) => ({ ...current, locality: true }))}
                placeholder="e.g. Gachibowli, Hyderabad"
                className="tn-input"
              />
              {localityError ? <p id="booking-locality-error" className="mt-1.5 text-[12.5px] text-[#EF4444]">{localityError}</p> : null}
            </div>

            <div>
              <label htmlFor="booking-contactNumber" className="mb-2 block text-[13px] font-semibold text-tn-ink">
                Contact number <span className="text-[#EF4444]">*</span>
              </label>
              <input
                id="booking-contactNumber"
                aria-required="true"
                aria-invalid={Boolean(contactNumberError)}
                aria-describedby={contactNumberError ? "booking-contactNumber-error" : undefined}
                value={contactNumber}
                onChange={(event) => setContactNumber(event.target.value.replace(/\D/g, "").slice(0, 10))}
                onBlur={() => setTouched((current) => ({ ...current, contactNumber: true }))}
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="98xxxxxx21"
                className="tn-input"
              />
              {contactNumberError ? <p id="booking-contactNumber-error" className="mt-1.5 text-[12.5px] text-[#EF4444]">{contactNumberError}</p> : null}
            </div>

            {categoryFieldDefs.map((field) => (
              <CategoryField
                key={field.key}
                field={field}
                value={categoryFieldValues[field.key] || ""}
                error={categoryFieldErrors[field.key]}
                onChange={(value) => setCategoryFieldValue(field.key, value)}
                onBlur={() => markCategoryFieldTouched(field.key)}
              />
            ))}

            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Tell us what is wrong (optional)</label>
              <textarea
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={issuePlaceholder}
                className="tn-input resize-none"
              />
            </div>
          </div>
 
          <button type="submit" className="tn-btn tn-btn-primary mt-6 w-full">
            Continue to schedule
          </button>
        </form>
      ) : null}
 
      {step === 1 ? (
        <div className="rounded-[24px] border border-tn-border bg-white p-7 shadow-soft">
          <h3 className="mb-6 text-[20px] font-bold text-tn-blue-deep tracking-tight">When works for you?</h3>
 
          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Calendar</label>
              <input
                type="date"
                value={selectedDate}
                min={getCurrentDate()}
                onChange={(event) => {
                  const next = event.target.value;
                  setSelectedDate(next && next < getCurrentDate() ? getCurrentDate() : next);
                }}
                className="tn-input"
              />
            </div>
 
            <div>
              <label className="mb-3 block text-[13px] font-semibold text-tn-ink">Time slot</label>
              {availableSlots.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {availableSlots.map((slot) => {
                    const off = slot === "3-5 PM";
                    const active = selectedSlot === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={off}
                        onClick={() => setSelectedSlot(slot)}
                        className={`rounded-[12px] border px-3 py-3 text-[13px] font-semibold transition-all duration-200 active:scale-[0.97] ${
                          off
                            ? "cursor-not-allowed border-tn-border text-tn-faint opacity-40 line-through bg-tn-bg/30"
                            : active
                              ? "border-tn-blue bg-tn-blue-tint text-tn-blue-deep ring-2 ring-tn-blue/20"
                              : "border-tn-border bg-white text-tn-muted hover:border-tn-blue hover:text-tn-blue-deep hover:shadow-sm"
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-[12px] border border-dashed border-tn-border bg-tn-bg/30 px-4 py-3 text-[13px] text-tn-muted">
                  No slots left for today. Please pick another date.
                </p>
              )}
            </div>
 
            <div className="inline-flex items-center gap-2 rounded-full border border-tn-green-tint-2 bg-tn-green-tint px-4 py-2 font-mono text-[12.5px] font-semibold text-tn-green-deep">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tn-green opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-tn-green"></span>
              </span>
              {vendorName ? `${vendorName} is usually free in this window` : "Most nearby vendors are free in this window"}
            </div>
          </div>
 
          <div className="mt-8 flex gap-3">
            <button type="button" onClick={() => setStep(0)} className="tn-btn tn-btn-ghost px-6">
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(2)}
              disabled={availableSlots.length === 0 || !availableSlots.includes(selectedSlot)}
              className="tn-btn tn-btn-primary flex-1"
            >
              Review booking
            </button>
          </div>
        </div>
      ) : null}
 
      {step === 2 ? (
        <div className="animate-fade-in-up rounded-[24px] border border-tn-border bg-white p-7 shadow-soft">
          <h3 className="mb-6 text-[20px] font-bold text-tn-blue-deep tracking-tight">Review & confirm</h3>
 
          <div className="divide-y divide-dashed divide-tn-border/80 border-y border-dashed border-tn-border/80">
            {summary.map(([label, value], index) => (
              <div
                key={label}
                className={`flex justify-between gap-4 py-3.5 text-[14px] ${
                  index === summary.length - 1
                    ? "-mx-7 border-t border-dashed border-[#10B981]/30 bg-[#10B981]/10 px-7 py-4 font-bold font-mono text-[#10B981]"
                    : ""
                }`}
              >
                <span className="text-tn-muted font-medium">{label}</span>
                <span className="text-right text-tn-ink font-semibold">{value}</span>
              </div>
            ))}
          </div>

          <div className="mt-6 space-y-3">
            {TRUST_INFO.map((item, index) => (
              <div key={item.title} className="flex items-start gap-3 rounded-[16px] border border-tn-border bg-tn-bg/50 p-4">
                <TrustIcon index={index} />
                <div className="min-w-0">
                  <h5 className="text-[13.5px] font-bold text-tn-ink">{item.title}</h5>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-tn-muted">{item.description}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-[20px] border border-[#2563EB]/15 bg-gradient-to-br from-[#2563EB]/[0.06] to-[#10B981]/[0.06] p-6 shadow-sm">
            <h4 className="text-[16px] font-bold text-[#2563EB]">What happens next?</h4>
            <ol className="mt-4 space-y-3">
              {NEXT_STEPS.map((text, index) => (
                <li key={text} className="flex items-start gap-3 text-[13.5px] leading-relaxed text-tn-ink">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#2563EB] font-mono text-[11.5px] font-bold text-white">
                    {index + 1}
                  </span>
                  <span className="pt-0.5">{text}</span>
                </li>
              ))}
            </ol>
          </div>

          <div
            className="mt-6 rounded-[18px] border-l-4 p-5 shadow-sm sm:p-6"
            style={{ backgroundColor: "#EFF6FF", borderLeftColor: "#2563EB" }}
          >
            <h4 className="flex items-center gap-2 text-[15.5px] font-bold text-[#1D4ED8]">
              <span aria-hidden="true">🛡️</span> Booking Information
            </h4>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-tn-ink">
              TownNeed is a trusted platform that connects customers with verified local service providers. After you
              confirm your booking, our team will assign your request to the most suitable nearby vendor based on
              availability and service requirements. The requested service will be delivered by the assigned vendor.
            </p>

            <ul className="mt-4 space-y-2">
              {BOOKING_INFO_TRUST_POINTS.map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-[13.5px] text-tn-ink">
                  <span className="mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-[#2563EB] text-[11px] font-bold text-white">
                    ✔
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <p className="mt-4 border-t border-[#2563EB]/15 pt-3.5 text-[12.5px] leading-relaxed text-tn-muted">
              <span className="font-semibold text-tn-ink">Important Note: </span>
              TownNeed acts as a trusted service marketplace and booking facilitator between customers and local
              service providers. While TownNeed helps connect you with verified vendors and supports the booking
              process, the requested service is performed by the assigned service provider.
            </p>
          </div>
 
          {error ? <div className="mt-4 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
 
          <div className="mt-8 flex gap-3">
            <button type="button" onClick={() => setStep(1)} className="tn-btn tn-btn-ghost px-6">
              Back
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
              className="tn-btn flex-1 justify-center border-[#2563EB] bg-[#2563EB] text-white hover:-translate-y-[1px] hover:bg-[#1D4ED8] hover:shadow-card disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? "Confirming..." : "Confirm Booking"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
