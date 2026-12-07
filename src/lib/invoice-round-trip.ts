import type { FlightPassenger, FlightSegment } from "@/types/booking";
import { getReturnLegStartIndex } from "@/lib/flight-layover";

export function normalizePnr(value?: string | null) {
  return value?.trim().toUpperCase() || "";
}

/** Dual-PNR round trip → two fare reimbursement sections on the invoice. */
export function shouldSplitRoundTripFareSections(params: {
  tripType?: string | null;
  outboundPnr?: string | null;
  returnPnr?: string | null;
}) {
  if (params.tripType !== "ROUND_TRIP") return false;
  const outbound = normalizePnr(params.outboundPnr);
  const ret = normalizePnr(params.returnPnr);
  return Boolean(outbound && ret && outbound !== ret);
}

export function splitRoundTripSegments(segments: FlightSegment[]) {
  const splitAt = getReturnLegStartIndex(segments);
  return {
    outbound: segments.slice(0, splitAt),
    returning: segments.slice(splitAt),
  };
}

export function resolveRoundTripPnrs(params: {
  bookingPnr?: string | null;
  secondaryPnr?: string | null;
  segments?: FlightSegment[];
}) {
  const segments = params.segments || [];
  const splitAt = getReturnLegStartIndex(segments);
  const outboundFromSeg = segments[0]?.pnr;
  const returnFromSeg = segments[splitAt]?.pnr;
  return {
    outboundPnr: normalizePnr(params.bookingPnr) || normalizePnr(outboundFromSeg),
    returnPnr: normalizePnr(params.secondaryPnr) || normalizePnr(returnFromSeg),
  };
}

export function splitFareAmount(
  total: number,
  outboundOverride?: number | null,
  returnOverride?: number | null
) {
  const outbound =
    outboundOverride != null && Number.isFinite(Number(outboundOverride))
      ? Math.round(Number(outboundOverride) * 100) / 100
      : null;
  const returning =
    returnOverride != null && Number.isFinite(Number(returnOverride))
      ? Math.round(Number(returnOverride) * 100) / 100
      : null;

  if (outbound != null && returning != null) {
    return { outbound, returning };
  }
  if (outbound != null) {
    return {
      outbound,
      returning: Math.round((total - outbound) * 100) / 100,
    };
  }
  if (returning != null) {
    return {
      outbound: Math.round((total - returning) * 100) / 100,
      returning,
    };
  }

  const half = Math.round((total / 2) * 100) / 100;
  return {
    outbound: half,
    returning: Math.round((total - half) * 100) / 100,
  };
}

export function passengerLegFareAmounts(passenger: FlightPassenger, totalAmount: number) {
  return splitFareAmount(
    totalAmount,
    passenger.outboundBaseFare,
    passenger.returnBaseFare
  );
}
