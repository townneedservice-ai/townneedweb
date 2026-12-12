"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Copy } from "lucide-react";
import { apiJson } from "@/lib/api";

const TAB_CONFIG = [
  { key: "unassigned", label: "Unassigned" },
  { key: "assigned", label: "Assigned" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
  { key: "canceled", label: "Canceled" },
];

function Badge({ tone, children }) {
  const classes =
    tone === "high"
      ? "bg-tn-red-tint text-tn-red"
      : tone === "normal"
        ? "bg-tn-blue-tint text-tn-blue-deep"
        : "bg-tn-green-tint text-tn-green-deep";

  return (
    <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide ${classes}`}>
      {children}
    </span>
  );
}

function StatCard({ value, label, tone }) {
  return (
    <div className="min-w-[150px] flex-1 rounded-[14px] border border-tn-border bg-tn-surface px-4 py-3.5">
      <b className={`block font-mono text-[22px] ${tone === "warn" ? "text-tn-amber" : tone === "good" ? "text-tn-green-deep" : "text-tn-blue-deep"}`}>
        {value}
      </b>
      <span className="text-[12px] font-semibold text-tn-muted">{label}</span>
    </div>
  );
}

function VendorPick({ initials, image, name, meta, busy, selected, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-[8px] border p-3 text-left transition-colors ${
        selected ? "border-tn-blue bg-tn-blue-tint" : "border-tn-border hover:border-tn-blue hover:bg-tn-blue-tint"
      }`}
    >
      <div className="h-[38px] w-[38px] shrink-0 overflow-hidden rounded-full bg-tn-blue-tint">
        {image ? (
          <img src={image} alt={name} className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full w-full place-items-center font-display text-[13px] font-bold text-tn-blue-deep">{initials}</div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-semibold text-tn-ink">{name}</div>
        <div className="text-[12px] text-tn-muted">{meta}</div>
      </div>
      <span
        className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${
          busy ? "border border-tn-amber-tint bg-tn-amber-tint text-tn-amber" : "border border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep"
        }`}
      >
        {busy ? "Busy" : "Online"}
      </span>
    </button>
  );
}

function bookingStatusLabel(status) {
  switch (status) {
    case "assigned":
      return "Assigned";
    case "in_progress":
      return "In Progress";
    case "completed":
      return "Completed";
    case "canceled":
      return "Canceled";
    default:
      return "Unassigned";
  }
}

function bookingStatusTone(status) {
  switch (status) {
    case "assigned":
      return "border-tn-blue-tint-2 bg-tn-blue-tint text-tn-blue-deep";
    case "in_progress":
      return "border-tn-amber-tint bg-tn-amber-tint text-tn-amber";
    case "completed":
      return "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep";
    case "canceled":
      return "border-red-200 bg-red-50 text-red-700";
    default:
      return "border-tn-border bg-white text-tn-muted";
  }
}

function normalizeCategoryValue(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function vendorMatchesCategory(vendor, bookingCategory) {
  if (!bookingCategory) return true;

  const target = normalizeCategoryValue(bookingCategory);
  if (!target) return true;

  if (normalizeCategoryValue(vendor.category) === target) {
    return true;
  }

  const subcategories = Array.isArray(vendor.subcategories) ? vendor.subcategories : [];
  return subcategories.some((subCategory) => normalizeCategoryValue(subCategory) === target);
}

function sortVendorsForAssignment(vendors) {
  const statusRank = { online: 0, busy: 1, offline: 2 };

  return [...vendors].sort((a, b) => {
    const statusDiff = (statusRank[a.status] ?? 3) - (statusRank[b.status] ?? 3);
    if (statusDiff !== 0) return statusDiff;

    const distanceA = Number(a.distanceKm);
    const distanceB = Number(b.distanceKm);
    const distanceDiff = (Number.isFinite(distanceA) ? distanceA : Infinity) - (Number.isFinite(distanceB) ? distanceB : Infinity);
    if (distanceDiff !== 0) return distanceDiff;

    const ratingDiff = (Number(b.rating) || 0) - (Number(a.rating) || 0);
    if (ratingDiff !== 0) return ratingDiff;

    return (Number(b.jobs) || 0) - (Number(a.jobs) || 0);
  });
}

function buildWhatsAppDigits(rawNumber) {
  const digits = String(rawNumber || "").replace(/[^\d]/g, "");
  if (!digits) return "";
  // Vendor numbers are stored as bare 10-digit Indian mobile numbers with no country code.
  return digits.length === 10 ? `91${digits}` : digits;
}

function buildAssignmentWhatsAppMessage({ vendorName, bookingId, service, customerName, customerMobile, location, schedule, requirement }) {
  return `Hello ${vendorName} 👋

You have received a new TownNeed booking.

📋 Booking ID: ${bookingId}
🔧 Service: ${service}
👤 Customer: ${customerName}
📞 Customer Mobile: ${customerMobile}
📍 Location: ${location}
📅 Schedule: ${schedule}
📝 Requirement: ${requirement || "-"}

Please contact the customer and confirm availability.

Regards,
Team TownNeed`;
}

function WhatsAppNotifyPanel({ vendorName, vendorWhatsapp, fields, whatsappStatus, opened, marking, onOpened, onMarkSent }) {
  const digits = buildWhatsAppDigits(vendorWhatsapp);
  const isSent = whatsappStatus === "SENT";

  const handleNotify = () => {
    if (!digits) return;
    const message = buildAssignmentWhatsAppMessage({ vendorName, ...fields });
    const url = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    onOpened?.();
  };

  return (
    <div className="rounded-[12px] border border-tn-border bg-tn-surface p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12px] font-bold uppercase tracking-wide text-tn-muted">WhatsApp notification</span>
        <span
          className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${
            isSent ? "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep" : "border-tn-amber-tint bg-tn-amber-tint text-tn-amber"
          }`}
        >
          {isSent ? "Sent" : "Not sent"}
        </span>
      </div>

      {!digits ? (
        <p className="text-[12.5px] text-tn-muted">
          {vendorName} has no WhatsApp number on file. Add one from the vendor&apos;s profile before notifying.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleNotify} className="tn-btn tn-btn-primary py-2 text-[12.5px]">
            💬 Notify on WhatsApp
          </button>
          <button
            type="button"
            onClick={onMarkSent}
            disabled={!opened || marking || isSent}
            className="tn-btn tn-btn-ghost py-2 text-[12.5px] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {marking ? "Saving..." : "✓ Mark WhatsApp as Sent"}
          </button>
        </div>
      )}
    </div>
  );
}

