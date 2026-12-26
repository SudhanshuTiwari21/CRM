"use client";

import { useState } from "react";

const tabs = [
  { id: "bookings", label: "Bookings" },
  { id: "packages", label: "Packages" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "support", label: "Support" },
] as const;

type TabId = (typeof tabs)[number]["id"];

const panels: Record<TabId, { kicker: string; title: string; metric: string; rows: string[][] }> = {
  bookings: {
    kicker: "Operations",
    title: "Today’s booking desk",
    metric: "18 open files",
    rows: [
      ["NL-1042", "DEL → DXB", "Ticket sent"],
      ["NL-1041", "BOM → SIN", "Awaiting PNR"],
      ["NL-1038", "Schengen visa", "In review"],
    ],
  },
  packages: {
    kicker: "Sales",
    title: "Package studio",
    metric: "6 quotes live",
    rows: [
      ["Bali 6N", "4 activities", "Quote ready"],
      ["Dubai family", "Hotel held", "Waiting client"],
      ["Europe rail", "Day plan", "Draft"],
    ],
  },
  whatsapp: {
    kicker: "Messages",
    title: "Agency WhatsApp",
    metric: "3 templates today",
    rows: [
      ["booking_confirmation", "Sent", "09:14"],
      ["visa_case_update", "Queued", "09:21"],
      ["support_ticket_reply", "Delivered", "09:28"],
    ],
  },
  support: {
    kicker: "Care",
    title: "Support inbox",
    metric: "4 tickets open",
    rows: [
      ["VT-2201", "Baggage query", "Open"],
      ["VT-2198", "Date change", "Waiting"],
      ["VT-2194", "Refund status", "Closed"],
    ],
  },
};

export function ProductStage() {
  const [tab, setTab] = useState<TabId>("bookings");
  const panel = panels[tab];

  return (
    <div className="relative">
      <div className="v-float absolute -left-8 -top-12 hidden rounded-2xl border border-white/10 bg-[#102c3c] px-4 py-3 text-sm text-white shadow-2xl lg:block">
        <p className="text-[#E0B15A]">PNR confirmed</p>
        <p className="text-white/70">NL-1042 · DXB</p>
      </div>
      <div className="v-float absolute -bottom-12 -right-4 hidden rounded-2xl border border-white/10 bg-[#102c3c] px-4 py-3 text-sm text-white shadow-2xl lg:block" style={{ animationDelay: "1.2s" }}>
        <p className="text-[#1EC8B8]">WhatsApp sent</p>
        <p className="text-white/70">booking_confirmation</p>
      </div>
      <div className="overflow-hidden rounded-[28px] border border-white/10 bg-[#0C2230] shadow-[0_30px_80px_rgba(0,0,0,0.35)]">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E0B15A]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#1EC8B8]" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
            </div>
            <span className="hidden h-6 w-6 rounded-lg bg-[#E0B15A]/20 sm:inline-flex sm:items-center sm:justify-center sm:text-[10px] sm:font-semibold sm:text-[#E0B15A]">
              N
            </span>
            <p className="text-xs text-white/45">Northline Travel</p>
          </div>
          <p className="text-xs text-[#1EC8B8]">Live desk</p>
        </div>
        <div className="grid md:grid-cols-[132px_1fr]">
          <aside className="hidden border-r border-white/10 p-3 text-xs text-white/50 md:block">
            {["Dashboard", "Bookings", "Packages", "Invoices", "Support", "Settings"].map((item) => (
              <p key={item} className={`rounded-xl px-2 py-2 ${item === tabs.find((entry) => entry.id === tab)?.label ? "bg-white/10 text-white" : ""}`}>
                {item}
              </p>
            ))}
          </aside>
          <div>
            <div className="flex gap-2 overflow-x-auto border-b border-white/10 px-4 py-3">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`rounded-full px-3 py-1.5 text-sm transition ${
                    tab === item.id ? "bg-[#1EC8B8] text-[#042028]" : "bg-white/5 text-white/70 hover:bg-white/10"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="p-5">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-sm text-white/45">{panel.kicker}</p>
                  <h3 className="mt-1 text-2xl font-semibold text-white">{panel.title}</h3>
                </div>
                <p className="text-sm text-[#E0B15A]">{panel.metric}</p>
              </div>
              <div className="mt-4 space-y-3">
                {panel.rows.map((row) => (
                  <div key={row[0]} className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/80">
                    <span className="font-medium text-white">{row[0]}</span>
                    <span>{row[1]}</span>
                    <span className="text-right text-[#1EC8B8]">{row[2]}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
