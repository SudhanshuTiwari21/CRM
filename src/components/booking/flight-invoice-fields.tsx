"use client";

import { useEffect, useMemo, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { WizardForm } from "@/components/booking/offline-booking-wizard";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  calculateFlightGst,
  calculateFlightInvoiceTotal,
  formatInr,
  getStateCodeFromGstin,
} from "@/lib/gst-calculator";
import {
  getFarePassengers,
  passengerFareLabel,
  passengerHasPaidMeal,
  passengerHasSeat,
  sumPassengerAncillaryCharges,
  sumPassengerBaseFares,
  sumPassengerMealCharges,
  sumPassengerSeatCharges,
} from "@/lib/flight-fare-breakup";
import { FormSettingToggle } from "@/components/booking/edit-form-section";
import { getReturnLegStartIndex } from "@/lib/flight-layover";
import { shouldSplitRoundTripFareSections } from "@/lib/invoice-round-trip";

interface FlightInvoiceFieldsProps {
  form: UseFormReturn<WizardForm>;
}

export function FlightInvoiceFields({ form }: FlightInvoiceFieldsProps) {
  const [agencyGstin, setAgencyGstin] = useState<string | null>(null);
  const [agencyStateCode, setAgencyStateCode] = useState<string | null>(null);
  const [msmes, setMsmes] = useState<{ label: string; number: string }[]>([]);

  useEffect(() => {
    function loadAgency() {
      fetch("/api/crm/settings", { credentials: "include" })
        .then(async (r) => {
          const type = r.headers.get("content-type") || "";
          if (!r.ok || !type.includes("application/json")) return null;
          return r.json();
        })
        .then((data) => {
          const gstin = data?.agency?.gstin || null;
          setAgencyGstin(gstin);
          setAgencyStateCode(getStateCodeFromGstin(gstin));
        })
        .catch(() => {
          setAgencyGstin(null);
          setAgencyStateCode(null);
        });
    }

    loadAgency();
    fetch("/api/crm/msme", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setMsmes(d.msmes || []))
      .catch(() => setMsmes([]));

    window.addEventListener("focus", loadAgency);
    return () => window.removeEventListener("focus", loadAgency);
  }, []);

  const hasAgencyGst = Boolean(agencyGstin?.trim());
  const invoiceTaxType = form.watch("invoiceTaxType") as "ITC" | "NON_ITC" | undefined;
  const buyerGstin = form.watch("buyerGstin") as string | undefined;
  const customerGstin = form.watch("customer.gstin") as string | undefined;
  const baseFare = Number(form.watch("baseFare") || 0);
  const serviceCharge = Number(form.watch("serviceCharge") || 0);
  const serviceChargeGstMode =
    form.watch("serviceChargeGstMode") === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA";
  const discountAmount = Number(form.watch("discountAmount") || 0);
  const passengers = form.watch("passengers") || [];
  const segments = form.watch("segments") || [];
  const tripType = form.watch("tripType");
  const addonType = form.watch("addonType");
  const isSeatAddon = tripType === "ADDON_SERVICES" && addonType === "seat";
  const isFoodAddon = tripType === "ADDON_SERVICES" && addonType === "food";
  const isAddonFareMode = isSeatAddon || isFoodAddon;
  const returnStart = getReturnLegStartIndex(segments);
  const outboundPnr = (form.watch("pnr") || segments[0]?.pnr || "").trim();
  const returnPnr = (segments[returnStart]?.pnr || form.watch("secondaryPnr") || "").trim();
  const splitRoundTripFares = shouldSplitRoundTripFareSections({
    tripType,
    outboundPnr,
    returnPnr,
  });
  const farePassengers = getFarePassengers(passengers);
  const seatPassengers = passengers.filter(passengerHasSeat);
  const mealPassengers = passengers.filter(passengerHasPaidMeal);
  const seatChargesTotal = sumPassengerSeatCharges(passengers);
  const mealChargesTotal = sumPassengerMealCharges(passengers);
  const ancillaryTotal = sumPassengerAncillaryCharges(passengers);
  // Seat/food add-on amounts live in seatCharge/mealCharge and are synced into baseFare.
  const taxableFareBase = isAddonFareMode ? baseFare : baseFare + ancillaryTotal;

  function syncAddonBaseFare(nextPassengers = form.getValues("passengers") || []) {
    if (isSeatAddon) {
      const total = sumPassengerSeatCharges(nextPassengers);
      form.setValue("baseFare", total, { shouldDirty: true });
      nextPassengers.forEach((p, i) => {
        const amount = passengerHasSeat(p) ? Number(p.seatCharge || 0) : 0;
        form.setValue(`passengers.${i}.baseFare`, amount || undefined, { shouldDirty: true });
      });
      return;
    }
    if (isFoodAddon) {
      const total = sumPassengerMealCharges(nextPassengers);
      form.setValue("baseFare", total, { shouldDirty: true });
      nextPassengers.forEach((p, i) => {
        const amount = passengerHasPaidMeal(p) ? Number(p.mealCharge || 0) : 0;
        form.setValue(`passengers.${i}.baseFare`, amount || undefined, { shouldDirty: true });
      });
    }
  }

  function setPassengerBaseFare(passengerIndex: number, raw: string) {
    const value = raw === "" ? undefined : Number(raw);
    form.setValue(`passengers.${passengerIndex}.baseFare`, value, { shouldDirty: true });
    const updated = form.getValues("passengers") || [];
    form.setValue("baseFare", sumPassengerBaseFares(updated), { shouldDirty: true });
  }

  function setPassengerLegFare(
    passengerIndex: number,
    leg: "outboundBaseFare" | "returnBaseFare",
    raw: string
  ) {
    const value = raw === "" ? undefined : Number(raw);
    form.setValue(`passengers.${passengerIndex}.${leg}`, value, { shouldDirty: true });
    const pax = form.getValues(`passengers.${passengerIndex}`);
    const outbound = Number(pax?.outboundBaseFare || 0);
    const returning = Number(pax?.returnBaseFare || 0);
    const total = Math.round((outbound + returning) * 100) / 100;
    form.setValue(`passengers.${passengerIndex}.baseFare`, total || undefined, { shouldDirty: true });
    const updated = form.getValues("passengers") || [];
    form.setValue("baseFare", sumPassengerBaseFares(updated), { shouldDirty: true });
  }

  function setPassengerSeatCharge(passengerIndex: number, raw: string) {
    const value = raw === "" ? undefined : Number(raw);
    form.setValue(`passengers.${passengerIndex}.seatCharge`, value, { shouldDirty: true });
    if (isSeatAddon) {
      syncAddonBaseFare(form.getValues("passengers") || []);
    }
  }

  function setPassengerMealCharge(passengerIndex: number, raw: string) {
    const value = raw === "" ? undefined : Number(raw);
    form.setValue(`passengers.${passengerIndex}.mealCharge`, value, { shouldDirty: true });
    if (isFoodAddon) {
      syncAddonBaseFare(form.getValues("passengers") || []);
    }
  }

  useEffect(() => {
    if (isAddonFareMode) syncAddonBaseFare();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAddonFareMode, isSeatAddon, isFoodAddon, seatPassengers.length, mealPassengers.length]);

  function distributeBaseFareEvenly() {
    if (farePassengers.length === 0 || baseFare <= 0) return;
    const each = Math.round((baseFare / farePassengers.length) * 100) / 100;
    let fareCount = 0;
    passengers.forEach((p, i) => {
      const type = p.paxType || "adult";
      if (type !== "adult" && type !== "child") return;
      const amount =
        fareCount === farePassengers.length - 1
          ? Math.round((baseFare - each * (farePassengers.length - 1)) * 100) / 100
          : each;
      form.setValue(`passengers.${i}.baseFare`, amount, { shouldDirty: true });
      fareCount++;
    });
  }

  useEffect(() => {
    if (customerGstin && !buyerGstin) {
      form.setValue("buyerGstin", customerGstin.toUpperCase());
    }
  }, [customerGstin, buyerGstin, form]);

  const tax = useMemo(
    () =>
      calculateFlightGst({
        serviceCharge,
        serviceChargeGstMode,
        agencyStateCode,
        buyerGstin: buyerGstin || customerGstin,
        buyerState: form.watch("customer.state") as string | undefined,
        invoiceTaxType: invoiceTaxType || "NON_ITC",
      }),
    [
      serviceCharge,
      serviceChargeGstMode,
      agencyStateCode,
      buyerGstin,
      customerGstin,
      invoiceTaxType,
      form,
    ]
  );

  const invoiceSubtotal = useMemo(
    () => calculateFlightInvoiceTotal(taxableFareBase, serviceCharge, tax, discountAmount),
    [taxableFareBase, serviceCharge, tax, discountAmount]
  );

  useEffect(() => {
    form.setValue("totalAmount", invoiceSubtotal);
    form.setValue("paymentGatewayCharge", 0);
    if (hasAgencyGst) {
      form.setValue("flightInvoiceSubtotal", invoiceSubtotal);
    }
  }, [invoiceSubtotal, hasAgencyGst, form]);

  const typeCounters = { adult: 0, child: 0, infant: 0 };

  return (
    <div className="space-y-4 sm:col-span-2">
      <div className="space-y-2">
        <Label>Buyer GSTIN</Label>
        <Input
          {...form.register("buyerGstin")}
          placeholder="Optional"
          onChange={(e) => form.setValue("buyerGstin", e.target.value.toUpperCase())}
        />
        <p className="text-xs text-muted-foreground">
          Optional for both B2B and B2C. Used on the tax invoice when available.
        </p>
      </div>

      {hasAgencyGst ? (
        <div className="space-y-4">
          {!isAddonFareMode && (
          <div className="space-y-3 rounded-lg border p-4">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-base">Base Fare - Passenger wise (INR)</Label>
              {farePassengers.length > 1 && baseFare > 0 && (
                <Button type="button" variant="outline" size="sm" onClick={distributeBaseFareEvenly}>
                  Split total evenly
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {splitRoundTripFares
                ? `Different PNRs detected (${outboundPnr} / ${returnPnr}) — invoice will show separate Outbound and Return fare reimbursement sections.`
                : "Fare reimbursement per adult/child/infant — shown as separate lines on the tax invoice."}
            </p>
            {farePassengers.map((p) => {
              const passengerIndex = passengers.indexOf(p);
              const type = (p.paxType || "adult") as "adult" | "child" | "infant";
              typeCounters[type] += 1;
              const label = passengerFareLabel(p, typeCounters[type]);
              if (splitRoundTripFares) {
                return (
                  <div key={`fare-${passengerIndex}`} className="space-y-2 rounded-md border p-3">
                    <Label>{label}</Label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Outbound fare (PNR {outboundPnr})</Label>
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          placeholder="0.00"
                          value={p.outboundBaseFare ?? ""}
                          onChange={(e) =>
                            setPassengerLegFare(passengerIndex, "outboundBaseFare", e.target.value)
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Return fare (PNR {returnPnr})</Label>
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          placeholder="0.00"
                          value={p.returnBaseFare ?? ""}
                          onChange={(e) =>
                            setPassengerLegFare(passengerIndex, "returnBaseFare", e.target.value)
                          }
                        />
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Passenger total: {formatInr(Number(p.baseFare || 0))}
                    </p>
                  </div>
                );
              }
              return (
                <div key={`fare-${passengerIndex}`} className="space-y-2">
                  <Label>{label}</Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="0.00"
                    value={p.baseFare ?? ""}
                    onChange={(e) => setPassengerBaseFare(passengerIndex, e.target.value)}
                  />
                </div>
              );
            })}
            <div className="flex items-center justify-between border-t pt-3 text-sm font-medium">
              <span>Total Base Fare</span>
              <span>{formatInr(sumPassengerBaseFares(passengers) || baseFare)}</span>
            </div>
            <input type="hidden" {...form.register("baseFare")} />
          </div>
          )}

          {(isSeatAddon || seatPassengers.length > 0) && (
            <div className="space-y-3 rounded-lg border border-violet-200 bg-violet-50/40 p-4 dark:border-violet-900 dark:bg-violet-950/20">
              <Label className="text-base">
                {isSeatAddon ? "Seat Add-on Charges (INR)" : "Seat Charges (INR)"}
              </Label>
              <p className="text-xs text-muted-foreground">
                {isSeatAddon
                  ? "Enter the airline seat fee per passenger. This becomes the invoice fare for this add-on booking."
                  : "Shown because seat selection was entered for one or more passengers."}
              </p>
              {(isSeatAddon ? farePassengers : seatPassengers).map((p) => {
                const passengerIndex = passengers.indexOf(p);
                const label = passengerFareLabel(p, 1);
                return (
                  <div key={`seat-charge-${passengerIndex}`} className="space-y-2">
                    <Label>
                      {label}
                      {p.seat?.trim() ? ` · ${p.seat.trim()}` : ""}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="0.00"
                      value={p.seatCharge ?? ""}
                      onChange={(e) => setPassengerSeatCharge(passengerIndex, e.target.value)}
                    />
                  </div>
                );
              })}
              <div className="flex items-center justify-between border-t pt-3 text-sm font-medium">
                <span>Total Seat Charges</span>
                <span>{formatInr(seatChargesTotal)}</span>
              </div>
            </div>
          )}

          {isAddonFareMode && <input type="hidden" {...form.register("baseFare")} />}

          {(isFoodAddon || mealPassengers.length > 0) && (
            <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/40 p-4 dark:border-amber-900 dark:bg-amber-950/20">
              <Label className="text-base">
                {isFoodAddon ? "Meal Add-on Charges (INR)" : "Meal Charges (INR)"}
              </Label>
              <p className="text-xs text-muted-foreground">
                {isFoodAddon
                  ? "Enter the meal fee per passenger. This becomes the invoice fare for this add-on booking."
                  : "Shown because a meal preference (Veg / Non-Veg) was selected."}
              </p>
              {(isFoodAddon ? farePassengers : mealPassengers).map((p) => {
                const passengerIndex = passengers.indexOf(p);
                const label = passengerFareLabel(p, 1);
                const mealLabel =
                  p.meal === "veg" ? "Veg" : p.meal === "nonveg" ? "Non-Veg" : "Meal";
                return (
                  <div key={`meal-charge-${passengerIndex}`} className="space-y-2">
                    <Label>
                      {label} · {mealLabel}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="0.00"
                      value={p.mealCharge ?? ""}
                      onChange={(e) => setPassengerMealCharge(passengerIndex, e.target.value)}
                    />
                  </div>
                );
              })}
              <div className="flex items-center justify-between border-t pt-3 text-sm font-medium">
                <span>Total Meal Charges</span>
                <span>{formatInr(mealChargesTotal)}</span>
              </div>
            </div>
          )}

          <div className="space-y-3 rounded-lg border p-4">
            <div className="space-y-2">
              <Label>Service Charge / Other Charges (INR) *</Label>
              <Input
                {...form.register("serviceCharge")}
                type="number"
                min={0}
                step="0.01"
                placeholder="438.98"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">GST on service charge</Label>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                    serviceChargeGstMode === "EXTRA"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background text-muted-foreground"
                  }`}
                  onClick={() =>
                    form.setValue("serviceChargeGstMode", "EXTRA", { shouldDirty: true })
                  }
                >
                  GST Extra
                </button>
                <button
                  type="button"
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                    serviceChargeGstMode === "INCLUSIVE"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background text-muted-foreground"
                  }`}
                  onClick={() =>
                    form.setValue("serviceChargeGstMode", "INCLUSIVE", { shouldDirty: true })
                  }
                >
                  GST Inclusive
                </button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {serviceChargeGstMode === "INCLUSIVE"
                ? `Inclusive of GST @ 18% (HSN 998551) · Taxable value ${formatInr(tax.taxableValue)}`
                : "Taxable @ 18% (HSN 998551) — GST Extra"}
            </p>
          </div>
        </div>
      ) : (
        <NonGstFlightTotalFields form={form} />
      )}

      {hasAgencyGst && (
        <>
          <div className="space-y-2">
            <Label>Discount (INR)</Label>
            <Input {...form.register("discountAmount")} type="number" min={0} step="0.01" placeholder="0.00" />
          </div>

          {msmes.length > 0 && (
            <div className="space-y-2">
              <Label>MSME / Udyam (optional)</Label>
              <Select
                value={form.watch("msmeNumber") || "__none__"}
                onValueChange={(v) => form.setValue("msmeNumber", v === "__none__" ? "" : v)}
              >
                <SelectTrigger><SelectValue placeholder="Select MSME" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {msmes.map((m) => (
                    <SelectItem key={m.number} value={m.number}>
                      {m.label} - {m.number}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="rounded-lg border bg-muted/40 p-4 text-sm space-y-2">
            <p className="font-medium">Tax Breakdown (on service charge)</p>
            <div className="grid gap-1 sm:grid-cols-2">
              <p>Taxable Value: {formatInr(tax.taxableValue)}</p>
              <p>Place of Supply: {tax.placeOfSupply || "Same state (CGST + SGST)"}</p>
              {tax.isInterState ? (
                <p>IGST @ {tax.igstRate}%: {formatInr(tax.igstAmount)}</p>
              ) : (
                <>
                  <p>CGST @ {tax.cgstRate}%: {formatInr(tax.cgstAmount)}</p>
                  <p>SGST @ {tax.sgstRate}%: {formatInr(tax.sgstAmount)}</p>
                </>
              )}
            </div>
            {discountAmount > 0 && (
              <p className="text-amber-700">Discount: −{formatInr(discountAmount)}</p>
            )}
            <p className="pt-2 border-t font-semibold">Invoice Total: {formatInr(invoiceSubtotal)}</p>
          </div>
        </>
      )}

      <div className="space-y-2 rounded-lg border-2 border-amber-300 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/30">
        <Label className="text-amber-900 dark:text-amber-100">Remarks / Narration (shown on invoice)</Label>
        <Textarea
          {...form.register("invoiceNarration")}
          rows={3}
          placeholder="e.g. Sector - MAA-CCU 11100/-"
          className="border-amber-200 bg-white dark:bg-background"
        />
        <p className="text-xs text-amber-800 dark:text-amber-200">
          Charge breakup or notes - highlighted on the printed invoice.
        </p>
      </div>

      <div className="space-y-3 rounded-lg border p-4">
        <div>
          <p className="text-sm font-medium">Invoice display options</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Tick only what should appear on the tax invoice.
          </p>
        </div>
        <FormSettingToggle
          label="Combine passengers on invoice"
          description="One fare line for the booking instead of separate lines per passenger"
          checked={Boolean(form.watch("combineInvoicePassengers"))}
          onCheckedChange={(v) => form.setValue("combineInvoicePassengers", v)}
        />
        <FormSettingToggle
          label="Show passenger name"
          description="Show passenger name(s) in the fare description"
          checked={Boolean(form.watch("showPassengerName"))}
          onCheckedChange={(v) => form.setValue("showPassengerName", v)}
        />
        <FormSettingToggle
          label="Show travel date"
          description="Show departure date on journey details"
          checked={Boolean(form.watch("showTravelDate"))}
          onCheckedChange={(v) => form.setValue("showTravelDate", v)}
        />
        <FormSettingToggle
          label="Show journey timing"
          description="Show departure time on journey details"
          checked={Boolean(form.watch("showJourneyTiming"))}
          onCheckedChange={(v) => form.setValue("showJourneyTiming", v)}
        />
      </div>

      <input type="hidden" {...form.register("totalAmount")} />
      <input type="hidden" {...form.register("paymentGatewayCharge")} />
      <input type="hidden" {...form.register("flightInvoiceSubtotal")} />
    </div>
  );
}

function NonGstFlightTotalFields({ form }: { form: UseFormReturn<WizardForm> }) {
  const subtotal = Number(form.watch("flightInvoiceSubtotal") || form.watch("totalAmount") || 0);

  useEffect(() => {
    form.setValue("paymentGatewayCharge", 0);
    form.setValue("totalAmount", subtotal);
  }, [subtotal, form]);

  function handleSubtotalChange(raw: string) {
    const value = raw === "" ? 0 : Number(raw);
    form.setValue("flightInvoiceSubtotal", value, { shouldDirty: true });
    form.setValue("paymentGatewayCharge", 0);
    form.setValue("totalAmount", value);
  }

  return (
    <div className="space-y-2">
      <Label>Total Amount (INR) *</Label>
      <Input
        type="number"
        min={0}
        step="0.01"
        value={subtotal || ""}
        onChange={(e) => handleSubtotalChange(e.target.value)}
      />
      <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        <p className="font-medium">Price breakup is hidden</p>
        <p className="mt-1 text-amber-800/90">
          Add your agency GSTIN in{" "}
          <a href="/settings" className="font-semibold underline underline-offset-2">
            Settings
          </a>{" "}
          for this brand (BTR / TR). After saving, refresh this page — base fare, tax, and breakup fields will come back.
        </p>
      </div>
    </div>
  );
}
