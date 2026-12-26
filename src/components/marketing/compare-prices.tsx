"use client";

import { useEffect, useState } from "react";
import { detectMarket, formatPlanPrice, plans, type Market } from "@/lib/voyndra-site";

export function ComparePrices() {
  const [market, setMarket] = useState<Market | null>(null);

  useEffect(() => {
    setMarket(detectMarket());
  }, []);

  return (
    <tr className="border-t border-[#0C2230]/10">
      <td className="px-4 py-3 font-medium">Monthly price after 1 free month</td>
      {plans.map((plan) => (
        <td key={plan.id} className="px-4 py-3">
          {market ? formatPlanPrice(plan, market) : "—"}
        </td>
      ))}
    </tr>
  );
}