function serviceMapsUrl(address, locality) {
  const query = [address, locality].filter(Boolean).join(", ").trim();
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : "";
}

function buildServiceWhatsAppMessage({ vendorName, bookingId, customerName, customerMobile, category, service, description, priority, address, locality, date, slot }) {
  const location = [address, locality].filter(Boolean).join(", ");
  const mapsUrl = serviceMapsUrl(address, locality);
  return [
    "🛠️ *TOWNNEED SERVICES*", "*Your Home. Our Service.*", "━━━━━━━━━━━━━━━━",
    "🟢 *New Service Assigned*", `Hello ${vendorName}, a new service booking has been assigned to you.`, "",
    `*Booking ID:* ${bookingId}`, "━━━━━━━━━━━━━━━━", "👤 *Customer Details*",
    customerName ? `Name: ${customerName}` : null, customerMobile ? `Mobile: ${customerMobile}` : null,
    "━━━━━━━━━━━━━━━━", "🔧 *Service Details*", category ? `Category: ${category}` : null,
    service ? `Service: ${service}` : null, description ? `Issue: ${description}` : null,
    priority ? `Priority: ${priority}` : null, "━━━━━━━━━━━━━━━━", "📍 *Service Location*",
    location || null, mapsUrl || null, "━━━━━━━━━━━━━━━━", "📅 *Appointment Details*",
    date ? `Date: ${date}` : null, slot ? `Time Slot: ${slot}` : null, "━━━━━━━━━━━━━━━━",
    "⚠️ *Important Instructions*",
    "Please call the customer to confirm the appointment and service requirements before visiting.",
    "Complete the assigned service professionally and inform the TownNeed team once the work is completed.", "",
    "Thank you for partnering with *TownNeed.*", "🤝 *Have a great day!*",
  ].filter((line) => line !== null).join("\n");
}

