"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { detectMarket, formatPlanPrice, plans, type Market } from "@/lib/voyndra-site";

export function PricingCards({ showActions = true }: { showActions?: boolean }) {
  const [market, setMarket] = useState<Market | null>(null);

  useEffect(() => {
    setMarket(detectMarket());
  }, []);

  function choose(next: Market) {
    window.localStorage.setItem("voyndra-market", next);
    setMarket(next);
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-[#0C2230]/70">
          {market === "in"
            ? "India prices, in rupees per month, after the free month."
            : market === "intl"
              ? "Prices outside India, in USD per month, after the free month."
              : "Checking which price list to show."}{" "}
          Every plan starts with 1 month free.
        </p>
        <div className="flex rounded-full border border-[#0C2230]/10 bg-white p-1 text-sm">
          <button
            type="button"
            onClick={() => choose("in")}
            className={`rounded-full px-3 py-1.5 ${market === "in" ? "bg-[#0C2230] text-white" : "text-[#0C2230]/70"}`}
          >
            India
          </button>
          <button
            type="button"
            onClick={() => choose("intl")}
            className={`rounded-full px-3 py-1.5 ${market === "intl" ? "bg-[#0C2230] text-white" : "text-[#0C2230]/70"}`}
          >
            International
          </button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((plan) => (
          <article key={plan.id} className={`flex flex-col rounded-2xl border bg-white p-6 ${"featured" in plan && plan.featured ? "border-[#1EC8B8] shadow-[0_18px_40px_rgba(7,20,29,0.08)]" : "border-[#0C2230]/10"}`}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">{plan.name}</p>
              <span className="rounded-full bg-[#1EC8B8]/15 px-2.5 py-1 text-xs font-semibold text-[#0E8A80]">1 month free</span>
            </div>
            <p className="mt-4 text-sm leading-6 text-[#0C2230]/75">{plan.pain}</p>
            <p className="mt-5 text-4xl font-semibold tracking-tight">
              {market ? formatPlanPrice(plan, market) : "—"}
              <span className="text-base font-normal text-[#0C2230]/45"> / month</span>
            </p>
            <p className="mt-3 text-sm text-[#0C2230]/62">{plan.summary}</p>
            <ul className="mt-5 space-y-2 text-sm text-[#0C2230]/80">
              {plan.limits.map((limit) => (
                <li key={limit}>{limit}</li>
              ))}
            </ul>
            {showActions ? (
              <Link href={`/signup?plan=${plan.id}`} className="v-btn mt-6 px-4 py-2.5 text-sm">
                Start free trial
              </Link>
            ) : null}
          </article>
        ))}
      </div>
    </div>
  );
}
