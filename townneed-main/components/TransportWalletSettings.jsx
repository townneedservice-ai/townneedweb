"use client";

import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { base, paise, send } from "./TransportWalletDialogs";
import { panel as card, input as control, primary as button, Skeleton } from "./TransportWalletViews";

const settingsFields = [
  ["minimumRechargeMinor", "Minimum recharge"], ["recommendedRechargeMinor", "Recommended recharge"],
  ["lowBalanceMinor", "Low balance warning"], ["minimumAssignmentMinor", "Minimum available for assignment"],
];

export function WalletSettings({ cities }) {
  const [city, setCity] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    setNotice("");
    apiJson(base + "/settings?" + new URLSearchParams({ cityKey: city }), { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setData(data); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [city]);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const settings = {
        enabled: form.has("enabled"), taxSettlement: form.get("taxSettlement"), taxApproval: form.get("taxApproval"),
        ...Object.fromEntries(settingsFields.map(([key]) => [key, paise(form.get(key))])),
      };
      await send("/settings", { cityKey: city, settings }, "PUT");
      setNotice("Wallet settings saved.");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className={card + " p-4 sm:p-6"}>
    <h2 className="text-lg font-bold text-tn-blue-deep">Wallet settings</h2>
    <label className="mt-2 grid max-w-xs gap-1 text-sm">Scope
      <select className={control} value={city} disabled={busy} onChange={(event) => setCity(event.target.value)}>
        <option value="">Global</option>{cities.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
    {!data && !error && <div className="mt-4"><Skeleton label="Loading wallet settings" /></div>}
    {data && <form key={city} onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-2">
      <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" name="enabled"
        defaultChecked={data.settings.enabled} /> Enforce prepaid balance for new bookings</label>
      <p className="text-sm text-tn-muted sm:col-span-2">When enforced, assignment is blocked if the driver has insufficient available balance. Existing bookings retain their original wallet terms.</p>
      {settingsFields.map(([key, label]) => <label key={key} className="grid gap-1 text-sm">{label} (₹)
        <input className={control} name={key} type="number" min="0" step="0.01" required defaultValue={data.settings[key] / 100} />
      </label>)}
      <label className="grid gap-1 text-sm">TownNeed tax settlement
        <select name="taxSettlement" className={control} defaultValue={data.settings.taxSettlement}>
          <option value="none">Do not deduct tax</option><option value="platform_only">Only platform-only tax</option>
          <option value="all">All snapshot tax explicitly assigned to TownNeed</option>
        </select>
      </label>
      <label className="grid gap-1 text-sm">Tax approval reference
        <input name="taxApproval" className={control} maxLength={240} defaultValue={data.settings.taxApproval} />
      </label>
      <button className={button + " w-fit"} disabled={busy}>Save wallet settings</button>
    </form>}
    {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    {notice && <p role="status" className="mt-3">{notice}</p>}
  </section>;
}
