"use client";

import { useMemo, useState } from "react";
import { CustomerChrome } from "@/components/CustomerChrome";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ContactIcon({ type }) {
  switch (type) {
    case "area":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <path d="M12 21s-6.5-5.6-6.5-10.7A6.5 6.5 0 0 1 12 3.8a6.5 6.5 0 0 1 6.5 6.5C18.5 15.4 12 21 12 21z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <circle cx="12" cy="10.3" r="2.3" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      );
    case "phone":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <path
            d="M6.6 4h2.4l1.4 4-2 1.6a11 11 0 0 0 5 5l1.6-2 4 1.4v2.4a2 2 0 0 1-2.2 2C10.5 18.1 5.9 13.5 4.6 7.2A2 2 0 0 1 6.6 4z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "mail":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <rect x="3.5" y="5.5" width="17" height="13" rx="2.2" stroke="currentColor" strokeWidth="1.7" />
          <path d="M4.5 7l7.5 5.5L19.5 7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return null;
  }
}

function InfoCard({ icon, label, children }) {
  return (
    <div className="group flex items-start gap-4 rounded-[20px] border border-tn-border bg-white p-6 shadow-[0_1px_2px_rgba(16,19,26,0.05)] transition-all duration-300 hover:-translate-y-1 hover:border-tn-blue/40 hover:shadow-card">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-gradient-to-br from-tn-blue-tint to-tn-blue-tint-2 text-tn-blue transition-transform duration-300 group-hover:scale-110">
        <ContactIcon type={icon} />
      </span>
      <div className="min-w-0">
        <h5 className="text-[12.5px] font-bold uppercase tracking-wider text-tn-blue">{label}</h5>
        <div className="mt-1.5 text-[15px] font-semibold leading-relaxed text-tn-ink">{children}</div>
      </div>
    </div>
  );
}

