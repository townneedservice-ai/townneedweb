"use client";

import { useState } from "react";
import { Activity, ArrowDownToLine, BadgeIndianRupee, Banknote, CircleAlert, LockKeyhole, Wallet } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const panel = "min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm";
export const primary = "tn-btn tn-btn-primary";
export const secondary = "tn-btn tn-btn-outline";
export const input = "w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900";
export const empty = "px-5 py-10 text-center text-sm text-slate-600";
export const money = (minor) => {
  const value = BigInt(minor || 0);
  const absolute = value < 0n ? -value : value;
  return (value < 0n ? "-" : "") + "₹" + (absolute / 100n).toLocaleString("en-IN") + "." + String(absolute % 100n).padStart(2, "0");
};
export const date = (value) => value ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(value)) : "—";
export const kinds = { recharge: "Recharge", reserve: "Reservation", release: "Hold released", fee: "Platform fee", tax: "Tax deduction", refund: "Refund", reversal: "Reversal", credit: "Credit adjustment", debit: "Debit adjustment" };
export const methods = { cash: "Cash", upi: "UPI", bank: "Bank transfer" };
export const statuses = { active: "Active", inactive: "Paused", unfunded: "Unfunded" };

export function Skeleton({ label = "Loading wallet records" }) {
  return <div className={panel + " grid gap-3 p-5"} role="status">
    <span className="sr-only">{label}</span>
    {[0, 1, 2].map((row) => <div key={row} className="h-8 animate-pulse rounded-lg bg-slate-100" />)}
  </div>;
}

export function Metrics({ values }) {
  const icons = [Wallet, Banknote, LockKeyhole, ArrowDownToLine, BadgeIndianRupee, CircleAlert];
  return <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
    {values.map(([label, value], index) => {
      const Icon = icons[index % icons.length];
      return <div className={panel + " p-3 sm:p-4"} key={label}>
        <Icon aria-hidden="true" size={17} className="mb-2 text-blue-700" />
        <dt className="text-xs font-medium text-slate-600 sm:text-sm">{label}</dt>
        <dd className="mt-1 break-words text-base font-bold tabular-nums text-tn-blue-deep sm:text-xl">{value}</dd>
      </div>;
    })}
  </dl>;
}

export function WalletMetrics({ data }) {
  if (!data) return <Skeleton label="Loading wallet totals" />;
  return <Metrics values={[
    ["Total wallet balance", money(data.balanceMinor)], ["Available balance", money(BigInt(data.balanceMinor) - BigInt(data.reservedMinor))],
    ["Reserved balance", money(data.reservedMinor)], ["Total recharges", money(data.rechargedMinor)],
    ["Platform fees collected", money(data.netRevenueMinor)], ["Low-balance drivers", data.lowBalance],
  ]} />;
}

