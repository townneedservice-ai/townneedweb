"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { getSupportApiBase } from "@/lib/supportClient";

const FOCUSABLE_SELECTOR = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

function WhatsAppIcon({ className }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        d="M16.02 3C9.4 3 4 8.38 4 15c0 2.32.66 4.49 1.8 6.34L4 29l7.86-1.75A11.94 11.94 0 0 0 16.02 27C22.63 27 28 21.62 28 15S22.63 3 16.02 3zm0 21.7c-1.9 0-3.68-.52-5.2-1.43l-.37-.22-4.66 1.04 1.02-4.53-.24-.38A9.63 9.63 0 0 1 6.3 15c0-5.36 4.37-9.7 9.72-9.7 5.36 0 9.72 4.34 9.72 9.7 0 5.36-4.36 9.7-9.72 9.7z"
      />
      <path
        fill="currentColor"
        d="M21.4 17.5c-.29-.15-1.72-.85-1.98-.94-.27-.1-.46-.15-.66.14-.2.3-.75.95-.93 1.14-.17.2-.34.22-.63.08-.29-.15-1.24-.46-2.36-1.46-.87-.78-1.46-1.73-1.63-2.03-.17-.3-.02-.46.13-.6.13-.13.29-.34.44-.5.15-.18.2-.3.29-.5.1-.2.05-.37-.02-.51-.08-.15-.66-1.6-.9-2.18-.24-.58-.48-.5-.66-.5h-.56c-.2 0-.5.07-.77.37-.27.3-1 .98-1 2.38 0 1.4 1.03 2.76 1.17 2.95.15.2 2.02 3.08 4.9 4.32.68.3 1.22.47 1.63.6.68.22 1.31.19 1.8.11.55-.08 1.72-.7 1.96-1.38.24-.68.24-1.26.17-1.38-.07-.13-.26-.2-.55-.34z"
      />
    </svg>
  );
}

function CloseIcon({ className }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function SendIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4 12l16-8-6 8 6 8-16-8z" fill="currentColor" />
    </svg>
  );
}

function buildQuickMessage(button, template) {
  if (button.customMessage) return button.customMessage;
  const serviceName = button.serviceName || button.label;
  return template.replace(/\{\{\s*service_name\s*\}\}/g, serviceName);
}

