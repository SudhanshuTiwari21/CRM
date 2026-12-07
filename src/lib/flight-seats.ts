import type { FlightPassenger, FlightSegment } from "@/types/booking";
import { passengerDisplayName } from "@/lib/flight-fare-breakup";

export type SegmentSeatAssignment = {
  passengerIndex: number;
  seat: string;
};

export function getSegmentSeat(
  segment: FlightSegment | null | undefined,
  passengerIndex: number
): string {
  const match = segment?.seats?.find((s) => s.passengerIndex === passengerIndex);
  return match?.seat?.trim() || "";
}

export function setSegmentSeatAssignments(
  segment: FlightSegment,
  passengerIndex: number,
  seat: string
): FlightSegment {
  const trimmed = seat.trim();
  const existing = (segment.seats || []).filter((s) => s.passengerIndex !== passengerIndex);
  if (!trimmed) {
    return { ...segment, seats: existing.length ? existing : undefined };
  }
  return {
    ...segment,
    seats: [...existing, { passengerIndex, seat: trimmed }].sort(
      (a, b) => a.passengerIndex - b.passengerIndex
    ),
  };
}

export function passengerSeatSummary(
  segments: FlightSegment[],
  passengerIndex: number
): string {
  return segments
    .map((seg) => {
      const seat = getSegmentSeat(seg, passengerIndex);
      if (!seat) return null;
      const sector =
        seg.fromAirport && seg.toAirport ? `${seg.fromAirport}-${seg.toAirport}` : null;
      return sector ? `${sector} ${seat}` : seat;
    })
    .filter(Boolean)
    .join(" / ");
}

export function passengerHasAssignedSeat(
  passenger: FlightPassenger,
  segments: FlightSegment[] = [],
  passengerIndex = -1
): boolean {
  if (passengerIndex >= 0 && segments.some((seg) => Boolean(getSegmentSeat(seg, passengerIndex)))) {
    return true;
  }
  return Boolean(passenger.seat?.trim());
}

export function anyPassengerHasSeat(
  passengers: FlightPassenger[],
  segments: FlightSegment[] = []
): boolean {
  if (segments.some((seg) => (seg.seats || []).some((s) => Boolean(s.seat?.trim())))) {
    return true;
  }
  return passengers.some((p) => Boolean(p.seat?.trim()));
}

/** Keep passenger.seat as a readable summary of all segment seats (legacy + invoice helpers). */
export function syncPassengerSeatsFromSegments(
  passengers: FlightPassenger[],
  segments: FlightSegment[]
): FlightPassenger[] {
  return passengers.map((pax, index) => {
    const summary = passengerSeatSummary(segments, index);
    if (!summary) {
      return { ...pax, seat: pax.seat?.trim() || undefined };
    }
    return { ...pax, seat: summary };
  });
}

export function segmentSeatDetailLines(
  segments: FlightSegment[],
  passengers: FlightPassenger[]
): string[] {
  const lines: string[] = [];
  segments.forEach((seg) => {
    const sector =
      seg.fromAirport && seg.toAirport
        ? `${seg.fromAirport}-${seg.toAirport}`
        : seg.flightNumber || "Flight";
    (seg.seats || []).forEach((assignment) => {
      if (!assignment.seat?.trim()) return;
      const pax = passengers[assignment.passengerIndex];
      const name = pax
        ? passengerDisplayName(pax) || `${pax.title} ${pax.firstName}`.trim()
        : `Passenger ${assignment.passengerIndex + 1}`;
      lines.push(`Seat ${sector}${name ? ` - ${name}` : ""}: ${assignment.seat.trim()}`);
    });
  });
  return lines;
}

export function migrateLegacyPassengerSeatsToSegments(
  passengers: FlightPassenger[],
  segments: FlightSegment[]
): FlightSegment[] {
  if (!segments.length) return segments;
  const hasSegmentSeats = segments.some((seg) => (seg.seats || []).some((s) => s.seat?.trim()));
  if (hasSegmentSeats) return segments;

  // Old bookings stored a single seat on the passenger — copy onto first segment.
  return segments.map((seg, segIndex) => {
    if (segIndex !== 0) return seg;
    const seats = passengers
      .map((pax, passengerIndex) => {
        const seat = pax.seat?.trim();
        // Ignore already-formatted multi-leg summaries like "CCU-DEL 12A / DEL-BOM 14C"
        if (!seat || seat.includes(" / ")) return null;
        return { passengerIndex, seat };
      })
      .filter(Boolean) as SegmentSeatAssignment[];
    return seats.length ? { ...seg, seats } : seg;
  });
}
