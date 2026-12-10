"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { AdminShell } from "./AdminShell";
import { WalletDialog } from "./TransportWalletDialogs";
import { date, input, panel, primary, secondary, Skeleton } from "./TransportWalletViews";
import { Assignment, Badge, Customer, eventLabels, Fare, PaymentBadge, Ride, Section, Settlement, Summary, Timeline } from "./TransportDispatchSections";
import { adminTransportPath, fareAmount, statusLabels, transportBookingReference, transportRequest, whatsappLink, whatsappMessageLink } from "@/lib/transport";

const assignableStatuses = ["requested", "assigned", "confirmed"];
const assignmentActions = ["assign", "reassign"];
const dialogNames = { assign: "Confirm Driver Assignment", reassign: "Confirm Driver Reassignment", complete: "Complete Ride", cancel: "Cancel Booking", cash: "Confirm Cash Collected", decline: "Mark Driver Declined" };

export function TransportDispatchDetail({ id }) {
  const [booking, setBooking] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [message, setMessage] = useState(null);
  const [statement, setStatement] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [reload, setReload] = useState(0);
  const [dialog, setDialog] = useState(null);
  const pending = useRef(false);
  const path = adminTransportPath + "/bookings/" + encodeURIComponent(id);
  const current = booking?.assignments.find((item) => !item.releasedAt);
  const driver = current || booking?.assignments[0];
  const assignable = assignableStatuses.includes(booking?.status);
  const selected = candidates.find((item) => item.id === selectedId && item.id !== current?.vehicleId);
  const hold = booking?.walletDispatch?.hold;
  const reserved = booking?.walletDispatch?.reservedMinor ?? 0;

  useEffect(() => {
    const controller = new AbortController();
    setRefreshing(true);
    transportRequest(path, { signal: controller.signal }).then(async ({ data }) => {
      if (controller.signal.aborted) return;
      setBooking(data);
      if (!assignableStatuses.includes(data.status)) return;
      const result = await transportRequest(path + "/candidates", { signal: controller.signal });
      if (!controller.signal.aborted) setCandidates(result.data);
    }).catch((failure) => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setRefreshing(false); });
    return () => controller.abort();
  }, [path, reload]);

  function refresh() {
    setRefreshing(true);
    setCandidates([]);
    setMessage(null);
    setReload((value) => value + 1);
  }

  async function act(action, values = {}) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await transportRequest(path + "/actions", { method: "POST", body: {
        action, version: booking.version, assignmentId: current?.id, ...values,
      } });
      setBooking(data);
      setDialog(null);
      setSelectedId(null);
      setStatement(null);
      setNotice(action === "cash" ? "Cash collection recorded." : (eventLabels[action] || statusLabels[data.status]) + ".");
      refresh();
    } catch (failure) {
      setError(failure.message);
      if (failure.status === 409) { setDialog(null); setSelectedId(null); refresh(); }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function previewShare() {
    if (message) { setMessage(null); return; }
    setError("");
    try {
      const { data } = await transportRequest(path);
      if (data.version !== booking.version) { setError("Booking changed. Review the current driver before sharing."); refresh(); return; }
      const share = whatsappLink(data, { ...current, whatsapp: data.shareWhatsApp });
      if (!share) throw new Error("The assigned driver has no valid WhatsApp number.");
      setMessage(share);
    } catch (failure) { setError(failure.message); }
  }

  async function showWalletStatement() {
    try {
      const { data } = await transportRequest(adminTransportPath + "/wallet/statements/" + encodeURIComponent(id));
      const share = whatsappMessageLink(data.driver.whatsappNumber, [
        "TownNeed wallet statement", "Driver: " + data.driver.name, "Booking: " + transportBookingReference(id),
        "Customer fare collected: " + fareAmount(data.customerFareMinor), "Platform fee deducted: " + fareAmount(data.platformFeeMinor),
        "Tax deducted: " + fareAmount(data.taxMinor), "Available wallet balance: " + fareAmount(data.availableMinor),
      ].join("\n"));
      if (!share) throw new Error("The driver has no valid WhatsApp number.");
      setStatement(share);
    } catch (failure) { setError(failure.message); }
  }

  function openDialog(action) {
    setError("");
    setDialog(action);
  }

  function submitDialog(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const assignment = assignmentActions.includes(dialog);
    if (assignment && !selected?.walletEligible) return;
    act(dialog, { ...(values.has("reason") ? { reason: values.get("reason") } : {}), ...(assignment ? { vehicleId: selected.id } : {}) });
  }

  const tone = booking?.status === "cancelled" ? "red" : booking?.status === "completed" ? "green" : "blue";
  const canCancel = booking && !["cancelled", "completed"].includes(booking.status);
  const canCollect = booking?.status === "completed" && !booking.cashCollectedAt;
  return <AdminShell title="Transport Booking Details" active="/admin/transport">
    <div className="grid min-w-0 gap-4 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin/transport/bookings" className="inline-flex items-center gap-1 text-sm font-semibold text-blue-800"><ArrowLeft size={16} aria-hidden="true" /> Back to transport bookings</Link>
        <button type="button" className={secondary} disabled={busy || refreshing} onClick={() => { setError(""); refresh(); }}><RefreshCw size={15} aria-hidden="true" /> {refreshing ? "Refreshing…" : "Refresh booking details"}</button>
      </div>
      {error && !dialog && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{notice}</p>}
      {!booking && !error && <Skeleton label="Loading booking details" />}
      {booking && <>
        <header className={panel + " flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5"}>
          <div><h1 className="text-xl font-bold text-tn-blue-deep">Booking {transportBookingReference(booking.id)}</h1><p className="text-sm text-slate-600">{date(booking.createdAt)}</p></div>
          <div className="flex flex-wrap gap-2"><Badge tone={tone}>{statusLabels[booking.status]}</Badge><PaymentBadge booking={booking} /></div>
        </header>
        <Summary booking={booking} />
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="grid min-w-0 gap-4"><Customer booking={booking} /><Ride booking={booking} /><Fare booking={booking} /></div>
          <div className="grid min-w-0 gap-4">
            {driver && <Section title="Assigned driver">
              <p className="break-words font-semibold">{driver.vendorName}</p><p className="break-words text-sm text-slate-600">{[driver.mobile, booking.trip.vehicleName, driver.registrationNumber].filter(Boolean).join(" · ")}</p>
              <p className="text-xs text-slate-600">Assigned {date(driver.createdAt)}{driver.releasedAt && " · Released " + date(driver.releasedAt)}</p>
              {current && <p className="text-sm">Reserved wallet amount <strong>{fareAmount(reserved)}</strong></p>}
              <div className="flex flex-wrap gap-2">
                {driver.mobile && <a className={secondary} href={"tel:" + driver.mobile}>Call Driver</a>}
                {current && assignable && <button className={secondary} disabled={busy || !booking.shareWhatsApp} type="button" onClick={previewShare} aria-expanded={Boolean(message)}>Share on WhatsApp</button>}
              </div>
              {message && <><pre className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-xs">{message.message}</pre><a className={primary} href={message.url} target="_blank" rel="noopener noreferrer">Open WhatsApp</a></>}
            </Section>}
            {assignable && <Assignment candidates={candidates} current={current} walletRule={booking.walletDispatch?.rule}
              selected={selected} onSelect={setSelectedId} loading={refreshing} busy={busy} onConfirm={() => openDialog(current ? "reassign" : "assign")} />}
            {(canCancel || canCollect) && <Section title="Booking actions">
              <fieldset disabled={busy} className="grid gap-3">
                {booking.status === "assigned" && current && <form className="grid gap-2" onSubmit={(event) => {
                  event.preventDefault(); act("confirm", { channel: new FormData(event.currentTarget).get("channel") });
                }}>
                  <label className="grid gap-1 text-sm">Driver confirmed via<select className={input} name="channel" required defaultValue=""><option value="">Select channel</option><option value="whatsapp">WhatsApp</option><option value="phone">Phone call</option></select></label>
                  <button className={primary} type="submit">Confirm Driver Acceptance</button>
                </form>}
                {booking.status === "confirmed" && <button className={primary} onClick={() => act("pickup")}>Mark Picked Up</button>}
                {booking.status === "picked_up" && <button className={primary} onClick={() => openDialog("complete")}>Mark Completed</button>}
                {canCollect && <button className={primary} onClick={() => openDialog("cash")}>Confirm Cash Collected</button>}
                <div className="flex flex-wrap gap-2">
                  {current && assignable && <button className={secondary} onClick={() => openDialog("decline")}>Mark Driver Declined</button>}
                  {canCancel && <button type="button" className="rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-800 hover:bg-red-50" onClick={() => openDialog("cancel")}>Cancel Booking</button>}
                </div>
              </fieldset>
            </Section>}
            {booking.status === "completed" && <Settlement booking={booking} onStatement={showWalletStatement} statement={statement} />}
            <Timeline booking={booking} />
            {!!booking.assignments.length && <Section title="Assignment history"><ul className="grid gap-2 text-xs">
              {booking.assignments.map((item) => <li className="break-words border-b border-slate-100 pb-2 last:border-0" key={item.id}>
                <strong>{item.vendorName} · {item.registrationNumber}</strong><p>Assigned by {item.createdBy} · {date(item.createdAt)}</p>
                {item.confirmedAt && <p>Confirmed via {item.channel} · {date(item.confirmedAt)}</p>}
                {item.releasedAt && <p>Released {date(item.releasedAt)} · {item.releaseReason}</p>}
              </li>)}
            </ul></Section>}
          </div>
        </div>
      </>}
      {dialog && <WalletDialog title={dialogNames[dialog]} onClose={() => setDialog(null)} busy={busy}>
        <form className="grid gap-3" onSubmit={submitDialog}>
          {assignmentActions.includes(dialog) && <p className="text-sm">Assign {selected?.vendorName} and reserve <strong>{fareAmount(selected?.requiredMinor ?? 0)}</strong> from the wallet.</p>}
          {dialog === "complete" && <dl className="grid gap-1 text-sm"><div><dt>Platform fee deduction</dt><dd><strong>{fareAmount(hold?.feeMinor ?? 0)}</strong></dd></div><div><dt>Tax deduction</dt><dd><strong>{fareAmount(hold?.taxMinor ?? 0)}</strong></dd></div></dl>}
          {dialog === "cash" && <p className="text-sm">Confirm receipt of {fareAmount(booking.fare.totalMinor, booking.fare.currency)} in cash.</p>}
          {["cancel", "decline"].includes(dialog) && <>
            {hold && <p className="text-sm">{fareAmount(reserved)} will be released to the driver wallet.</p>}
            <label className="grid gap-1 text-sm font-medium">{dialog === "cancel" ? "Cancellation reason" : "Decline or unavailable reason"}<textarea className={input} name="reason" required maxLength={300} rows={3} /></label>
          </>}
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <button className={primary} disabled={busy}>{busy ? "Saving…" : dialog === "cancel" ? "Confirm cancellation" : dialog === "decline" ? "Confirm driver decline" : dialogNames[dialog]}</button>
        </form>
      </WalletDialog>}
    </div>
  </AdminShell>;
}