export function WhatsAppWidget() {
  const pathname = usePathname();
  const [settings, setSettings] = useState(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isDesktop, setIsDesktop] = useState(false);
  const [hasMobileNav, setHasMobileNav] = useState(false);

  const containerRef = useRef(null);
  const textareaRef = useRef(null);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    let active = true;

    fetch(`${getSupportApiBase()}/api/whatsapp/settings`)
      .then((response) => {
        if (!response.ok) throw new Error(`WhatsApp settings request failed: ${response.status}`);
        return response.json();
      })
      .then((result) => {
        if (active) setSettings(result.data);
      })
      .catch((fetchError) => {
        if (!active) return;
        console.warn("WhatsAppWidget: failed to load /api/whatsapp/settings", fetchError);
        setSettings(null);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const query = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setIsDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => setHasMobileNav(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }

      if (event.key === "Tab" && containerRef.current) {
        const focusable = Array.from(containerRef.current.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
          (el) => !el.disabled && el.offsetParent !== null
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    const handleOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);

    const focusTimer = setTimeout(() => textareaRef.current?.focus(), 50);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
      clearTimeout(focusTimer);
    };
  }, [open]);

  const handleMouseEnter = () => {
    if (!isDesktop) return;
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setOpen(true);
  };

  const handleMouseLeave = () => {
    if (!isDesktop) return;
    closeTimerRef.current = setTimeout(() => setOpen(false), 250);
  };

  // Keep the floating control above the mobile bottom navigation and away
  // from full-width booking CTAs near the bottom of the viewport.
  const MOBILE_NAV_CLEARANCE = 92;

  const positionStyle = useMemo(() => {
    if (!settings) return {};
    const bottom = hasMobileNav ? settings.bottomOffset + MOBILE_NAV_CLEARANCE : settings.bottomOffset;
    const style = { position: "fixed", bottom: `calc(${bottom}px + env(safe-area-inset-bottom))`, zIndex: 9999 };
    if (settings.position === "bottom-left") {
      style.left = `${settings.sideOffset}px`;
    } else {
      style.right = `${settings.sideOffset}px`;
    }
    return style;
  }, [settings, hasMobileNav]);

  // This is a customer-facing chat affordance. Keeping it out of the admin
  // shell prevents it from covering admin toast notifications and controls.
  if (pathname?.startsWith("/admin")) return null;

  const isLeft = settings?.position === "bottom-left";

  const handleQuickButton = (button) => {
    setMessage(buildQuickMessage(button, settings.messageTemplate));
    setError("");
    textareaRef.current?.focus();
  };

  const handleSend = () => {
    if (!message.trim()) {
      setError("Please type a message before sending.");
      return;
    }

    const digitsOnly = settings.whatsappNumber.replace(/[^\d]/g, "");
    const url = `https://wa.me/${digitsOnly}?text=${encodeURIComponent(message.trim())}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleTextareaInput = (event) => {
    setMessage(event.target.value);
    if (error) setError("");

    const textarea = event.target;
    textarea.style.height = "auto";
    const lineHeight = 20;
    const maxHeight = lineHeight * 4 + 16;
    textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`;
  };

  if (!settings || !settings.enabled || !settings.whatsappNumber) {
    return null;
  }

  return (
    <div ref={containerRef} style={positionStyle} onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={settings.headerTitle}
          className={`absolute bottom-[76px] flex max-h-[calc(100dvh-190px)] w-[95vw] max-w-[340px] flex-col overflow-hidden rounded-[18px] bg-white shadow-[0_24px_60px_rgba(13,38,96,0.25)] animate-wa-pop sm:max-w-[320px] lg:max-w-[340px] ${
            isLeft ? "left-0 origin-bottom-left" : "right-0 origin-bottom-right"
          }`}
        >
          <div className="flex shrink-0 items-start justify-between gap-3 bg-gradient-to-br from-[#25D366] to-[#1DA851] px-5 py-4 text-white">
            <div className="min-w-0">
              <div className="text-[15px] font-bold">{settings.headerTitle}</div>
              <div className="mt-0.5 text-[12px] text-white/85">{settings.headerSubtitle}</div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp chat"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <div className="rounded-[14px] bg-tn-bg/70 p-3.5 text-[13px] leading-relaxed text-tn-ink whitespace-pre-line">
              {settings.welcomeMessage}
            </div>

            {settings.quickButtons?.length ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {settings.quickButtons.map((button) => (
                  <button
                    key={button.id}
                    type="button"
                    onClick={() => handleQuickButton(button)}
                    className="inline-flex items-center gap-1 rounded-full border border-tn-border bg-white px-2.5 py-1.5 text-[12px] font-semibold text-tn-ink transition-all duration-150 hover:-translate-y-0.5 hover:border-[#25D366] hover:text-[#1DA851] hover:shadow-sm"
                  >
                    <span aria-hidden="true">{button.emoji}</span> {button.label}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="mt-3">
              <textarea
                ref={textareaRef}
                value={message}
                onChange={handleTextareaInput}
                placeholder="Type your message..."
                rows={1}
                className="w-full resize-none rounded-[12px] border border-tn-border bg-white px-3.5 py-2.5 text-[13px] text-tn-ink outline-none transition-colors focus:border-[#25D366]"
              />
              {error ? <p className="mt-1.5 text-[12px] font-semibold text-tn-red">{error}</p> : null}
            </div>

            <div className="mt-3 flex items-center justify-end">
              <button
                type="button"
                onClick={handleSend}
                aria-label="Send message on WhatsApp"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#25D366] text-white shadow-sm transition-all duration-150 hover:scale-105 hover:bg-[#1DA851] active:scale-95"
              >
                <SendIcon className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label="Chat with TownNeed on WhatsApp"
        aria-expanded={open}
        className="grid h-[56px] w-[56px] place-items-center rounded-full bg-[#25D366] text-white shadow-[0_10px_28px_rgba(37,211,102,0.45)] transition-transform duration-200 hover:scale-110 active:scale-95 sm:h-[60px] sm:w-[60px] lg:h-[64px] lg:w-[64px]"
      >
        <WhatsAppIcon className="h-7 w-7 sm:h-8 sm:w-8" />
      </button>
    </div>
  );
}
