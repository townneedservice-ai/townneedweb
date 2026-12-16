"use client";

import { useEffect, useState } from "react";
import { CustomerChrome } from "@/components/CustomerChrome";
import { apiJson } from "@/lib/api";

export function PublicPolicyPage({ slug }) {
  const [policy, setPolicy] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiJson(`/api/v1/policies/${encodeURIComponent(slug)}`)
      .then((result) => setPolicy(result.data))
      .catch((failure) => setError(failure.message || "This policy is not available."));
  }, [slug]);

  return <CustomerChrome active="policy"><main className="py-12 md:py-16"><div className="tn-container max-w-[820px]">{error ? <section className="rounded-2xl border border-tn-border bg-white p-8 text-center"><h1 className="text-2xl font-bold text-tn-blue-deep">Policy unavailable</h1><p className="mt-2 text-sm text-tn-muted">{error}</p></section> : !policy ? <section className="rounded-2xl border border-tn-border bg-white p-8 text-center text-sm text-tn-muted">Loading policy…</section> : <article className="rounded-[24px] border border-tn-border bg-white p-7 shadow-soft md:p-10"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-tn-green-deep">TownNeed policy</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-tn-blue-deep md:text-4xl">{policy.title}</h1><p className="mt-2 text-xs text-tn-muted">Last updated: {new Date(policy.updatedAt).toLocaleDateString("en-IN")}</p><div className="mt-8 whitespace-pre-wrap text-[15px] leading-7 text-tn-ink">{policy.content}</div></article>}</div></main></CustomerChrome>;
}
