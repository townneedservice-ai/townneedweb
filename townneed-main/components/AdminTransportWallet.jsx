"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, History, Settings, TrendingUp, Wallet, X } from "lucide-react";
import { AdminShell } from "./AdminShell";
import { apiJson } from "@/lib/api";
import { ADMIN_AUTH_COOKIE, ADMIN_AUTH_STORAGE_KEY, clearBrowserCookie } from "@/lib/session";
import { whatsappMessageLink } from "@/lib/transport";
import { base, download, downloadReceipt, EntryDialog, send, TransactionDialog } from "./TransportWalletDialogs";
import { WalletSettings } from "./TransportWalletSettings";
import { date, DriverDirectory, EntryTable, input, kinds, Metrics, money, panel, primary, RevenueView, secondary, Skeleton, statuses, WalletBadge, WalletMetrics } from "./TransportWalletViews";

const tabs = [
  ["drivers", "Driver wallets", Wallet], ["ledger", "Transaction ledger", History],
  ["revenue", "Revenue & earnings", TrendingUp], ["settings", "Wallet settings", Settings],
];
const configurationPath = "/api/v1/admin/transport/configuration";
const labelStyle = "grid gap-1 text-sm font-medium text-slate-700";

function useWalletData(url, revision = 0) {
  const [result, setResult] = useState({});
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    apiJson(url, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setResult({ url, revision, data }); })
      .catch((failure) => { if (!controller.signal.aborted) setResult({ url, revision, error: failure }); });
    return () => controller.abort();
  }, [url, revision]);
  return result.url === url && result.revision === revision ? result : {};
}

