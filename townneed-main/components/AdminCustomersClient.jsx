"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { apiJson } from "@/lib/api";

function formatDate(value) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function AdminCustomersClient() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      try {
        const result = await apiJson("/api/v1/admin/customers");
        if (active) {
          setCustomers(Array.isArray(result.data) ? result.data : []);
          setError("");
        }
      } catch (loadError) {
        if (active) setError(loadError?.message || "Unable to load customers.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  const filteredCustomers = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return customers;

    return customers.filter((customer) =>
      [customer.fullName, customer.contactNumber, customer.locality, customer.address]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedQuery))
    );
  }, [customers, query]);

  return (
    <AdminShell title="Customers" active="/admin/customers">
      <div className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-3.5">
          <b className="block font-mono text-[22px] text-tn-blue-deep">{customers.length}</b>
          <span className="text-[12px] font-semibold text-tn-muted">Total customers</span>
        </div>
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-3.5">
          <b className="block font-mono text-[22px] text-tn-green-deep">
            {customers.reduce((sum, customer) => sum + (customer.bookingsCount || 0), 0)}
          </b>
          <span className="text-[12px] font-semibold text-tn-muted">Total bookings placed</span>
        </div>
        <div className="rounded-[14px] border border-tn-border bg-tn-surface px-4 py-3.5">
          <b className="block font-mono text-[22px] text-tn-amber">
            {customers.filter((customer) => (customer.bookingsCount || 0) > 1).length}
          </b>
          <span className="text-[12px] font-semibold text-tn-muted">Repeat customers</span>
        </div>
      </div>

      <div className="mb-5">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search customers by name, mobile, or locality..."
          className="w-full max-w-[420px] rounded-[12px] border border-tn-border bg-white px-4 py-3 text-[14px] text-tn-ink outline-none transition-colors focus:border-tn-blue"
        />
      </div>

      {error ? <div className="mb-5 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{error}</div> : null}

      <div className="overflow-hidden rounded-[14px] border border-tn-border bg-tn-surface">
        <div className="border-b border-tn-border bg-[#F8F9F6] px-4 py-3 text-[12px] font-bold uppercase tracking-[0.04em] text-tn-faint">
          {loading ? "Loading customers..." : `${filteredCustomers.length} customers shown`}
        </div>
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-[#F8F9F6] text-left text-[11.5px] font-bold uppercase tracking-[0.04em] text-tn-faint">
              {["Customer", "Mobile", "Location", "Bookings", "Joined", "Actions"].map((heading) => (
                <th key={heading} className="border-b border-tn-border px-4 py-3.5">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-4 py-8 text-[13px] text-tn-muted" colSpan={6}>
                  Loading customer records...
                </td>
              </tr>
            ) : filteredCustomers.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-[13px] text-tn-muted" colSpan={6}>
                  No customers match your search.
                </td>
              </tr>
            ) : (
              filteredCustomers.map((customer) => (
                <tr key={customer.id} className="border-b border-tn-border last:border-b-0">
                  <td className="px-4 py-3.5 text-[13.5px] font-semibold text-tn-ink">
                    <Link href={`/admin/customers/${customer.id}`} className="hover:text-tn-blue-deep">
                      {customer.fullName}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-[13.5px]">{customer.contactNumber}</td>
                  <td className="px-4 py-3.5 text-[13.5px]">
                    <div className="text-tn-ink">{customer.address}</div>
                    <div className="text-[12px] text-tn-muted">{customer.locality}</div>
                  </td>
                  <td className="px-4 py-3.5 text-[13.5px] font-semibold text-tn-blue-deep">{customer.bookingsCount}</td>
                  <td className="px-4 py-3.5 text-[13.5px] text-tn-muted">{formatDate(customer.createdAt)}</td>
                  <td className="px-4 py-3.5">
                    <Link href={`/admin/customers/${customer.id}`} className="tn-btn tn-btn-ghost py-2 text-[13px]">
                      View
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
