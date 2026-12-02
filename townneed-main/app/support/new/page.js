"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CustomerChrome } from "@/components/CustomerChrome";
import { ensureGuestAuth, supportFetch, TICKET_CATEGORIES } from "@/lib/supportClient";

function NewTicketContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [guestToken, setGuestToken] = useState(null);
  const [ready, setReady] = useState(false);

  const [category, setCategory] = useState(TICKET_CATEGORIES[0]);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [touched, setTouched] = useState({ subject: false, description: false });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const prefill = useMemo(
    () => ({
      bookingId: searchParams.get("bookingId") || "",
      service: searchParams.get("service") || "",
      vendorName: searchParams.get("vendorName") || "",
      customerName: searchParams.get("customerName") || "",
      contactNumber: searchParams.get("contactNumber") || "",
    }),
    [searchParams]
  );

  useEffect(() => {
    let active = true;

    ensureGuestAuth()
      .then((auth) => {
        if (active && auth) setGuestToken(auth.token);
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const isValid = Boolean(subject.trim() && description.trim());

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!isValid) {
      setTouched({ subject: true, description: true });
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const result = await supportFetch(
        "/api/support/tickets",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category,
            subject: subject.trim(),
            description: description.trim(),
            bookingId: prefill.bookingId,
            customerName: prefill.customerName,
            contactNumber: prefill.contactNumber,
            vendorName: prefill.vendorName,
            service: prefill.service,
          }),
        },
        guestToken
      );

      router.push(`/support/${result.data.id}?created=1`);
    } catch (submitError) {
      setError(submitError.message || "Unable to raise ticket.");
      setSubmitting(false);
    }
  };

  return (
    <CustomerChrome active="support">
      <main className="tn-container max-w-[640px] py-10 pb-24">
        <span className="inline-flex items-center gap-2 rounded-full border border-tn-blue-tint-2 bg-white px-4 py-1.5 font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-tn-blue-deep shadow-sm">
          Support
        </span>
        <h1 className="mt-4 font-display text-[30px] font-bold tracking-tight text-tn-blue-deep sm:text-[34px]">Raise a support ticket</h1>
        <p className="mt-2 text-[15px] text-tn-muted">Tell us what's wrong and TownNeed Support will get back to you.</p>

        <div className="mt-7 rounded-[24px] border border-tn-border bg-white p-6 shadow-soft md:p-7">
          {prefill.bookingId ? (
            <div className="mb-4 rounded-[14px] border border-dashed border-tn-border bg-tn-bg/50 px-4 py-3 text-[12.5px] text-tn-muted">
              Linked to booking <span className="font-mono font-semibold text-tn-ink">{prefill.bookingId}</span>
              {prefill.service ? <> - {prefill.service}</> : null}
              {prefill.vendorName ? <> - {prefill.vendorName}</> : null}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Category</label>
              <select value={category} onChange={(event) => setCategory(event.target.value)} className="tn-input">
                {TICKET_CATEGORIES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
                Subject <span className="text-[#EF4444]">*</span>
              </label>
              <input
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                onBlur={() => setTouched((current) => ({ ...current, subject: true }))}
                placeholder="E.g. Vendor did not show up"
                className="tn-input"
              />
              {touched.subject && !subject.trim() ? <p className="mt-1.5 text-[12.5px] text-[#EF4444]">Subject is required.</p> : null}
            </div>

            <div>
              <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
                Description <span className="text-[#EF4444]">*</span>
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                onBlur={() => setTouched((current) => ({ ...current, description: true }))}
                placeholder="Describe the issue in detail..."
                className="tn-input resize-none"
              />
              {touched.description && !description.trim() ? <p className="mt-1.5 text-[12.5px] text-[#EF4444]">Please describe your issue.</p> : null}
            </div>

            {error ? <p className="text-[12.5px] font-semibold text-tn-red">{error}</p> : null}

            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => router.push("/support")} className="tn-btn tn-btn-ghost flex-1">
                Cancel
              </button>
              <button
                type="submit"
                disabled={!ready || submitting}
                className="tn-btn tn-btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {submitting ? "Submitting..." : "Submit ticket"}
              </button>
            </div>
          </form>
        </div>
      </main>
    </CustomerChrome>
  );
}

export default function NewTicketPage() {
  return (
    <Suspense fallback={null}>
      <NewTicketContent />
    </Suspense>
  );
}