function SelectFilter({ label, name, options }) {
  return <label className={labelStyle}>{label}<select className={input} name={name}>
    <option value="">All</option>{options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
  </select></label>;
}

function Filters({ tab, driver, cities, vehicles, filterKey, initialSearch, onSearch, onClear }) {
  return <form key={filterKey} className={panel + " grid gap-3 p-3 sm:p-4"} onSubmit={onSearch}>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {tab !== "revenue" && <label className={labelStyle}>Search<input className={input} name="q" defaultValue={initialSearch} maxLength={120} placeholder={tab === "drivers" ? "Driver name or phone" : "Driver, booking or transaction ID"} /></label>}
      {!driver && tab !== "revenue" && <>
        <SelectFilter label="City" name="cityKey" options={cities.map(({ key, name }) => [key, name])} />
        <SelectFilter label="Vehicle" name="vehicleTypeId" options={vehicles} />
      </>}
      {tab === "drivers" ? <SelectFilter label="Wallet status" name="status" options={Object.entries(statuses)} /> : <>
        {tab === "ledger" && <SelectFilter label="Transaction type" name="kind" options={Object.entries(kinds)} />}
        <label className={labelStyle}>From<input className={input} type="date" name="from" /></label>
        <label className={labelStyle}>To<input className={input} type="date" name="to" /></label>
      </>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <button className={primary}>Apply filters</button>
      <button className={secondary} type="button" onClick={onClear}>Clear filters</button>
      {tab === "revenue" && <span className="text-xs text-slate-600">Wallet balances and driver counts show current totals.</span>}
    </div>
  </form>;
}

function Pagination({ data, page, onPage }) {
  return <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-3 text-sm text-slate-600">
    <span>{data.count ? ((page - 1) * data.pageSize + 1) + "–" + Math.min(page * data.pageSize, data.count) + " of " + data.count : "0 records"}</span>
    <div className="flex items-center gap-2">
      <button className={secondary + " disabled:opacity-40"} type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
      <span>Page {page}</span>
      <button className={secondary + " disabled:opacity-40"} type="button" disabled={page * data.pageSize >= data.count} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
    </div>
  </div>;
}

function DriverOverview({ driver, onBack, onRecharge, onAdjust, onStatus, onStatement, updating }) {
  const share = whatsappMessageLink(driver.whatsappNumber, [
    "TownNeed driver wallet statement", "Driver: " + driver.name,
    "Total balance: " + money(driver.balanceMinor), "Available balance: " + money(driver.availableMinor),
    "Reserved balance: " + money(driver.reservedMinor), "Total recharges: " + money(driver.totals.recharge),
    "Net platform fees: " + money(driver.totals.feeNet), "Tax deductions: " + money(driver.totals.taxNet),
    "Last transaction: " + date(driver.lastTransactionAt),
  ].join("\n"));
  return <>
    <section className={panel + " p-4 sm:p-5"}>
      <button className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-blue-700" onClick={onBack}><ArrowLeft size={16} /> All driver wallets</button>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="text-xl font-bold text-tn-blue-deep">{driver.name}</h2>
          <p className="text-sm text-slate-600">{[driver.mobileNumber, driver.city, ...driver.vehicles].filter(Boolean).join(" · ")}</p></div>
        <WalletBadge driver={driver} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={primary} disabled={driver.status === "inactive"} onClick={onRecharge}>Recharge wallet</button>
        {driver.status !== "unfunded" && <>
          <button className={secondary} disabled={updating} onClick={onAdjust}>Refund or adjust</button>
          <button className={secondary} disabled={updating} onClick={onStatus}>{updating ? "Updating…" : driver.status === "active" ? "Pause wallet" : "Activate wallet"}</button>
        </>}
        <a className={secondary} href="#wallet-transactions">View transactions</a>
        <button className={secondary} onClick={onStatement}><Download size={16} aria-hidden="true" /> Download wallet statement</button>
        {share ? <a className={secondary} href={share} target="_blank" rel="noopener noreferrer">Share wallet statement on WhatsApp</a> :
          <span className="self-center text-xs text-slate-600">WhatsApp sharing requires a registered number.</span>}
      </div>
    </section>
    <Metrics values={[
      ["Total balance", money(driver.balanceMinor)], ["Available balance", money(driver.availableMinor)],
      ["Reserved balance", money(driver.reservedMinor)], ["Recharges", money(driver.totals.recharge)],
      ["Net platform fees", money(driver.totals.feeNet)], ["Tax deductions", money(driver.totals.taxNet)],
    ]} />
  </>;
}

export function AdminTransportWallet() {
  const [tab, setTab] = useState("drivers");
  const [driverId, setDriverId] = useState(null);
  const [filters, setFilters] = useState({});
  const [filterKey, setFilterKey] = useState(0);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null);
  const [entry, setEntry] = useState(null);
  const [toast, setToast] = useState(null);
  const [revision, setRevision] = useState(0);
  const [updating, setUpdating] = useState(false);
  const active = driverId ? "ledger" : tab;
  const params = new URLSearchParams({ ...filters, page, ...(driverId ? { vendorId: driverId } : {}) }).toString();
  const config = useWalletData(configurationPath, revision);
  const result = useWalletData(active === "settings" ? null : base + "/" + active + "?" + params, revision);
  const totals = useWalletData(tab === "drivers" && !driverId ? base + "/revenue" : null, revision);
  const detail = useWalletData(driverId ? base + "/drivers?vendorId=" + driverId : null, revision);
  const driver = detail.data?.rows[0];
  const cities = config.data?.cities || [];
  const vehicles = (config.data?.vehicleTypes || []).map((type) => [type.id,
    config.data.categories?.find((category) => category.id === type.subcategoryId)?.label || "Vehicle #" + type.id]);
  const errors = [result.error, totals.error, detail.error, config.error];
  const sessionExpired = errors.some((failure) => failure?.status === 401);
  const error = errors.find(Boolean);
  function signInAgain() {
    window.sessionStorage.removeItem(ADMIN_AUTH_STORAGE_KEY);
    clearBrowserCookie(ADMIN_AUTH_COOKIE);
    window.location.assign("/admin/login");
  }

  useEffect(() => {
    const transaction = new URLSearchParams(window.location.search).get("transaction");
    if (transaction) { setTab("ledger"); setFilters({ q: transaction }); }
  }, []);

  function clear() {
    setFilters({}); setPage(1); setFilterKey((key) => key + 1);
  }
  function navigate(next, nextDriver = null) {
    if (next === tab && nextDriver === driverId) return;
    setTab(next); setDriverId(nextDriver); clear();
  }
  function search(event) {
    event.preventDefault();
    setPage(1);
    setFilters(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value)));
  }
  function refresh() { setRevision((value) => value + 1); }
  function report(failure) { setToast({ message: failure.message, error: true }); }
  function exportCsv(query, filename) { download("/ledger.csv?" + query, filename).catch(report); }
  function receipt(row, attachment = false) { downloadReceipt(row, attachment).catch(report); }
  async function changeStatus() {
    const activeNext = driver.status !== "active";
    if (!window.confirm((activeNext ? "Activate" : "Pause") + " the wallet for " + driver.name + "?")) return;
    setUpdating(true);
    try {
      await send("/drivers/" + driver.id + "/status", { active: activeNext }, "PATCH");
      setToast({ message: activeNext ? "Wallet activated." : "Wallet paused." });
      refresh();
    } catch (failure) { report(failure); }
    finally { setUpdating(false); }
  }
  function saved(row, recharge) {
    setDialog(null);
    setToast({ message: recharge ? "Recharge recorded successfully." : "Wallet adjustment recorded.", receipt: recharge ? row : null });
    refresh();
  }

  return <AdminShell title="Transport Wallet" active="/admin/transport/wallet">
    <div className="grid min-w-0 gap-4 text-slate-900">
      <nav className={panel + " grid grid-cols-2 gap-1 p-1 sm:flex sm:flex-wrap"} aria-label="Transport wallet sections">
        {tabs.map(([key, label, Icon]) => <button type="button" key={key} aria-current={key === tab ? "page" : undefined}
          className={"flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold " + (key === tab ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-50")}
          onClick={() => navigate(key)}><Icon size={17} aria-hidden="true" />{label}</button>)}
      </nav>
      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
        <span>{sessionExpired ? "Your admin session is no longer valid. Sign in again to access the wallet." : error.message}</span>
        <button className={secondary} onClick={sessionExpired ? signInAgain : refresh}>{sessionExpired ? "Sign in again" : "Retry"}</button>
      </div>}
      {tab === "settings" && <WalletSettings cities={cities} />}
      {tab === "drivers" && !driverId && !totals.error && !sessionExpired && <WalletMetrics data={totals.data} />}
      {driverId && (driver ? <DriverOverview driver={driver} updating={updating}
        onBack={() => navigate("drivers")} onRecharge={() => setDialog({ driver, mode: "recharge" })}
        onAdjust={() => setDialog({ driver, mode: "adjust" })} onStatus={changeStatus}
        onStatement={() => exportCsv(new URLSearchParams({ vendorId: driver.id }), "driver-wallet-" + driver.id + ".csv")} /> :
        detail.data ? <p className={panel + " p-4"}>Driver wallet unavailable. <button className={secondary} onClick={() => navigate("drivers")}>All driver wallets</button></p> : !detail.error && <Skeleton label="Loading driver wallet" />)}
      {active !== "settings" && <Filters tab={active} driver={driverId} cities={cities} vehicles={vehicles} filterKey={filterKey} initialSearch={filters.q} onSearch={search} onClear={clear} />}
      {active === "revenue" && !result.error && <RevenueView data={result.data} cities={cities} vehicles={vehicles} />}
      {["drivers", "ledger"].includes(active) && <section id="wallet-transactions" className={panel + " scroll-mt-4"}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
          <h2 className="font-bold text-tn-blue-deep">{active === "drivers" ? "Driver directory" : driverId ? "Driver transactions" : "Transactions"}</h2>
          {active === "ledger" && <button className={secondary} onClick={() => exportCsv(params, "transport-wallet-ledger.csv")}><Download size={16} aria-hidden="true" /> Export CSV</button>}
        </div>
        {!result.data && !result.error && <Skeleton />}
        {result.data && <>
          {active === "drivers" ? <DriverDirectory rows={result.data.rows} onView={(selected) => navigate("drivers", selected.id)}
            onRecharge={(selected) => setDialog({ driver: selected, mode: "recharge" })} /> :
            <EntryTable rows={result.data.rows} onDetails={setEntry} onReceipt={receipt} />}
          <Pagination data={result.data} page={page} onPage={setPage} />
        </>}
      </section>}
      {dialog && <TransactionDialog {...dialog} onClose={() => setDialog(null)} onSaved={saved} />}
      {entry && <EntryDialog entry={entry} onClose={() => setEntry(null)} onReceipt={receipt} onAttachment={(row) => receipt(row, true)} />}
      {toast && <div role={toast.error ? "alert" : "status"} className={"fixed inset-x-3 bottom-3 z-50 flex max-w-md flex-wrap items-center gap-2 rounded-xl border p-3 text-sm shadow-xl sm:left-auto " + (toast.error ? "border-red-200 bg-red-50 text-red-900" : "border-emerald-200 bg-white text-emerald-900")}>
        <span className="flex-1 font-semibold">{toast.message}</span>
        {toast.receipt && <button className="font-semibold text-blue-700 underline" onClick={() => receipt(toast.receipt)}>Download recharge receipt</button>}
        <button className="p-1" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={16} /></button>
      </div>}
    </div>
  </AdminShell>;
}