export function WalletBadge({ driver }) {
  const color = { active: "bg-emerald-50 text-emerald-800", inactive: "bg-amber-50 text-amber-900", unfunded: "bg-slate-100 text-slate-700" };
  return <div className="flex flex-wrap gap-1">
    <span className={"rounded-full px-2 py-1 text-xs font-semibold " + color[driver.status]}>{statuses[driver.status]}</span>
    {driver.lowBalance && <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900">Low balance</span>}
  </div>;
}

const headers = "bg-slate-50 text-left text-xs font-semibold text-slate-600";
const cell = "px-3 py-3 align-middle";
const rowLine = "border-t border-slate-100";
const textAction = "rounded-md px-2 py-1 text-sm font-semibold text-blue-700 hover:bg-blue-50 focus-visible:outline focus-visible:outline-blue-600";

export function DriverDirectory({ rows, onRecharge, onView }) {
  if (!rows.length) return <p className={empty}>No drivers match your filters.</p>;
  function actions(driver) {
    return <div className="flex flex-wrap gap-2">
      <button type="button" className={primary} disabled={driver.status === "inactive"} aria-label={"Recharge " + driver.name} onClick={() => onRecharge(driver)}>Recharge</button>
      <button type="button" className={secondary} aria-label={"View details for " + driver.name} onClick={() => onView(driver)}>View details</button>
    </div>;
  }
  return <>
    <div className="hidden overflow-x-auto xl:block">
      <table className="w-full text-sm">
        <thead className={headers}><tr>{["Driver", "City / Vehicle", "Total", "Available", "Reserved", "Status", "Last transaction", "Actions"].map((name) => <th scope="col" className={cell} key={name}>{name}</th>)}</tr></thead>
        <tbody>{rows.map((driver) => <tr className={rowLine + " hover:bg-slate-50"} key={driver.id}>
          <td className={cell}><strong>{driver.name}</strong><div className="text-xs text-slate-600">{driver.mobileNumber || "—"}</div></td>
          <td className={cell}>{driver.city || "—"}<div className="text-xs text-slate-600">{driver.vehicles.join(", ")}</div></td>
          <td className={cell + " whitespace-nowrap"}>{money(driver.balanceMinor)}</td>
          <td className={cell + " whitespace-nowrap font-semibold text-emerald-800"}>{money(driver.availableMinor)}</td>
          <td className={cell + " whitespace-nowrap"}>{money(driver.reservedMinor)}</td>
          <td className={cell}><WalletBadge driver={driver} /></td>
          <td className={cell + " min-w-28 text-xs"}>{date(driver.lastTransactionAt)}</td>
          <td className={cell}>{actions(driver)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="grid gap-3 p-3 sm:grid-cols-2 xl:hidden">{rows.map((driver) => <article key={driver.id} className="rounded-xl border border-slate-200 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="break-words font-bold">{driver.name}</h3><p className="text-xs text-slate-600">{[driver.mobileNumber, driver.city, ...driver.vehicles].filter(Boolean).join(" · ")}</p></div>
        <WalletBadge driver={driver} />
      </div>
      <dl className="my-3 grid grid-cols-3 gap-2 border-y border-slate-100 py-3 text-xs">
        {[["Total", driver.balanceMinor], ["Available", driver.availableMinor], ["Reserved", driver.reservedMinor]].map(([label, value]) =>
          <div key={label}><dt className="text-slate-600">{label}</dt><dd className="break-words font-bold tabular-nums">{money(value)}</dd></div>)}
      </dl>
      <p className="mb-3 text-xs text-slate-600">Last transaction {date(driver.lastTransactionAt)}</p>
      {actions(driver)}
    </article>)}</div>
  </>;
}

function EntryAmount({ entry }) {
  const change = BigInt(entry.afterMinor) - BigInt(entry.beforeMinor);
  return <span className={"whitespace-nowrap font-semibold tabular-nums " + (change > 0n ? "text-emerald-800" : change < 0n ? "text-red-700" : "text-slate-700")}>
    {change > 0n ? "+" + money(change) : change < 0n ? money(change) : money(entry.amountMinor)}
  </span>;
}

export function EntryTable({ rows, onDetails, onReceipt }) {
  if (!rows.length) return <p className={empty}>No transactions match these filters.</p>;
  return <>
    <div className="hidden overflow-x-auto lg:block"><table className="w-full text-sm"><thead className={headers}><tr>
      {["Transaction ID", "Driver", "Type", "Booking ID", "Payment", "Amount", "Balance", "Date", "Admin", "Actions"].map((name) => <th scope="col" className={cell} key={name}>{name}</th>)}
    </tr></thead><tbody>{rows.map((entry) => <tr className={rowLine} key={entry.id}>
      <td className={cell}><span title={entry.id}>{entry.id.slice(0, 8)}</span></td>
      <td className={cell}>{entry.wallet.vendor.name}</td><td className={cell}>{kinds[entry.kind]}</td>
      <td className={cell}><span title={entry.bookingId || undefined}>{entry.bookingId?.slice(0, 8) || "—"}</span></td>
      <td className={cell}>{methods[entry.paymentMethod] || "—"}</td><td className={cell}><EntryAmount entry={entry} /></td>
      <td className={cell + " whitespace-nowrap"}>{money(entry.afterMinor)}</td><td className={cell + " min-w-28 text-xs"}>{date(entry.createdAt)}</td><td className={cell + " break-all text-xs"}>{entry.admin || "—"}</td>
      <td className={cell}><button className={textAction} onClick={() => onDetails(entry)}>Details</button>
        {entry.kind === "recharge" && <button className={textAction} onClick={() => onReceipt(entry)}>Receipt</button>}</td>
    </tr>)}</tbody></table></div>
    <div className="grid gap-3 p-3 sm:grid-cols-2 lg:hidden">{rows.map((entry) => <article className="rounded-xl border border-slate-200 p-3 text-sm" key={entry.id}>
      <div className="flex justify-between gap-2"><strong>{kinds[entry.kind]}</strong><EntryAmount entry={entry} /></div>
      <p>{entry.wallet.vendor.name}</p><p className="text-xs text-slate-600">{date(entry.createdAt)} · {methods[entry.paymentMethod] || "Balance " + money(entry.afterMinor)}</p>
      <button className={textAction} onClick={() => onDetails(entry)}>Details</button>
      {entry.kind === "recharge" && <button className={textAction} onClick={() => onReceipt(entry)}>Receipt</button>}
    </article>)}</div>
  </>;
}

export function RevenueView({ data, vehicles, cities }) {
  const [period, setPeriod] = useState("day");
  if (!data) return <Skeleton label="Loading revenue" />;
  const series = data.periods.filter((item) => item.period === period).slice(0, 30).reverse()
    .map((item) => ({ date: item.starts, net: Number(item.netRevenueMinor) / 100 }));
  const groups = [
    ["Revenue by city", (item) => item.cityKey, (item) => cities.find(({ key }) => key === item.cityKey)?.name || item.cityKey],
    ["Revenue by vehicle", (item) => item.vehicleTypeId, (item) => vehicles.find(([id]) => id === item.vehicleTypeId)?.[1] || "Vehicle #" + item.vehicleTypeId],
    ["Platform fee by driver", (item) => item.vendorId, (item) => item.vendorName || "Driver #" + item.vendorId],
  ];
  return <div className="grid gap-4">
    <Metrics values={[
      ["Net platform revenue", money(data.netRevenueMinor)], ["Wallet recharges", money(data.rechargedMinor)],
      ["Tax collected", money(data.taxMinor)], ["Current wallet liability", money(data.balanceMinor)],
      ["Gross platform fees", money(data.earnedMinor)], ["Refunds", money(data.refundedMinor)],
      ["Current reserved balance", money(data.reservedMinor)], ["Completed bookings", data.completedBookings], ["Active drivers", data.activeDrivers],
      ["Low-balance drivers", data.lowBalance],
    ]} />
    <p role="status" className={"rounded-xl px-4 py-3 text-sm " + (data.reconciled ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900")}>
      Ledger reconciliation {data.reconciled ? "matched" : "mismatch"} · {money(data.ledgerLiabilityMinor)} current ledger liability
    </p>
    <section className={panel + " p-4"}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-bold"><Activity size={18} aria-hidden="true" /> Net platform earnings</h2>
        <label className="flex items-center gap-2 text-sm">Period<select className={input} value={period} onChange={(event) => setPeriod(event.target.value)}><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option></select></label>
      </div>
      {series.length ? <>
        <div className="h-56 min-w-0" aria-label="Net platform earnings chart"><ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ right: 10, left: 6 }}><CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tickFormatter={(value) => value.slice(5)} tick={{ fontSize: 11 }} />
            <YAxis width={50} tickFormatter={(value) => "₹" + value} tick={{ fontSize: 11 }} />
            <Tooltip formatter={(value) => [money(Math.round(Number(value) * 100)), "Net platform earnings"]} />
            <Bar dataKey="net" fill="#1959dc" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer></div>
        <details className="mt-2 text-sm"><summary className="cursor-pointer font-semibold text-blue-700">View chart values</summary><ul className="mt-2 max-h-48 overflow-auto">{series.map((item) => <li key={item.date}>{item.date} · {money(Math.round(item.net * 100))}</li>)}</ul></details>
      </> : <p className={empty}>No earnings recorded in this date range.</p>}
    </section>
    <div className="grid gap-3 lg:grid-cols-3">{groups.map(([title, keyFor, labelFor]) => {
      const items = data.groups.filter(keyFor).sort((a, b) => Number(BigInt(b.netRevenueMinor) - BigInt(a.netRevenueMinor)));
      return <section className={panel + " p-4"} key={title}><h2 className="font-bold">{title}</h2>
        {items.length ? <table className="mt-2 w-full text-sm"><thead className={headers}><tr><th className="p-2" scope="col">Name</th><th className="p-2 text-right" scope="col">Net fees</th><th className="p-2 text-right" scope="col">Tax</th></tr></thead>
          <tbody>{items.map((item) => <tr className={rowLine} key={keyFor(item)}><td className="break-words p-2">{labelFor(item)}</td><td className="p-2 text-right">{money(item.netRevenueMinor)}</td><td className="p-2 text-right">{money(item.taxMinor)}</td></tr>)}</tbody></table> :
          <p className="mt-3 text-sm text-slate-600">No deductions recorded.</p>}
      </section>;
    })}</div>
  </div>;
}