function ServiceWhatsAppIcon({ size = 16 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M20.5 3.5A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.91c0 2.1.55 4.15 1.59 5.96L.06 24l6.27-1.64a11.9 11.9 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.91 0-3.18-1.23-6.17-3.47-8.41ZM12.07 21.8h-.01a9.9 9.9 0 0 1-5.05-1.38l-.36-.21-3.72.97.99-3.62-.23-.37a9.9 9.9 0 1 1 8.38 4.61Zm5.43-7.42c-.3-.15-1.77-.87-2.05-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.64-2.06-.17-.3-.02-.46.13-.61.14-.14.3-.35.45-.52.15-.2.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.49s1.07 2.89 1.22 3.09c.15.2 2.1 3.2 5.09 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" /></svg>;
}

function ServiceWhatsAppNotifyPanel({ vendorName, vendorWhatsapp, fields, whatsappStatus, opened, marking, onOpened, onMarkSent }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const digits = buildWhatsAppDigits(vendorWhatsapp);
  const hasVendor = Boolean(String(vendorName || "").trim());
  const validNumber = digits.length >= 8 && digits.length <= 15;
  const message = hasVendor ? buildServiceWhatsAppMessage({ vendorName, ...fields }) : "";
  const copy = async () => {
    if (!message) return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(message);
      else {
        const textarea = document.createElement("textarea"); textarea.value = message; textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed"; textarea.style.opacity = "0"; document.body.appendChild(textarea); textarea.select();
        if (!document.execCommand("copy")) throw new Error("Clipboard unavailable"); textarea.remove();
      }
      setCopyError(""); setCopied(true); setTimeout(() => setCopied(false), 2200);
    } catch (_error) { setCopyError("Unable to copy the message. Please copy it manually."); }
  };
  const send = () => {
    if (!message || !validNumber) return;
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer"); onOpened?.();
  };
  return <div className="grid gap-3 rounded-[16px] border border-tn-border bg-tn-surface p-4">
    <div className="flex items-center gap-3 border-b border-tn-border pb-3"><img src="/logo.png" alt="TownNeed" className="h-10 w-auto object-contain" /><div><p className="font-bold text-tn-blue-deep">Vendor WhatsApp Message</p><p className="text-xs text-tn-muted">{hasVendor ? `To: ${vendorName}` : "Please assign a vendor first."}</p></div></div>
    {message ? <pre className="max-h-[28rem] overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-[#eaf7ee] p-3 text-xs leading-5 text-tn-ink">{message}</pre> : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Please assign a vendor first.</p>}
    {hasVendor && !validNumber && <p className="text-xs font-semibold text-red-700">Vendor WhatsApp number is missing or invalid.</p>}
    <div className="grid gap-2 sm:grid-cols-2"><button type="button" disabled={!message} onClick={copy} className="tn-btn tn-btn-outline justify-center gap-2"><Copy size={16} aria-hidden="true" /> {copied ? "Copied!" : "Copy Message"}</button><button type="button" disabled={!message || !validNumber} onClick={send} className="tn-btn justify-center gap-2 bg-[#16a34a] text-white hover:bg-[#15803d] disabled:cursor-not-allowed disabled:opacity-50"><ServiceWhatsAppIcon /> Send via WhatsApp</button></div>
    {copied && <p role="status" className="text-center text-xs font-semibold text-tn-green-deep">Message copied successfully!</p>}
    {copyError && <p role="alert" className="text-center text-xs font-semibold text-red-700">{copyError}</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-tn-border pt-2"><span className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${whatsappStatus === "SENT" ? "border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep" : "border-tn-amber-tint bg-tn-amber-tint text-tn-amber"}`}>{whatsappStatus === "SENT" ? "Sent" : "Not sent"}</span><button type="button" onClick={onMarkSent} disabled={!opened || marking || whatsappStatus === "SENT"} className="tn-btn tn-btn-ghost py-2 text-[12.5px] disabled:cursor-not-allowed disabled:opacity-50">{marking ? "Saving..." : "✓ Mark WhatsApp as Sent"}</button></div>
  </div>;
}

function toBoardCard(booking) {
  if (!booking) {
    return null;
  }

  return {
    id: booking.reference || booking.bookingId || String(booking.id),
    bookingId: booking.bookingId || booking.reference || String(booking.id),
    service: booking.service,
    serviceName: booking.serviceName || "",
    customer: booking.customerName,
    city: booking.city || null,
    zone: booking.locality,
    address: booking.address || null,
    description: booking.description || "",
    date: booking.date || "",
    slot: booking.slot || "",
    urgency: booking.urgency === "urgent" ? "Urgent" : "Normal",
    time: booking.status === "completed" ? "Completed" : booking.date && booking.slot ? `${booking.date}, ${booking.slot}` : booking.slot || booking.date || "",
    distance: "TBD",
    vendor: booking.vendorName || null,
    note: booking.description || null,
    status: booking.status,
  };
}

function parseServiceDetails(note) {
  if (!note) return [];

  const structuredPart = String(note).includes(" - ") ? String(note).split(" - ")[0] : String(note);

  return structuredPart
    .split("|")
    .map((segment) => segment.trim())
    .filter((segment) => segment.includes(":"))
    .map((segment) => {
      const [label, ...rest] = segment.split(":");
      return { label: label.trim(), value: rest.join(":").trim() };
    })
    .filter((item) => item.label && item.value);
}

function extractDatePart(time) {
  const match = /^\d{4}-\d{2}-\d{2}/.exec(String(time || ""));
  return match ? match[0] : "";
}

function SortHeader({ label, sortKey, sortConfig, onSort, className = "" }) {
  const isActive = sortConfig.key === sortKey;
  return (
    <th className={`sticky top-0 z-10 border-b border-tn-border bg-[#F8F9F6] px-3.5 py-3 text-left text-[11px] font-bold uppercase tracking-[0.04em] text-tn-faint ${className}`}>
      <button type="button" onClick={() => onSort(sortKey)} className="inline-flex items-center gap-1 hover:text-tn-blue-deep">
        {label}
        <span className={`text-[9px] ${isActive ? "text-tn-blue" : "text-tn-border"}`}>
          {isActive && sortConfig.direction === "desc" ? "▼" : "▲"}
        </span>
      </button>
    </th>
  );
}

function DetailsModal({ card, loading, error, whatsappOpened, markingWhatsapp, onNotifyOpened, onMarkSent, onClose }) {
  if (!card) return null;
  const details = parseServiceDetails(card.note);
  const hasFullDetails = Boolean(card.contactNumber);
  const hasVendor = Boolean(card.vendorDetail || card.vendorId);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-tn-blue-deep/35 p-5 backdrop-blur-[2px]" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-[460px] overflow-y-auto rounded-[16px] bg-white p-6 shadow-deep" onClick={(event) => event.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[17px] font-bold text-tn-blue-deep">Booking details</h3>
          <button type="button" onClick={onClose} className="text-[18px] text-tn-muted">
            x
          </button>
        </div>
        <div className="space-y-2.5 text-[13.5px]">
          {[
            ["Booking ID", card.id],
            ["Service Category", card.service],
            ["Customer Name", card.customer],
            ...(hasFullDetails ? [["Customer Mobile", card.contactNumber]] : []),
            ["Location", card.address ? `${card.address}, ${card.zone}` : card.zone],
            ["Booking Date & Time", card.time],
            ...details.map((item) => [item.label, item.value]),
            ["Service city", card.city || "-"],
            ["Assigned Vendor", card.vendor || "Pending assignment"],
            ...(hasFullDetails && card.vendorDetail ? [["Vendor Mobile", card.vendorDetail.mobileNumber || "Not added"]] : []),
            ...(hasFullDetails && card.vendorDetail ? [["Vendor WhatsApp", card.vendorDetail.whatsappNumber || "Not added"]] : []),
            ["Priority", card.urgency],
            ["Status", bookingStatusLabel(card.status)],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 border-b border-dashed border-tn-border/70 pb-2.5">
              <span className="text-tn-muted">{label}</span>
              <span className="text-right font-semibold text-tn-ink">{value || "-"}</span>
            </div>
          ))}
        </div>

        {loading ? <p className="mt-3 text-[12.5px] text-tn-muted">Loading full details...</p> : null}
        {error ? <p className="mt-3 text-[12.5px] text-red-700">{error}</p> : null}

        {hasFullDetails ? (
          <div className="mt-4">
            <ServiceWhatsAppNotifyPanel
              vendorName={card.vendorName || ""}
              vendorWhatsapp={card.vendorDetail?.whatsappNumber}
              whatsappStatus={card.whatsappStatus}
              opened={whatsappOpened}
              marking={markingWhatsapp}
              onOpened={onNotifyOpened}
              onMarkSent={onMarkSent}
              fields={{
                bookingId: card.bookingId || card.id,
                category: card.service || "",
                service: card.serviceName || "",
                customerName: card.customer,
                customerMobile: card.contactNumber,
                description: card.description || "",
                priority: card.urgency,
                address: card.address,
                locality: card.zone,
                date: extractDatePart(card.date || card.time),
                slot: card.slot || card.time,
              }}
            />
          </div>
        ) : null}

        {hasFullDetails && Array.isArray(card.assignmentHistory) && card.assignmentHistory.length > 0 ? (
          <div className="mt-4 rounded-[12px] border border-tn-border bg-tn-surface p-4">
            <span className="text-[12px] font-bold uppercase tracking-wide text-tn-muted">Assignment history</span>
            <div className="mt-2 space-y-1.5">
              {card.assignmentHistory.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between text-[12.5px]">
                  <span className="text-tn-ink">
                    {entry.previousVendorName ? `${entry.previousVendorName} → ${entry.vendorName}` : entry.vendorName}
                  </span>
                  <span className="text-tn-faint">{new Date(entry.assignedAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

const ROW_MENU_WIDTH = 170;
const ROW_MENU_HEIGHT_ESTIMATE = 90;

function RowMenu({ card, onViewDetails }) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const computePosition = () => {
    const button = buttonRef.current;
    if (!button) return;

    const rect = button.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < ROW_MENU_HEIGHT_ESTIMATE + 8 && rect.top > ROW_MENU_HEIGHT_ESTIMATE + 8;

    const left = Math.max(8, Math.min(rect.right - ROW_MENU_WIDTH, window.innerWidth - ROW_MENU_WIDTH - 8));
    const top = openUpward ? rect.top - 4 : rect.bottom + 4;

    setMenuStyle({
      position: "fixed",
      left,
      top,
      width: ROW_MENU_WIDTH,
      transform: openUpward ? "translateY(-100%)" : "none",
      zIndex: 9999,
    });
  };

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    computePosition();

    const handleReposition = () => computePosition();
    const handleOutsideClick = (event) => {
      if (buttonRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) {
        return;
      }
      setOpen(false);
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label="More actions"
        className="grid h-8 w-8 place-items-center rounded-[8px] border border-tn-border text-tn-muted transition-colors hover:border-tn-blue hover:text-tn-blue-deep"
      >
        ⋯
      </button>
      {open && menuStyle && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              style={menuStyle}
              className="overflow-hidden rounded-[10px] border border-tn-border bg-white shadow-[0_12px_30px_rgba(13,42,74,0.15)]"
            >
              <button
                type="button"
                onClick={() => {
                  onViewDetails(card);
                  setOpen(false);
                }}
                className="block w-full px-3.5 py-2.5 text-left text-[13px] text-tn-ink hover:bg-tn-surface"
              >
                View Details
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(card.id);
                  setOpen(false);
                }}
                className="block w-full px-3.5 py-2.5 text-left text-[13px] text-tn-ink hover:bg-tn-surface"
              >
                Copy Booking ID
              </button>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

function AssignmentModal({
  open,
  bookingLabel,
  vendors,
  loadingVendors,
  selectedVendorId,
  setSelectedVendorId,
  assignError,
  selectedVendor,
  assigning,
  onClose,
  onConfirm,
  onRefresh,
  assignedBooking,
  assignedVendorRecord,
  whatsappOpened,
  markingWhatsapp,
  onNotifyOpened,
  onMarkSent,
}) {
  if (!open) {
    return null;
  }

  if (assignedBooking) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-tn-blue-deep/35 p-5 backdrop-blur-[2px]">
        <div className="my-5 max-h-[calc(100vh-2.5rem)] w-full max-w-[440px] overflow-y-auto rounded-[22px] bg-tn-surface p-6 shadow-deep">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[17px]">Vendor assigned</h3>
            <button type="button" onClick={onClose} className="text-[18px] text-tn-muted">
              x
            </button>
          </div>

          <div className="mb-4 rounded-[12px] border border-tn-green-tint-2 bg-tn-green-tint px-4 py-3 text-[13px] text-tn-green-deep">
            <span className="font-semibold">{assignedVendorRecord?.name || assignedBooking.vendorName}</span> has been assigned to this booking.
          </div>

          <ServiceWhatsAppNotifyPanel
            vendorName={assignedVendorRecord?.name || assignedBooking.vendorName || ""}
            vendorWhatsapp={assignedVendorRecord?.whatsappNumber}
            whatsappStatus={assignedBooking.whatsappStatus}
            opened={whatsappOpened}
            marking={markingWhatsapp}
            onOpened={onNotifyOpened}
            onMarkSent={onMarkSent}
            fields={{
              bookingId: assignedBooking.bookingId,
              category: assignedBooking.service,
              service: assignedBooking.serviceName || "",
              customerName: assignedBooking.customerName,
              customerMobile: assignedBooking.contactNumber,
              description: assignedBooking.description || "",
              priority: assignedBooking.urgency === "urgent" ? "Urgent" : "Normal",
              address: assignedBooking.address,
              locality: assignedBooking.locality,
              date: assignedBooking.date,
              slot: assignedBooking.slot,
            }}
          />

          <button type="button" onClick={onClose} className="tn-btn tn-btn-ghost mt-3 w-full">
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-tn-blue-deep/35 p-5 backdrop-blur-[2px]">
      <div className="my-5 max-h-[calc(100vh-2.5rem)] w-full max-w-[440px] overflow-y-auto rounded-[22px] bg-tn-surface p-6 shadow-deep">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[17px]">Confirm assignment</h3>
          <button type="button" onClick={onClose} className="text-[18px] text-tn-muted">
            x
          </button>
        </div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-[12.5px] text-tn-muted">{bookingLabel}</p>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loadingVendors}
            className="shrink-0 rounded-full border border-tn-border px-3 py-1.5 text-[12px] font-semibold text-tn-blue-deep transition-colors hover:border-tn-blue disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingVendors ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
          {loadingVendors ? (
            <div className="rounded-[10px] border border-dashed border-tn-border p-4 text-[13px] text-tn-muted">
              Loading available vendors...
            </div>
          ) : null}

          {!loadingVendors && vendors.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-tn-border p-4 text-center text-[13px] text-tn-muted">
              No vendors available for this service category.
              <button
                type="button"
                onClick={onRefresh}
                className="mt-2 block w-full rounded-[8px] border border-tn-border px-3 py-2 text-[12.5px] font-semibold text-tn-blue-deep transition-colors hover:border-tn-blue"
              >
                Refresh
              </button>
            </div>
          ) : null}

          {vendors.map((vendor) => (
            <VendorPick
              key={vendor.id}
              initials={vendor.badge}
              image={vendor.image}
              name={vendor.name}
              meta={`${vendor.rating} - ${Number(vendor.distanceKm).toFixed(1)} km - ${vendor.status === "busy" ? "Busy" : "Free now"}`}
              busy={vendor.status === "busy"}
              selected={String(selectedVendorId) === String(vendor.id)}
              onClick={() => setSelectedVendorId(String(vendor.id))}
            />
          ))}
        </div>

        {assignError ? (
          <div className="mt-3 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
            {assignError}
          </div>
        ) : null}

        {selectedVendor ? (
          <div className="mt-3 rounded-[12px] border border-tn-green-tint-2 bg-tn-green-tint px-4 py-3 text-[13px] text-tn-green-deep">
            Assigning to <span className="font-semibold">{selectedVendor.name}</span>
          </div>
        ) : null}

        <button
          type="button"
          onClick={onConfirm}
          disabled={assigning}
          className="tn-btn tn-btn-accent mt-3 w-full disabled:cursor-not-allowed disabled:opacity-70"
        >
          {assigning ? "Confirming..." : "Confirm assignment"}
        </button>
      </div>
    </div>
  );
}

export function AdminBookingsClient({
  stats,
  counts,
  unassigned = [],
  assigned = [],
  progress = [],
  completed = [],
  canceled = [],
}) {
  const [activeTab, setActiveTab] = useState("unassigned");
  const [bookingsByStatus, setBookingsByStatus] = useState({
    unassigned,
    assigned,
    in_progress: progress,
    completed,
    canceled,
  });
  const [open, setOpen] = useState(false);
  const [bookingLabel, setBookingLabel] = useState("Booking");
  const [bookingRef, setBookingRef] = useState(null);
  const [bookingCategory, setBookingCategory] = useState("");
  const [bookingCity, setBookingCity] = useState("");
  const [allVendors, setAllVendors] = useState([]);
  const [vendorRefreshKey, setVendorRefreshKey] = useState(0);
  const [selectedVendorId, setSelectedVendorId] = useState("");
  const [loadingVendors, setLoadingVendors] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [pendingBookingId, setPendingBookingId] = useState(null);
  const [pendingAction, setPendingAction] = useState("");
  const [assignError, setAssignError] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [vendorFilter, setVendorFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [sortConfig, setSortConfig] = useState({ key: null, direction: "asc" });
  const [currentPage, setCurrentPage] = useState(1);
  const [detailsCard, setDetailsCard] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [detailsWhatsappOpened, setDetailsWhatsappOpened] = useState(false);
  const [detailsMarking, setDetailsMarking] = useState(false);
  const [assignedBooking, setAssignedBooking] = useState(null);
  const [assignedVendorRecord, setAssignedVendorRecord] = useState(null);
  const [whatsappOpened, setWhatsappOpened] = useState(false);
  const [markingWhatsapp, setMarkingWhatsapp] = useState(false);
  const PAGE_SIZE = 10;

  useEffect(() => {
    setBookingsByStatus({
      unassigned,
      assigned,
      in_progress: progress,
      completed,
      canceled,
    });
  }, [unassigned, assigned, progress, completed, canceled]);

  const applyDashboardPayload = (payload) => {
    if (!payload) {
      return;
    }

    setBookingsByStatus({
      unassigned: payload.unassigned || [],
      assigned: payload.assigned || [],
      in_progress: payload.inProgress || payload.in_progress || [],
      completed: payload.completed || [],
      canceled: payload.canceled || [],
    });
  };

  const refreshDashboard = async () => {
    try {
      const result = await apiJson("/api/v1/admin/dashboard");
      applyDashboardPayload(result.data);
    } catch (_error) {
      // Keep the optimistic local state if the refresh fails.
    }
  };

  useEffect(() => {
    if (!feedback) {
      return undefined;
    }

    const timer = setTimeout(() => {
      setFeedback(null);
    }, 4000);

    return () => clearTimeout(timer);
  }, [feedback]);

  const totals = useMemo(
    () => ({
      unassigned: bookingsByStatus.unassigned.length || counts?.unassigned || 0,
      assigned: bookingsByStatus.assigned.length || counts?.assigned || 0,
      in_progress: bookingsByStatus.in_progress.length || counts?.in_progress || 0,
      completed: bookingsByStatus.completed.length || counts?.completed || 0,
      canceled: bookingsByStatus.canceled.length || counts?.canceled || 0,
    }),
    [bookingsByStatus, counts]
  );

  const statsWithLiveCounts = useMemo(() => {
    const liveBookingCounts = [totals.unassigned, totals.assigned, totals.in_progress, totals.completed];
    return stats.map((item, index) => (index < liveBookingCounts.length ? { ...item, value: String(liveBookingCounts[index]) } : item));
  }, [stats, totals]);

  const visibleCards = bookingsByStatus[activeTab] || [];

  const categoryOptions = useMemo(
    () => Array.from(new Set(visibleCards.map((card) => card.service).filter(Boolean))).sort(),
    [visibleCards]
  );
  const vendorOptions = useMemo(
    () => Array.from(new Set(visibleCards.map((card) => card.vendor).filter(Boolean))).sort(),
    [visibleCards]
  );

  const filteredCards = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return visibleCards.filter((card) => {
      const matchesQuery =
        !normalizedQuery ||
        [card.id, card.service, card.customer, card.zone, card.address, card.vendor]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedQuery));
      const matchesCategory = categoryFilter === "all" || card.service === categoryFilter;
      const matchesVendor =
        vendorFilter === "all" || (vendorFilter === "unassigned" ? !card.vendor : card.vendor === vendorFilter);
      const matchesPriority = priorityFilter === "all" || card.urgency === priorityFilter;
      const matchesDate = !dateFilter || extractDatePart(card.time) === dateFilter;

      return matchesQuery && matchesCategory && matchesVendor && matchesPriority && matchesDate;
    });
  }, [visibleCards, searchQuery, categoryFilter, vendorFilter, priorityFilter, dateFilter]);

  const sortedCards = useMemo(() => {
    if (!sortConfig.key) {
      return filteredCards;
    }

    const direction = sortConfig.direction === "desc" ? -1 : 1;
    return [...filteredCards].sort((a, b) => {
      const aValue = String(a[sortConfig.key] ?? "").toLowerCase();
      const bValue = String(b[sortConfig.key] ?? "").toLowerCase();
      if (aValue < bValue) return -1 * direction;
      if (aValue > bValue) return 1 * direction;
      return 0;
    });
  }, [filteredCards, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(sortedCards.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCards = sortedCards.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery, categoryFilter, vendorFilter, priorityFilter, dateFilter]);

  const handleSort = (key) => {
    setSortConfig((current) => ({
      key,
      direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  };

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    let active = true;

    async function loadVendors() {
      setLoadingVendors(true);
      setAssignError("");

      try {
        const result = await apiJson("/api/v1/admin/vendors");
        if (!active) {
          return;
        }

        setAllVendors(result.data || []);
      } catch (_error) {
        if (active) {
          setAssignError("Unable to load vendors right now.");
          setAllVendors([]);
        }
      } finally {
        if (active) {
          setLoadingVendors(false);
        }
      }
    }

    loadVendors();

    return () => {
      active = false;
    };
  }, [open, vendorRefreshKey]);

  // Booking category is a plain text field on this API (no categoryId/subcategoryId
  // relation is exposed), so matching is done by normalized label - vendors whose
  // category or any subcategory matches the booking's category.
  const vendors = useMemo(
    () => sortVendorsForAssignment(allVendors.filter((vendor) =>
      vendorMatchesCategory(vendor, bookingCategory) &&
      (!bookingCity || vendor.city?.toLowerCase() === bookingCity.toLowerCase())
    )),
    [allVendors, bookingCategory, bookingCity]
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    setSelectedVendorId((current) => current || (vendors[0] ? String(vendors[0].id) : ""));
  }, [open, vendors]);

  const handleRefreshVendors = () => {
    setSelectedVendorId("");
    setVendorRefreshKey((current) => current + 1);
  };

  const updateBookings = (updatedBooking) => {
    if (!updatedBooking) {
      return;
    }

    const nextCard = toBoardCard(updatedBooking);
    if (!nextCard) {
      return;
    }

    const candidateIds = new Set([
      String(updatedBooking.id || ""),
      String(updatedBooking.bookingId || ""),
      String(updatedBooking.reference || ""),
      String(nextCard.id || ""),
    ]);

    setBookingsByStatus((current) => {
      const next = {
        unassigned: current.unassigned.filter((item) => !candidateIds.has(String(item.id))),
        assigned: current.assigned.filter((item) => !candidateIds.has(String(item.id))),
        in_progress: current.in_progress.filter((item) => !candidateIds.has(String(item.id))),
        completed: current.completed.filter((item) => !candidateIds.has(String(item.id))),
        canceled: current.canceled.filter((item) => !candidateIds.has(String(item.id))),
      };

      const targetStatus = nextCard.status || "unassigned";
      if (next[targetStatus]) {
        next[targetStatus] = [nextCard, ...next[targetStatus]];
      }

      return next;
    });
  };

  const openAssignmentModal = (card) => {
    setBookingLabel(`${card.id} - ${card.service} - ${card.customer}`);
    setBookingRef(card.id);
    setBookingCategory(card.service || "");
    setBookingCity(card.city || "");
    setSelectedVendorId("");
    setAssignError("");
    setAllVendors([]);
    setAssignedBooking(null);
    setAssignedVendorRecord(null);
    setWhatsappOpened(false);
    setOpen(true);
  };

  const closeAssignmentModal = () => {
    setOpen(false);
    setBookingRef(null);
    setBookingCategory("");
    setSelectedVendorId("");
    setAssignError("");
    setAssignedBooking(null);
    setAssignedVendorRecord(null);
    setWhatsappOpened(false);
  };

  const handleNotifyOpened = () => setWhatsappOpened(true);

  const handleMarkWhatsappSent = async () => {
    if (!assignedBooking) {
      return;
    }

    setMarkingWhatsapp(true);
    try {
      const result = await apiJson(
        `/api/v1/admin/bookings/${encodeURIComponent(assignedBooking.reference || assignedBooking.bookingId)}/whatsapp-status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "SENT" }),
        }
      );

      updateBookings(result.data);
      setFeedback({ type: "success", message: "WhatsApp marked as sent." });
      closeAssignmentModal();
    } catch (error) {
      setFeedback({ type: "error", message: error?.message || "Unable to update WhatsApp status." });
    } finally {
      setMarkingWhatsapp(false);
    }
  };

  const handleConfirmAssignment = async () => {
    if (!bookingRef || !selectedVendorId) {
      setAssignError("Please choose a vendor first.");
      return;
    }

    if (assigning || pendingBookingId) {
      return;
    }

    const selectedVendorRecord = allVendors.find((item) => String(item.id) === String(selectedVendorId));
    if (selectedVendorRecord && !vendorMatchesCategory(selectedVendorRecord, bookingCategory)) {
      setAssignError("This vendor cannot be assigned because their service category does not match the booking category.");
      return;
    }

    setAssignError("");
    setAssigning(true);
    setPendingBookingId(bookingRef);
    setPendingAction("confirm");

    try {
      const result = await apiJson(`/api/v1/bookings/${encodeURIComponent(bookingRef)}/assign`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          vendorId: Number(selectedVendorId),
        }),
      });

      updateBookings(result.data);
      await refreshDashboard();
      setAssignedBooking(result.data);
      setAssignedVendorRecord(selectedVendorRecord || null);
      setWhatsappOpened(false);
      setFeedback({
        type: "success",
        message: "Assignment confirmed and moved to Assigned.",
      });
    } catch (error) {
      const message = error?.message || "Unable to confirm assignment.";
      setAssignError(message);
      setFeedback({
        type: "error",
        message,
      });
    } finally {
      setAssigning(false);
      setPendingBookingId(null);
      setPendingAction("");
    }
  };

  const handleStatusChange = async (card, nextStatus) => {
    if (!card?.id || !nextStatus || nextStatus === card.status) {
      return;
    }

    if (assigning || pendingBookingId) {
      return;
    }

    if (nextStatus === "completed" || nextStatus === "canceled") {
      const label = nextStatus === "completed" ? "Completed" : "Canceled";
      const confirmed = window.confirm(`Mark ${card.id} as ${label}?`);
      if (!confirmed) {
        return;
      }
    }

    setPendingBookingId(card.id);
    setPendingAction("status");
    setFeedback(null);

    try {
      const result = await apiJson(`/api/v1/bookings/${encodeURIComponent(card.id)}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status: nextStatus,
        }),
      });

      updateBookings(result.data);
      await refreshDashboard();
      setFeedback({
        type: "success",
        message:
          nextStatus === "completed"
            ? "Booking marked as Completed."
            : nextStatus === "canceled"
              ? "Booking marked as Canceled."
              : "Booking moved to In Progress.",
      });
    } catch (error) {
      const message = error?.message || "Unable to update booking status.";
      setFeedback({
        type: "error",
        message,
      });
    } finally {
      setPendingBookingId(null);
      setPendingAction("");
    }
  };

  const handleViewDetails = async (card) => {
    setDetailsCard(card);
    setDetailsError("");
    setDetailsWhatsappOpened(false);
    setDetailsLoading(true);

    try {
      const result = await apiJson(`/api/v1/admin/bookings/${encodeURIComponent(card.id)}`);
      const { vendor: vendorDetail, ...bookingFields } = result.data || {};
      setDetailsCard((current) =>
        current && current.id === card.id ? { ...card, ...bookingFields, vendorDetail, id: card.id } : current
      );
    } catch (error) {
      setDetailsError(error?.message || "Unable to load full booking details.");
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleDetailsNotifyOpened = () => setDetailsWhatsappOpened(true);

  const handleDetailsMarkSent = async () => {
    if (!detailsCard) {
      return;
    }

    setDetailsMarking(true);
    try {
      const result = await apiJson(`/api/v1/admin/bookings/${encodeURIComponent(detailsCard.id)}/whatsapp-status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "SENT" }),
      });

      updateBookings(result.data);
      setDetailsCard((current) => (current ? { ...current, ...result.data, id: current.id } : current));
      setFeedback({ type: "success", message: "WhatsApp marked as sent." });
    } catch (error) {
      setFeedback({ type: "error", message: error?.message || "Unable to update WhatsApp status." });
    } finally {
      setDetailsMarking(false);
    }
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap gap-3">
        {statsWithLiveCounts.map((item) => (
          <StatCard key={item.label} value={item.value} label={item.label} tone={item.tone} />
        ))}
      </div>

      <div className="rounded-[14px] bg-[#EFF1EC] p-3">
        <div className="mb-3 flex flex-wrap gap-2">
          {TAB_CONFIG.map((tab) => {
            const isActive = activeTab === tab.key;
            const count = totals[tab.key] ?? 0;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-full border px-3 py-2 text-[12.5px] font-bold uppercase tracking-wide transition-colors ${
                  isActive ? "border-tn-blue bg-tn-blue text-white" : "border-tn-border bg-white text-tn-muted hover:border-tn-blue hover:text-tn-blue-deep"
                }`}
              >
                {tab.label} <span className="ml-1 rounded-full bg-white/20 px-2 py-0.5 font-mono text-[11px]">{count}</span>
              </button>
            );
          })}
        </div>

        {feedback ? (
          <div
            className={`mb-3 rounded-[12px] px-4 py-3 text-[13px] ${
              feedback.type === "success"
                ? "border border-tn-green-tint-2 bg-tn-green-tint text-tn-green-deep"
                : "border border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {feedback.message}
          </div>
        ) : null}

        <section className="rounded-[14px] border border-tn-border bg-white p-3">
          <div className="mb-3 flex items-center justify-between px-1 text-[12.5px] font-bold uppercase tracking-wide text-tn-muted">
            <span>{TAB_CONFIG.find((tab) => tab.key === activeTab)?.label || "Bookings"}</span>
            <span className="rounded-full bg-tn-surface px-2 py-0.5 font-mono text-[11.5px] text-tn-ink">{sortedCards.length}</span>
          </div>

          {/* Toolbar: search + filters */}
          <div className="mb-3 flex flex-wrap gap-2 px-1">
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search booking ID, customer, zone, vendor..."
              className="min-w-[220px] flex-1 rounded-[10px] border border-tn-border bg-white px-3.5 py-2.5 text-[13px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
            />
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className="rounded-[10px] border border-tn-border bg-white px-3 py-2.5 text-[13px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
            >
              <option value="all">All categories</option>
              {categoryOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <select
              value={vendorFilter}
              onChange={(event) => setVendorFilter(event.target.value)}
              className="rounded-[10px] border border-tn-border bg-white px-3 py-2.5 text-[13px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
            >
              <option value="all">All vendors</option>
              <option value="unassigned">Unassigned</option>
              {vendorOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <select
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value)}
              className="rounded-[10px] border border-tn-border bg-white px-3 py-2.5 text-[13px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
            >
              <option value="all">All priority</option>
              <option value="Normal">Normal</option>
              <option value="Urgent">Urgent</option>
            </select>
            <input
              type="date"
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
              className="rounded-[10px] border border-tn-border bg-white px-3 py-2.5 text-[13px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
            />
            {searchQuery || categoryFilter !== "all" || vendorFilter !== "all" || priorityFilter !== "all" || dateFilter ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCategoryFilter("all");
                  setVendorFilter("all");
                  setPriorityFilter("all");
                  setDateFilter("");
                }}
                className="rounded-[10px] border border-tn-border px-3.5 py-2.5 text-[13px] font-semibold text-tn-muted transition-colors hover:border-tn-blue hover:text-tn-blue-deep"
              >
                Clear filters
              </button>
            ) : null}
          </div>

          {/* Data table */}
          <div className="overflow-x-auto rounded-[10px] border border-tn-border">
            <table className="w-full min-w-[1180px] border-collapse text-[13px]">
              <thead>
                <tr>
                  <SortHeader label="Booking ID" sortKey="id" sortConfig={sortConfig} onSort={handleSort} />
                  <th className="sticky top-0 z-10 border-b border-tn-border bg-[#F8F9F6] px-3.5 py-3 text-left text-[11px] font-bold uppercase tracking-[0.04em] text-tn-faint">
                    Service
                  </th>
                  <SortHeader label="Category" sortKey="service" sortConfig={sortConfig} onSort={handleSort} />
                  <SortHeader label="Customer" sortKey="customer" sortConfig={sortConfig} onSort={handleSort} />
                  <SortHeader label="Location" sortKey="zone" sortConfig={sortConfig} onSort={handleSort} />
                  <SortHeader label="Date & Time" sortKey="time" sortConfig={sortConfig} onSort={handleSort} />
                  <th className="sticky top-0 z-10 border-b border-tn-border bg-[#F8F9F6] px-3.5 py-3 text-left text-[11px] font-bold uppercase tracking-[0.04em] text-tn-faint">
                    Service Details
                  </th>
                  <SortHeader label="Vendor" sortKey="vendor" sortConfig={sortConfig} onSort={handleSort} />
                  <SortHeader label="Priority" sortKey="urgency" sortConfig={sortConfig} onSort={handleSort} />
                  <SortHeader label="Status" sortKey="status" sortConfig={sortConfig} onSort={handleSort} />
                  <th className="sticky right-0 top-0 z-20 border-b border-l border-tn-border bg-[#F8F9F6] px-3.5 py-3 text-left text-[11px] font-bold uppercase tracking-[0.04em] text-tn-faint">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {paginatedCards.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-[13px] text-tn-muted">
                      No bookings match your filters.
                    </td>
                  </tr>
                ) : (
                  paginatedCards.map((card, index) => {
                    const isPending = pendingBookingId === card.id;
                    const currentStatus = card.status || activeTab;
                    const showStatusSelect = activeTab === "assigned" || activeTab === "in_progress";
                    const statusSelectOptions = activeTab === "assigned" ? ["in_progress"] : ["completed", "canceled"];
                    const showConfirmAction = activeTab === "unassigned" || activeTab === "assigned" || activeTab === "in_progress";
                    const details = parseServiceDetails(card.note);
                    const rowBg = index % 2 === 1 ? "bg-tn-bg/40" : "bg-white";

                    return (
                      <tr key={card.id} className={`${rowBg} transition-colors hover:bg-tn-blue-tint/25`}>
                        <td className="border-b border-tn-border px-3.5 py-3 font-mono text-[12px] text-tn-faint">{card.id}</td>
                        <td className="border-b border-tn-border px-3.5 py-3 text-tn-ink">{card.serviceName || details[0]?.value || "-"}</td>
                        <td className="border-b border-tn-border px-3.5 py-3 font-semibold text-tn-ink">{card.service}</td>
                        <td className="border-b border-tn-border px-3.5 py-3 text-tn-ink">{card.customer}</td>
                        <td className="border-b border-tn-border px-3.5 py-3 text-tn-muted">{card.address ? `${card.address}, ${card.zone}` : card.zone}</td>
                        <td className="border-b border-tn-border px-3.5 py-3 text-tn-muted">{card.time}</td>
                        <td className="border-b border-tn-border px-3.5 py-3 text-tn-muted">
                          {details.length > 0 ? (
                            <div className="space-y-0.5">
                              {details.slice(0, 2).map((item) => (
                                <div key={item.label} className="whitespace-nowrap text-[12px]">
                                  <span className="text-tn-faint">{item.label}:</span> <span className="font-medium text-tn-ink">{item.value}</span>
                                </div>
                              ))}
                              {details.length > 2 ? <div className="text-[11px] text-tn-faint">+{details.length - 2} more</div> : null}
                            </div>
                          ) : (
                            <span className="text-[12px] text-tn-faint">{card.note || "-"}</span>
                          )}
                        </td>
                        <td className="border-b border-tn-border px-3.5 py-3 text-tn-muted">{card.vendor || "Pending assignment"}</td>
                        <td className="border-b border-tn-border px-3.5 py-3">
                          <Badge tone={card.urgency === "Urgent" ? "high" : "normal"}>{card.urgency}</Badge>
                        </td>
                        <td className="border-b border-tn-border px-3.5 py-3">
                          <span className={`whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${bookingStatusTone(currentStatus)}`}>
                            {bookingStatusLabel(currentStatus)}
                          </span>
                        </td>
                        <td className={`sticky right-0 border-b border-l border-tn-border px-3.5 py-3 ${rowBg}`}>
                          <div className="flex items-center gap-2">
                            {showConfirmAction ? (
                              <button
                                type="button"
                                onClick={() => openAssignmentModal(card)}
                                disabled={isPending}
                                className="whitespace-nowrap rounded-full bg-tn-blue px-3.5 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-tn-blue-deep disabled:cursor-not-allowed disabled:opacity-70"
                              >
                                {isPending && pendingAction === "confirm"
                                  ? "Confirming..."
                                  : card.vendor
                                    ? "Reassign Vendor"
                                    : "Confirm Assignment"}
                              </button>
                            ) : null}
                            {showStatusSelect ? (
                              <select
                                value={currentStatus}
                                disabled={isPending}
                                onChange={(event) => handleStatusChange(card, event.target.value)}
                                className="rounded-[8px] border border-tn-border bg-white px-2.5 py-2 text-[12.5px] text-tn-ink outline-none transition-colors focus:border-tn-blue disabled:cursor-not-allowed disabled:opacity-70"
                              >
                                <option value={currentStatus} disabled hidden>
                                  {bookingStatusLabel(currentStatus)}
                                </option>
                                {statusSelectOptions.map((option) => (
                                  <option key={option} value={option}>
                                    {bookingStatusLabel(option)}
                                  </option>
                                ))}
                              </select>
                            ) : null}
                            <RowMenu card={card} onViewDetails={handleViewDetails} />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1 text-[12.5px] text-tn-muted">
            <span>
              Showing {sortedCards.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}-{Math.min(safePage * PAGE_SIZE, sortedCards.length)} of {sortedCards.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                disabled={safePage <= 1}
                className="inline-flex min-h-[44px] items-center rounded-[8px] border border-tn-border px-4 py-1.5 font-semibold transition-colors hover:border-tn-blue hover:text-tn-blue-deep disabled:cursor-not-allowed disabled:opacity-50"
              >
                Prev
              </button>
              <span className="font-mono text-[12px]">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex min-h-[44px] items-center rounded-[8px] border border-tn-border px-4 py-1.5 font-semibold transition-colors hover:border-tn-blue hover:text-tn-blue-deep disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </div>

      <DetailsModal
        card={detailsCard}
        loading={detailsLoading}
        error={detailsError}
        whatsappOpened={detailsWhatsappOpened}
        markingWhatsapp={detailsMarking}
        onNotifyOpened={handleDetailsNotifyOpened}
        onMarkSent={handleDetailsMarkSent}
        onClose={() => setDetailsCard(null)}
      />

      <AssignmentModal
        open={open}
        bookingLabel={bookingLabel}
        vendors={vendors}
        loadingVendors={loadingVendors}
        selectedVendorId={selectedVendorId}
        setSelectedVendorId={setSelectedVendorId}
        assignError={assignError}
        selectedVendor={vendors.find((item) => String(item.id) === String(selectedVendorId))}
        assigning={assigning}
        onClose={closeAssignmentModal}
        onConfirm={handleConfirmAssignment}
        onRefresh={handleRefreshVendors}
        assignedBooking={assignedBooking}
        assignedVendorRecord={assignedVendorRecord}
        whatsappOpened={whatsappOpened}
        markingWhatsapp={markingWhatsapp}
        onNotifyOpened={handleNotifyOpened}
        onMarkSent={handleMarkWhatsappSent}
      />
    </>
  );
}
