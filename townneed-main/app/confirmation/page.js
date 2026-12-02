import Link from "next/link";
import { CustomerChrome } from "@/components/CustomerChrome";
import { ConfirmationActions } from "@/components/ConfirmationActions";
import { apiJson } from "@/lib/api";
import { cookies } from "next/headers";
import { ADMIN_AUTH_COOKIE, CUSTOMER_AUTH_COOKIE } from "@/lib/session";

export const metadata = {
  title: "Booking confirmed - TownNeed",
  description: "Your TownNeed booking is confirmed. Track live status and manage your scheduled service request.",
  robots: {
    index: false,
    follow: true,
  },
};
export const dynamic = "force-dynamic";

export default async function ConfirmationPage({ searchParams }) {
  const resolvedSearchParams = await Promise.resolve(searchParams);
  const bookingId = resolvedSearchParams?.bookingId;
  const cookieStore = await cookies();
  const authToken =
    cookieStore.get(CUSTOMER_AUTH_COOKIE)?.value || cookieStore.get(ADMIN_AUTH_COOKIE)?.value || "";
  let booking = null;

  if (bookingId) {
    try {
      const result = await apiJson(`/api/v1/bookings/${encodeURIComponent(bookingId)}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      booking = result.data || null;
    } catch (_error) {
      booking = null;
    }
  }

  const status = booking?.status || "unassigned";
  const stepIndex = status === "completed" ? 2 : status === "assigned" || status === "in_progress" ? 1 : 0;
  const statusLabel = stepIndex === 2 ? "Completed" : stepIndex === 1 ? "Assigned" : "Requested";
  const statusSteps = [
    ["Requested", "Your booking is now stored and ready for dispatch."],
    ["Assigned", "A vendor has been assigned and will be handled by admin."],
    ["Completed", "The job is finished and marked complete from admin."],
  ];

  return (
    <CustomerChrome active="booking" showFooter={false}>
      <main className="mx-auto max-w-[920px] px-5 py-10 pb-24">
        <div className="overflow-hidden rounded-[28px] border border-tn-border bg-tn-surface shadow-deep">
          <div className="bg-[radial-gradient(1200px_500px_at_0%_0%,rgba(30,158,90,0.08),transparent_60%),linear-gradient(135deg,#0E2B4C_0%,#123659_50%,#0F2742_100%)] px-6 py-8 text-white sm:px-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-white/85">
              Booking received
            </div>
            <div className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
              <div>
                <h2 className="text-[30px] font-bold leading-tight text-white [text-shadow:0_2px_10px_rgba(0,0,0,0.45)] sm:text-[36px]">
                  Your booking is confirmed and ready for dispatch.
                </h2>
                <p className="mt-3 max-w-[56ch] text-[14.5px] text-white/90 [text-shadow:0_1px_6px_rgba(0,0,0,0.35)]">
                  We've saved your request in the database. The next step is vendor assignment, and you can track the booking from here.
                </p>
              </div>
              <div className="rounded-[18px] border border-white/10 bg-white/10 p-4 backdrop-blur">
                <div className="text-[12px] uppercase tracking-[0.08em] text-white/60">Booking ID</div>
                <div className="mt-2 font-mono text-[22px] font-bold text-white">
                  {booking?.reference || booking?.bookingId || "#TN-48213"}
                </div>
                <div className="mt-2 text-[13px] text-white/70">
                  {booking?.date || "Today"} - {booking?.slot || "11-1 PM"}
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-6 p-6 lg:grid-cols-[1fr_0.95fr]">
            <section className="rounded-[22px] border border-tn-border bg-[#F8F9F6] p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-[18px] font-bold text-tn-ink">Current status</h3>
                <span className="inline-flex rounded-full border border-tn-green-tint-2 bg-tn-green-tint px-3 py-1 font-mono text-[12px] font-semibold text-tn-green-deep">
                  {statusLabel}
                </span>
              </div>

              <div className="mb-6 flex">
                {statusSteps.map(([label], index) => {
                  const active = index === stepIndex;
                  const done = index < stepIndex;
                  return (
                    <div key={label} className="relative flex-1 text-center">
                      {index > 0 ? <div className={`absolute left-[-50%] right-[50%] top-[12px] h-[2px] ${index <= stepIndex ? "bg-tn-green" : "bg-tn-border"}`} /> : null}
                      <div
                        className={`relative z-10 mx-auto mb-2 grid h-[26px] w-[26px] place-items-center rounded-full border-[2.5px] ${
                          active
                            ? "border-tn-green bg-tn-green"
                            : done
                              ? "border-tn-green bg-tn-green"
                              : "border-tn-border bg-white"
                        }`}
                      />
                      <div className={`text-[12px] font-semibold ${index < 1 ? "text-tn-ink" : "text-tn-muted"}`}>{label}</div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-[18px] border border-dashed border-tn-border bg-white p-4">
                <div className="flex items-center gap-4">
                  <div className="grid h-[52px] w-[52px] place-items-center rounded-full bg-tn-blue-tint font-display text-[17px] font-bold text-tn-blue-deep">
                    {booking?.vendorName ? booking.vendorName.slice(0, 2).toUpperCase() : "TN"}
                  </div>
                  <div className="flex-1 text-left">
                    <h4 className="text-[15px] font-bold">{booking?.vendorName || "Vendor will be assigned shortly"}</h4>
                    <div className="mt-1 flex flex-wrap gap-2 text-[12.5px] text-tn-muted">
                      <span className="font-bold text-tn-amber">{booking?.service || "AC Repair & Service"}</span>
                      <span>{booking?.locality || "Your area"}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-0 rounded-[18px] border border-tn-border bg-white p-4">
                {[
                  ["Address", booking ? `${booking.address}, ${booking.locality}` : "Flat 402, Sri Sai Residency, Gachibowli"],
                  ["Schedule", booking ? `${booking.date} - ${booking.slot}` : "Tomorrow, 12 July - 11 AM - 1 PM"],
                  ["Contact", booking?.contactNumber || "Saved with your request"],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4 border-b border-dashed border-tn-border py-2.5 text-[14px] last:border-b-0">
                    <span className="font-semibold text-tn-ink">{label}</span>
                    <span className="text-right text-tn-muted">{value}</span>
                  </div>
                ))}
              </div>
            </section>

            <aside className="rounded-[22px] border border-tn-border bg-white p-5">
              <h3 className="text-[18px] font-bold text-tn-ink">What happens next</h3>
              <div className="mt-4 space-y-3">
                {[
                  ["1", "We review your request", "Your booking is now stored and ready for dispatch."],
                  ["2", "A vendor gets assigned", "We'll select the best nearby pro based on area and availability."],
                  ["3", "They arrive on time", "You can message or cancel before the job starts."],
                ].map(([step, title, text]) => (
                  <div key={step} className="rounded-[16px] border border-tn-border bg-[#F8F9F6] p-4">
                    <div className="flex items-start gap-3">
                      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tn-blue-tint font-mono text-[12px] font-bold text-tn-blue-deep">
                        {step}
                      </div>
                      <div>
                        <div className="font-semibold text-tn-ink">{title}</div>
                        <div className="mt-1 text-[13px] text-tn-muted">{text}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-[18px] border border-tn-green-tint-2 bg-tn-green-tint p-4 text-tn-green-deep">
                <div className="text-[12px] uppercase tracking-[0.08em] text-tn-green-deep/70">Saved in database</div>
                <div className="mt-1 font-semibold">{booking?.bookingId || "Booking saved successfully"}</div>
              </div>

              <ConfirmationActions
                bookingId={booking?.reference || booking?.bookingId}
                status={status}
                service={booking?.service}
                vendorName={booking?.vendorName}
                customerName={booking?.customerName}
                contactNumber={booking?.contactNumber}
              />
            </aside>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/bookings${booking?.reference ? `?bookingId=${encodeURIComponent(booking.reference)}` : ""}`}
            className="text-[13.5px] font-semibold text-tn-blue-deep"
          >
            Track in My bookings
          </Link>
          <Link href="/services" className="text-[13.5px] font-semibold text-tn-blue-deep">
            Book another service
          </Link>
          <Link href="/" className="text-[13.5px] font-semibold text-tn-blue-deep">
            Back to home
          </Link>
        </div>
      </main>
    </CustomerChrome>
  );
}
