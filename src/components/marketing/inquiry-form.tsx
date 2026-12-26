"use client";

import { useEffect, useState } from "react";
import { detectMarket, formatPlanPrice, plans, type Market } from "@/lib/voyndra-site";

type Kind = "trial" | "demo" | "contact";

export function InquiryForm({ kind }: { kind: Kind }) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");
  const [market, setMarket] = useState<Market | null>(null);

  useEffect(() => {
    setMarket(detectMarket());
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    setStatus("sending");
    setMessage("");
    try {
      const res = await fetch("/api/public/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, ...data }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setStatus("error");
        setMessage(payload.error || "The request could not be sent.");
        return;
      }
      setStatus("sent");
      setMessage(
        kind === "trial"
          ? "Trial request received. The first month is free. Voyndra will review it and send the owner the next setup step."
          : "Message received. Voyndra will reply to the work email you entered."
      );
      form.reset();
    } catch {
      setStatus("error");
      setMessage("The request could not be sent. Try again in a moment.");
    }
  }

  if (status === "sent") {
    return <p className="rounded-2xl bg-[#1EC8B8]/15 p-4 text-sm text-[#0E8A80]">{message}</p>;
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Agency name" name="company" required />
        <Field label="Your name" name="name" required />
        <Field label="Work email" name="email" type="email" required />
        <Field label="Phone" name="phone" required={kind !== "contact"} />
        <Field label="Country" name="country" required={kind !== "contact"} />
        {kind === "trial" ? (
          <label className="block text-sm">
            <span className="mb-1 block text-[#0C2230]/70">Plan</span>
            <select name="plan" defaultValue="agency" className="w-full rounded-xl border border-[#0C2230]/15 bg-white px-3 py-2">
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} · {market ? `${formatPlanPrice(plan, market)} / month after the free month` : "checking price"}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <label className="block text-sm">
        <span className="mb-1 block text-[#0C2230]/70">{kind === "demo" ? "What should the demo cover?" : "Message"}</span>
        <textarea
          name="message"
          rows={4}
          required={kind !== "trial"}
          className="w-full rounded-xl border border-[#0C2230]/15 bg-white px-3 py-2"
        />
      </label>
      {status === "error" ? <p className="text-sm text-red-700">{message}</p> : null}
      <button type="submit" disabled={status === "sending"} className="v-btn px-5 py-2.5 text-sm disabled:opacity-60">
        {status === "sending" ? "Sending..." : kind === "trial" ? "Request trial" : kind === "demo" ? "Book a demo" : "Send message"}
      </button>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  required = false,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-[#0C2230]/70">{label}</span>
      <input name={name} type={type} required={required} className="w-full rounded-xl border border-[#0C2230]/15 bg-white px-3 py-2" />
    </label>
  );
}
