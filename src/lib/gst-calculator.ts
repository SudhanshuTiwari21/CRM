import { getStateFromGstin } from "@/lib/gstin-lookup";

export const FLIGHT_SERVICE_HSN = "998551";
/** Tour operator / hotel booking agency service (SAC) */
export const HOTEL_SERVICE_HSN = "998552";
/** Visa processing / travel arrangement services */
export const VISA_SERVICE_HSN = "998559";
/** Tour operator / attraction and activity booking services */
export const ACTIVITY_SERVICE_HSN = "998554";
export const FLIGHT_GST_RATE = 18;
export const INTRA_STATE_SPLIT_RATE = 9;

export type ServiceChargeGstMode = "EXTRA" | "INCLUSIVE";

export interface FlightGstBreakdown {
  /** Taxable service value (exclusive of GST). */
  taxableValue: number;
  /** Amount entered by the agent (may be inclusive or exclusive). */
  enteredServiceCharge: number;
  /** True when entered amount already includes GST. */
  gstInclusive: boolean;
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
  isInterState: boolean;
  buyerStateCode: string | null;
  buyerState: string | null;
  placeOfSupply: string | null;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

export function getStateCodeFromGstin(gstin?: string | null) {
  if (!gstin || gstin.length < 2) return null;
  return gstin.slice(0, 2).toUpperCase();
}

export function isServiceChargeGstInclusive(mode?: ServiceChargeGstMode | string | null) {
  return mode === "INCLUSIVE";
}

/** Convert entered service charge into taxable (ex-GST) value. */
export function serviceChargeTaxableValue(
  serviceCharge: number,
  mode?: ServiceChargeGstMode | string | null
) {
  const entered = round2(Math.max(serviceCharge, 0));
  if (!isServiceChargeGstInclusive(mode) || entered <= 0) return entered;
  return round2(entered / (1 + FLIGHT_GST_RATE / 100));
}

export function calculateFlightGst(params: {
  serviceCharge: number;
  serviceChargeGstMode?: ServiceChargeGstMode | string | null;
  agencyStateCode?: string | null;
  buyerGstin?: string | null;
  buyerState?: string | null;
  invoiceTaxType?: "ITC" | "NON_ITC";
}): FlightGstBreakdown {
  const enteredServiceCharge = round2(Math.max(params.serviceCharge, 0));
  const gstInclusive = isServiceChargeGstInclusive(params.serviceChargeGstMode);
  const taxableValue = serviceChargeTaxableValue(enteredServiceCharge, params.serviceChargeGstMode);
  const buyerStateCode = getStateCodeFromGstin(params.buyerGstin);
  const buyerState =
    params.buyerState ||
    (params.buyerGstin ? getStateFromGstin(params.buyerGstin) : null) ||
    null;

  const agencyStateCode = params.agencyStateCode || null;
  const placeOfSupply = buyerState || null;

  const isInterState =
    params.invoiceTaxType === "ITC" &&
    !!agencyStateCode &&
    !!buyerStateCode &&
    agencyStateCode !== buyerStateCode;

  if (isInterState) {
    const igstAmount = gstInclusive
      ? round2(enteredServiceCharge - taxableValue)
      : round2(taxableValue * (FLIGHT_GST_RATE / 100));
    return {
      taxableValue,
      enteredServiceCharge,
      gstInclusive,
      cgstRate: 0,
      sgstRate: 0,
      igstRate: FLIGHT_GST_RATE,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount,
      totalTax: igstAmount,
      isInterState: true,
      buyerStateCode,
      buyerState,
      placeOfSupply,
    };
  }

  if (gstInclusive) {
    const totalTax = round2(enteredServiceCharge - taxableValue);
    const cgstAmount = round2(totalTax / 2);
    const sgstAmount = round2(totalTax - cgstAmount);
    return {
      taxableValue,
      enteredServiceCharge,
      gstInclusive,
      cgstRate: INTRA_STATE_SPLIT_RATE,
      sgstRate: INTRA_STATE_SPLIT_RATE,
      igstRate: 0,
      cgstAmount,
      sgstAmount,
      igstAmount: 0,
      totalTax,
      isInterState: false,
      buyerStateCode,
      buyerState,
      placeOfSupply,
    };
  }

  const cgstAmount = round2(taxableValue * (INTRA_STATE_SPLIT_RATE / 100));
  const sgstAmount = round2(taxableValue * (INTRA_STATE_SPLIT_RATE / 100));

  return {
    taxableValue,
    enteredServiceCharge,
    gstInclusive,
    cgstRate: INTRA_STATE_SPLIT_RATE,
    sgstRate: INTRA_STATE_SPLIT_RATE,
    igstRate: 0,
    cgstAmount,
    sgstAmount,
    igstAmount: 0,
    totalTax: round2(cgstAmount + sgstAmount),
    isInterState: false,
    buyerStateCode,
    buyerState,
    placeOfSupply,
  };
}

/**
 * Invoice total = base fare + taxable service + GST − discount.
 * For GST-inclusive service charge, taxable + GST equals the entered amount.
 */
export function calculateFlightInvoiceTotal(
  baseFare: number,
  serviceCharge: number,
  tax: FlightGstBreakdown,
  discountAmount = 0
) {
  const discount = round2(Math.max(discountAmount, 0));
  const servicePortion = tax.gstInclusive
    ? tax.enteredServiceCharge
    : round2(tax.taxableValue + tax.totalTax);
  // Prefer tax breakdown when available; fall back to raw serviceCharge for safety.
  const serviceTotal =
    tax.taxableValue > 0 || tax.totalTax > 0 || tax.enteredServiceCharge > 0
      ? servicePortion
      : round2(Math.max(serviceCharge, 0));
  return round2(baseFare + serviceTotal - discount);
}

export function formatInr(amount: number) {
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
