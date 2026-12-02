import { CustomerChrome } from "@/components/CustomerChrome";

export const metadata = {
  title: "Cancellation Policy - TownNeed",
  description: "Read TownNeed's cancellation and rescheduling policy for home service bookings, including free cancellation windows and refund terms.",
  alternates: {
    canonical: "/cancellation",
  },
};

export default function CancellationPage() {
  return (
    <CustomerChrome active="cancellation">
      <main className="py-16 md:py-20">
        <div className="tn-container max-w-[760px]">
          <div className="rounded-[24px] border border-tn-border bg-white p-8 md:p-10 shadow-soft">
            <h1 className="text-3.5xl font-bold text-tn-blue-deep tracking-tight mb-4">Cancellation Policy</h1>
            <p className="text-[15px] text-tn-muted leading-relaxed mb-8">
              We understand that plans change. TownNeed offers a flexible cancellation policy to ensure a hassle-free experience for our customers while protecting the schedule and livelihood of our independent local partners.
            </p>

            <div className="space-y-6 border-t border-tn-border/60 pt-6">
              <div>
                <h3 className="text-[17px] font-bold text-tn-blue-deep mb-2">1. Free Cancellations</h3>
                <p className="text-[14px] text-tn-muted leading-relaxed">
                  You can cancel your booking completely free of charge up to <strong>3 hours</strong> before the scheduled service start time.
                </p>
              </div>

              <div>
                <h3 className="text-[17px] font-bold text-tn-blue-deep mb-2">2. Late Cancellations</h3>
                <p className="text-[14px] text-tn-muted leading-relaxed">
                  If you cancel within 3 hours of the scheduled start time, or if our dispatched technician arrives at your location and the service is declined, a minimal convenience fee of <strong>Rs. 150</strong> may be charged to compensate the vendor for their travel time.
                </p>
              </div>

              <div>
                <h3 className="text-[17px] font-bold text-tn-blue-deep mb-2">3. How to Cancel or Reschedule</h3>
                <p className="text-[14px] text-tn-muted leading-relaxed">
                  You can manage your schedule directly by going to the <a href="/bookings" className="text-tn-blue font-semibold hover:underline">My Bookings</a> dashboard, or by reaching out to our support center on WhatsApp or call at the helpline number provided in your booking confirmation text.
                </p>
              </div>

              <div>
                <h3 className="text-[17px] font-bold text-tn-blue-deep mb-2">4. Refunds</h3>
                <p className="text-[14px] text-tn-muted leading-relaxed">
                  Since TownNeed operates on a post-service payment model (pay only after the job is completed), there are no upfront payments to refund. If you made any advance online payments, the refund is processed automatically to your source account within 3 to 5 business days.
                </p>
              </div>
            </div>

            <div className="mt-10 rounded-2xl bg-tn-blue-tint/30 border border-tn-blue-tint p-5 flex items-center gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tn-blue text-white text-[12px] font-mono font-bold">i</span>
              <p className="text-[13px] text-tn-blue-deep font-semibold">
                Have an active booking that needs emergency modification? Please call our dispatch support desk directly.
              </p>
            </div>
          </div>
        </div>
      </main>
    </CustomerChrome>
  );
}
