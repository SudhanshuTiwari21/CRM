import type { FlightPassenger } from "@/types/booking";
import { paxTypeLabel } from "@/lib/voucher-format";

/** All pax types (adult, child, infant) get base-fare reimbursement lines when present. */
export function isFarePassenger(p: FlightPassenger): boolean {
  const type = p.paxType || "adult";
  return type === "adult" || type === "child" || type === "infant";
}

export function isAdultPassenger(p: FlightPassenger): boolean {
  return (p.paxType || "adult") === "adult";
}

export function getFarePassengers(passengers: FlightPassenger[]): FlightPassenger[] {
  const farePax = passengers.filter(isFarePassenger);
  return farePax.length > 0 ? farePax : passengers.slice(0, 1);
}

/** @deprecated Use getFarePassengers — kept for call-site compatibility. */
export function getAdultPassengers(passengers: FlightPassenger[]): FlightPassenger[] {
  return getFarePassengers(passengers);
}

export function sumPassengerBaseFares(passengers: FlightPassenger[]): number {
  return getFarePassengers(passengers).reduce((sum, p) => sum + Number(p.baseFare || 0), 0);
}

export function passengerHasSeat(p: FlightPassenger): boolean {
  // Includes synced multi-leg summaries like "CCU-DEL 12A / DEL-BOM 14C"
  return Boolean(p.seat?.trim());
}

export function passengerHasPaidMeal(p: FlightPassenger): boolean {
  return Boolean(p.meal && p.meal !== "none");
}

export function sumPassengerSeatCharges(passengers: FlightPassenger[]): number {
  return passengers.reduce(
    (sum, p) => sum + (passengerHasSeat(p) ? Number(p.seatCharge || 0) : 0),
    0
  );
}

export function sumPassengerMealCharges(passengers: FlightPassenger[]): number {
  return passengers.reduce(
    (sum, p) => sum + (passengerHasPaidMeal(p) ? Number(p.mealCharge || 0) : 0),
    0
  );
}

export function sumPassengerAncillaryCharges(passengers: FlightPassenger[]): number {
  return sumPassengerSeatCharges(passengers) + sumPassengerMealCharges(passengers);
}

/** @deprecated Use sumPassengerBaseFares */
export function sumAdultBaseFares(passengers: FlightPassenger[]): number {
  return sumPassengerBaseFares(passengers);
}

export interface FareLine {
  passenger: FlightPassenger;
  amount: number;
}

/** @deprecated Use FareLine */
export type AdultFareLine = FareLine;

/** Per-passenger fare lines for invoice; splits total evenly when per-pax fares are not stored. */
export function buildBaseFareLines(
  passengers: FlightPassenger[],
  totalBaseFare: number
): FareLine[] {
  const farePax = getFarePassengers(passengers);
  if (farePax.length === 0) return [];

  const hasPerPax = farePax.some((p) => p.baseFare != null && Number(p.baseFare) > 0);
  if (hasPerPax) {
    return farePax.map((p) => ({ passenger: p, amount: Number(p.baseFare || 0) }));
  }

  if (totalBaseFare <= 0) return farePax.map((p) => ({ passenger: p, amount: 0 }));

  const each = Math.round((totalBaseFare / farePax.length) * 100) / 100;
  return farePax.map((p, i) => ({
    passenger: p,
    amount: i === farePax.length - 1 ? round2(totalBaseFare - each * (farePax.length - 1)) : each,
  }));
}

/** Single combined fare line for invoice when "combine passengers" is enabled. */
export function buildCombinedBaseFareLine(
  passengers: FlightPassenger[],
  totalBaseFare: number
): FareLine | null {
  const lines = buildBaseFareLines(passengers, totalBaseFare);
  if (lines.length === 0) return null;
  return {
    passenger: lines[0].passenger,
    amount: round2(lines.reduce((sum, line) => sum + line.amount, 0)),
  };
}

export function combinedPassengerNames(passengers: FlightPassenger[]): string {
  return getFarePassengers(passengers)
    .map((p) => passengerDisplayName(p))
    .filter(Boolean)
    .join(", ");
}

/** @deprecated Use buildBaseFareLines */
export function buildAdultBaseFareLines(
  passengers: FlightPassenger[],
  totalBaseFare: number
): FareLine[] {
  return buildBaseFareLines(passengers, totalBaseFare);
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function passengerDisplayName(p: FlightPassenger): string {
  return [p.firstName, p.lastName].filter(Boolean).join(" ").trim();
}

export function passengerFareLabel(p: FlightPassenger, indexAmongType: number): string {
  const name = passengerDisplayName(p);
  const type = paxTypeLabel(p.paxType);
  if (name) return `${name} (${type})`;
  return `${type} ${indexAmongType}`;
}

/** e.g. "1 Adult + 1 Child + 1 Infant" or "2 Adults" */
export function farePassengerQtyLabel(lines: FareLine[]): string {
  let adults = 0;
  let children = 0;
  let infants = 0;
  for (const line of lines) {
    const type = line.passenger.paxType || "adult";
    if (type === "child") children += 1;
    else if (type === "infant") infants += 1;
    else adults += 1;
  }
  const parts: string[] = [];
  if (adults > 0) parts.push(`${adults} Adult${adults === 1 ? "" : "s"}`);
  if (children > 0) parts.push(`${children} Child${children === 1 ? "" : "ren"}`);
  if (infants > 0) parts.push(`${infants} Infant${infants === 1 ? "" : "s"}`);
  return parts.join(" + ") || "1 Adult";
}

export function paxTypeUnitLabel(p: FlightPassenger): string {
  return paxTypeLabel(p.paxType);
}