export default function ContactPage() {
  const [fullName, setFullName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState({ fullName: false, mobileNumber: false, email: false, subject: false, message: false });

  const emailTrimmed = email.trim();
  const isEmailValid = emailTrimmed === "" || EMAIL_PATTERN.test(emailTrimmed);

  const fullNameError = touched.fullName && !fullName.trim() ? "Full Name is required." : "";
  const mobileError = touched.mobileNumber
    ? mobileNumber.length === 0
      ? "Mobile Number is required."
      : mobileNumber.length < 10
        ? "Please enter a valid 10-digit mobile number."
        : ""
    : "";
  const emailError = touched.email && !isEmailValid ? "Please enter a valid email address." : "";
  const subjectError = touched.subject && !subject.trim() ? "Subject is required." : "";
  const messageError = touched.message && !message.trim() ? "Message is required." : "";

  const isValid = useMemo(
    () => Boolean(fullName.trim() && mobileNumber.length === 10 && subject.trim() && message.trim() && isEmailValid),
    [fullName, mobileNumber, subject, message, isEmailValid]
  );

  const markTouched = (field) => setTouched((current) => ({ ...current, [field]: true }));

  const handleSubmit = (event) => {
    event.preventDefault();

    if (!isValid) {
      setTouched({ fullName: true, mobileNumber: true, email: true, subject: true, message: true });
      return;
    }

    setSubmitted(true);
  };

  return (
    <CustomerChrome active="contact">
      <main className="relative overflow-hidden bg-gradient-to-b from-tn-blue-tint/30 via-white to-white py-16 md:py-20">
        <div className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-tn-blue/10 blur-[100px]" />
        <div className="pointer-events-none absolute -right-20 top-40 h-80 w-80 rounded-full bg-tn-green/10 blur-[110px]" />

        <div className="tn-container relative max-w-[1040px]">
          <div className="mb-14 text-center animate-fade-in-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-tn-blue-tint-2 bg-white px-4 py-1.5 font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-tn-blue-deep shadow-sm">
              Get in touch
            </span>
            <h1 className="mt-4 font-display text-[34px] font-bold tracking-tight text-tn-blue-deep sm:text-[40px]">
              Contact Us
            </h1>
            <p className="mx-auto mt-3 max-w-[56ch] text-[15.5px] leading-relaxed text-tn-muted">
              Have a question, need assistance, or want to become a service partner? We're here to help. Reach out to us anytime.
            </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">
            {/* Contact information */}
            <div className="space-y-5 animate-fade-in-up delay-100">
              <InfoCard icon="area" label="Service Area">
                Singapore Township, Indore
              </InfoCard>

              <InfoCard icon="phone" label="Call / WhatsApp">
                <a href="tel:+917828876951" className="transition-colors hover:text-tn-blue-deep">
                  +91 78288 76951
                </a>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href="tel:+917828876951"
                    className="inline-flex items-center gap-1.5 rounded-full border border-tn-border px-3.5 py-1.5 text-[12.5px] font-semibold text-tn-blue-deep transition-all duration-200 hover:-translate-y-0.5 hover:border-tn-blue hover:shadow-sm"
                  >
                    Call
                  </a>
                  <a
                    href="https://wa.me/917828876951"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-tn-green-tint-2 bg-tn-green-tint px-3.5 py-1.5 text-[12.5px] font-semibold text-tn-green-deep transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm"
                  >
                    WhatsApp
                  </a>
                </div>
              </InfoCard>

              <InfoCard icon="mail" label="Email">
                <a href="mailto:townneedservice@gmail.com" className="break-all transition-colors hover:text-tn-blue-deep">
                  townneedservice@gmail.com
                </a>
              </InfoCard>
            </div>

            {/* Contact form */}
            <div className="h-fit rounded-[24px] border border-tn-border bg-white p-7 shadow-soft animate-fade-in-up delay-200 md:p-9">
              {submitted ? (
                <div className="rounded-xl border border-tn-green-tint-2 bg-tn-green-tint p-6 text-center animate-fade-in-up">
                  <div className="mb-3 font-mono text-[13px] font-bold uppercase tracking-wider text-tn-green-deep">
                    Message Sent
                  </div>
                  <h4 className="text-[16px] font-bold text-tn-ink">We will get back to you shortly</h4>
                  <p className="mt-1.5 text-[13px] text-tn-muted">Our operations representative will call you in under 15 minutes.</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  <div>
                    <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
                      Full Name <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      onBlur={() => markTouched("fullName")}
                      placeholder="E.g. Aarav Sharma"
                      className="tn-input"
                    />
                    {fullNameError ? <p className="mt-1.5 text-[12.5px] text-[#EF4444]">{fullNameError}</p> : null}
                  </div>

                  <div>
                    <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
                      Mobile Number <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      value={mobileNumber}
                      onChange={(event) => setMobileNumber(event.target.value.replace(/\D/g, "").slice(0, 10))}
                      onBlur={() => markTouched("mobileNumber")}
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="98xxxxxx21"
                      className="tn-input"
                    />
                    {mobileError ? <p className="mt-1.5 text-[12.5px] text-[#EF4444]">{mobileError}</p> : null}
                  </div>

                  <div>
                    <label className="mb-2 block text-[13px] font-semibold text-tn-ink">Email Address (optional)</label>
                    <input
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      onBlur={() => markTouched("email")}
                      type="email"
                      placeholder="aarav@example.com"
                      className="tn-input"
                    />
                    {emailError ? <p className="mt-1.5 text-[12.5px] text-[#EF4444]">{emailError}</p> : null}
                  </div>

                  <div>
                    <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
                      Subject <span className="text-[#EF4444]">*</span>
                    </label>
                    <input
                      value={subject}
                      onChange={(event) => setSubject(event.target.value)}
                      onBlur={() => markTouched("subject")}
                      placeholder="E.g. Booking issue, partner enquiry..."
                      className="tn-input"
                    />
                    {subjectError ? <p className="mt-1.5 text-[12.5px] text-[#EF4444]">{subjectError}</p> : null}
                  </div>

                  <div>
                    <label className="mb-2 block text-[13px] font-semibold text-tn-ink">
                      Message <span className="text-[#EF4444]">*</span>
                    </label>
                    <textarea
                      rows={4}
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      onBlur={() => markTouched("message")}
                      placeholder="Describe your issue or custom service requirement..."
                      className="tn-input resize-none"
                    />
                    {messageError ? <p className="mt-1.5 text-[12.5px] text-[#EF4444]">{messageError}</p> : null}
                  </div>

                  <button
                    type="submit"
                    disabled={!isValid}
                    className="tn-btn tn-btn-primary mt-6 w-full justify-center disabled:cursor-not-allowed disabled:border-[#D1D5DB] disabled:bg-[#D1D5DB] disabled:text-white disabled:shadow-none disabled:hover:translate-y-0 disabled:hover:bg-[#D1D5DB] disabled:hover:shadow-none"
                  >
                    Send message
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
    </CustomerChrome>
  );
}
