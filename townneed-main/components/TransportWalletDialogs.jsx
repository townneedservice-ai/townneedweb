"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { apiFetch, apiJson } from "@/lib/api";
import { date, input, kinds, methods, money, primary, secondary } from "./TransportWalletViews";

export const base = "/api/v1/admin/transport/wallet";
const receiptExtensions = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

export function paise(value) {
  const raw = String(value || "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) throw new Error("Enter an amount with up to two decimal places.");
  const [whole, fraction = ""] = raw.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor > 2147483647) throw new Error("Amount exceeds wallet limits.");
  return minor;
}

export function send(path, body, method = "POST") {
  const isForm = body instanceof FormData;
  return apiJson(base + path, {
    method, ...(isForm ? { body } : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
}

export async function download(path, name) {
  const response = await apiFetch(base + path);
  if (!response.ok) throw new Error((await response.json()).error || "Download failed.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await response.blob());
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function downloadReceipt(entry, attachment = false) {
  return attachment ? download("/ledger/" + entry.id + "/receipt?attachment=1", "payment-" + entry.id + "." + receiptExtensions[entry.receipt.mimeType]) :
    download("/ledger/" + entry.id + "/receipt", "recharge-" + entry.id + ".txt");
}

export function WalletDialog({ title, onClose, children, footer, busy = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-labelledby="wallet-dialog-title"
    className="m-auto max-h-[92dvh] w-[min(94vw,36rem)] max-w-none overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="flex max-h-[91dvh] flex-col">
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
      <h2 id="wallet-dialog-title" className="text-lg font-bold text-tn-blue-deep">{title}</h2>
      <button type="button" aria-label="Close" disabled={busy} onClick={onClose} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><X size={20} /></button>
    </div>
    <div className="min-h-0 overflow-y-auto p-4 sm:p-6">{children}</div>
    {footer && <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">{footer}</div>}
    </div>
  </dialog>;
}

export function TransactionDialog({ driver, mode, onClose, onSaved }) {
  const request = useRef(null);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [settingsError, setSettingsError] = useState("");
  const [policy, setPolicy] = useState(null);
  const [kind, setKind] = useState("refund");
  const [method, setMethod] = useState("cash");
  const [amount, setAmount] = useState("");
  const recharge = mode === "recharge";
  let preview = null;
  try { if (amount !== "") preview = paise(amount); } catch { /* Form validation handles malformed amounts. */ }

  useEffect(() => {
    if (!recharge) return;
    const controller = new AbortController();
    apiJson(base + "/settings?" + new URLSearchParams({ cityKey: driver.city?.trim().toLowerCase() || "" }), { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setPolicy(data.settings); })
      .catch((failure) => { if (!controller.signal.aborted) setSettingsError(failure.message); });
    return () => controller.abort();
  }, [recharge, driver.city]);

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = new FormData(event.currentTarget);
    if (recharge && !form.get("receipt")?.size) form.delete("receipt");
    setError("");
    try {
      const amountMinor = kind === "reversal" && !recharge ? undefined : paise(amount);
      if (recharge && (!policy || amountMinor < policy.minimumRechargeMinor)) {
        throw new Error(policy ? "Minimum recharge is " + money(policy.minimumRechargeMinor) + "." : "Wallet settings are unavailable.");
      }
      if (!recharge && !window.confirm("Confirm " + kinds[kind].toLowerCase() + " for " + driver.name + "? This will create a permanent ledger entry.")) return;
      inFlight.current = true;
      setBusy(true);
      // Reuse the submission key on retries of the same financial operation.
      const fingerprint = JSON.stringify([...form.entries()].map(([key, value]) =>
        [key, typeof value === "string" ? value : [value.name, value.size, value.lastModified]]));
      if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, id: crypto.randomUUID() };
      const requestKey = request.current.id;
      let result;
      if (recharge) {
        form.delete("amount");
        form.set("vendorId", driver.id);
        form.set("amountMinor", amountMinor);
        form.set("requestKey", requestKey);
        result = await send("/recharges", form);
      } else {
        result = await send("/drivers/" + driver.id + "/adjustments", { kind, amountMinor, entryId: form.get("entryId"), remarks: form.get("remarks"), requestKey });
      }
      onSaved(result.data, recharge);
    } catch (failure) {
      setError(failure.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <WalletDialog title={recharge ? "Recharge driver wallet" : "Refund or adjust wallet"} onClose={onClose} busy={busy} footer={<>
      {recharge && <div className="flex justify-between gap-2 mb-2 text-sm"><span>Expected wallet balance</span>
        <strong className="text-emerald-800">{preview === null ? "—" : money(driver.balanceMinor + preview)}</strong></div>}
      {(error || settingsError) && <p role="alert" className="mb-2 rounded-lg bg-red-50 p-2 text-sm text-red-800">{error || settingsError}</p>}
      <button form="wallet-transaction-form" className={primary + " w-full"} disabled={busy || (recharge && !policy)}>{busy ? "Saving…" : recharge ? "Confirm recharge" : "Record wallet adjustment"}</button>
    </>}>
    <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50 p-3">
      <div className="font-bold text-tn-blue-deep">{driver.name}</div>
      <p className="text-xs text-slate-600">{[driver.city, ...driver.vehicles].filter(Boolean).join(" · ")}</p>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
        <div><dt>Current wallet balance</dt><dd className="font-bold">{money(driver.balanceMinor)}</dd></div>
        <div><dt>Available balance</dt><dd className="font-bold text-emerald-800">{money(driver.availableMinor)}</dd></div>
      </dl>
    </div>
    <form id="wallet-transaction-form" onSubmit={submit} className="grid gap-4">
      {!recharge && <label className="grid gap-1 text-sm font-medium">Action
        <select className={input} name="kind" value={kind} onChange={(event) => setKind(event.target.value)}>
          {["refund", "credit", "debit", "reversal"].map((value) => <option key={value} value={value}>{kinds[value]}</option>)}
        </select>
      </label>}
      {(recharge || kind !== "reversal") ? <label className="grid gap-1 text-sm font-medium">Amount (₹)
        <input name="amount" className={input} type="number" min={recharge ? Math.max(1, policy?.minimumRechargeMinor ?? 1) / 100 : 0.01} step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} />
      </label> : <label className="grid gap-1 text-sm font-medium">Original transaction ID<input name="entryId" className={input} required maxLength={64} /></label>}
      {recharge && <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Quick recharge amounts">
          {[100, 200, 500, 1000].map((value) => <button type="button" key={value} aria-pressed={preview === value * 100}
            disabled={Boolean(policy && value * 100 < policy.minimumRechargeMinor)}
            className={"rounded-lg border px-2 py-2 text-sm font-semibold disabled:opacity-40 " + (preview === value * 100 ? "border-blue-700 bg-blue-700 text-white" : "border-slate-200 hover:bg-blue-50")}
            onClick={() => setAmount(String(value))}>₹{value.toLocaleString("en-IN")}</button>)}
        </div>
        {policy && <p className="text-xs text-slate-600">Minimum {money(policy.minimumRechargeMinor)} · Recommended {money(policy.recommendedRechargeMinor)}</p>}
        {!policy && !settingsError && <p role="status" className="text-sm text-slate-600">Loading recharge limits…</p>}
        <fieldset><legend className="mb-1 text-sm font-medium">Payment method</legend>
          <div className="flex flex-wrap gap-3">{Object.entries(methods).map(([value, label]) => <label key={value} className="flex items-center gap-1 text-sm">
            <input type="radio" name="paymentMethod" value={value} checked={method === value} onChange={() => setMethod(value)} /> {label}
          </label>)}</div>
        </fieldset>
        <label className="grid gap-1 text-sm font-medium">Payment reference{method === "cash" ? " (optional)" : ""}
          <input name="paymentReference" className={input} required={method !== "cash"} maxLength={100} />
        </label>
        <label className="grid gap-1 text-sm font-medium">Payment received date<input name="paymentReceivedAt" className={input} type="date" defaultValue={today()} max={today()} required /></label>
        <label className="grid gap-1 text-sm font-medium">Payment receipt (optional)<input name="receipt" type="file" accept=".pdf,.png,.jpg,.jpeg" className={input} /></label>
      </>}
      <label className="grid gap-1 text-sm font-medium">{recharge ? "Remarks (optional)" : "Reason"}
        <textarea name="remarks" className={input} required={!recharge} maxLength={240} rows={2} />
      </label>
    </form>
  </WalletDialog>;
}

export function EntryDialog({ entry, onClose, onReceipt, onAttachment }) {
  const values = [
    ["Transaction ID", entry.id], ["Driver", entry.wallet.vendor.name], ["Type", kinds[entry.kind]], ["Booking ID", entry.bookingId],
    ["Amount", money(entry.amountMinor)], ["Previous balance", money(entry.beforeMinor)], ["Updated balance", money(entry.afterMinor)],
    ["Reserved balance", money(entry.reservedMinor)], ["Payment method", methods[entry.paymentMethod]], ["Payment reference", entry.paymentReference],
    ["Payment received", entry.paymentReceivedAt?.slice(0, 10)], ["Recorded", date(entry.createdAt)], ["Recorded by", entry.admin], ["Remarks", entry.remarks],
  ];
  return <WalletDialog title="Transaction details" onClose={onClose}>
    <dl className="grid gap-3 sm:grid-cols-2">{values.map(([label, value]) => <div className="min-w-0" key={label}>
      <dt className="text-xs font-semibold text-slate-600">{label}</dt><dd className="break-words text-sm">{value ?? "—"}</dd>
    </div>)}</dl>
    {entry.kind === "recharge" && <div className="mt-4 flex flex-wrap gap-2">
      <button className={primary} onClick={() => onReceipt(entry)}>Download recharge receipt</button>
      {entry.receipt && <button className={secondary} onClick={() => onAttachment(entry)}>Download payment attachment</button>}
    </div>}
  </WalletDialog>;
}
