import { resolveAirlineIata } from "@/lib/airline-logo";

export type ParsedFlightIdentity = {
  carrier: string;
  flightNumber: string;
  airlineName?: string;
};

function resolveCarrierFromAirline(airline?: string | null) {
  if (!airline?.trim()) return "";
  const iata = resolveAirlineIata(airline);
  if (iata) return iata;
  if (/^[A-Z0-9]{2}$/i.test(airline.trim())) {
    return airline.trim().toUpperCase();
  }
  return "";
}

/**
 * Accepts "6E 234", "6E-234", "6E234", or separate airline + numeric number.
 * Pure digits like "234" never imply a carrier — use airline / IATA for that.
 */
export function parseFlightIdentity(input: {
  airline?: string | null;
  flightNumber: string;
}): ParsedFlightIdentity {
  const rawFlight = input.flightNumber.trim().toUpperCase();

  // IATA is 2 chars: AA, A1, or 6E. Require letter somewhere in the prefix so
  // "234" is not parsed as carrier "23" + flight "4".
  const withSeparator = rawFlight.match(/^([A-Z0-9]{2})[\s-]+(\d{1,4}[A-Z]?)$/);
  const gluedLetterFirst = rawFlight.match(/^([A-Z][A-Z0-9])(\d{1,4}[A-Z]?)$/);
  const gluedDigitLetter = rawFlight.match(/^([0-9][A-Z])(\d{1,4}[A-Z]?)$/);

  let carrier = "";
  let flightNumber = "";

  if (withSeparator) {
    carrier = withSeparator[1];
    flightNumber = withSeparator[2];
  } else if (gluedLetterFirst) {
    carrier = gluedLetterFirst[1];
    flightNumber = gluedLetterFirst[2];
  } else if (gluedDigitLetter) {
    carrier = gluedDigitLetter[1];
    flightNumber = gluedDigitLetter[2];
  } else if (/^\d{1,4}[A-Z]?$/.test(rawFlight)) {
    flightNumber = rawFlight;
  } else {
    throw new Error(
      `Unrecognized flight number "${input.flightNumber}". Use 6E234, 6E-234, or airline + 234.`
    );
  }

  if (!carrier) {
    carrier = resolveCarrierFromAirline(input.airline);
  }

  if (!carrier || !flightNumber) {
    throw new Error(
      "Could not parse carrier + flight number. Use e.g. airline IndiGo / 6E and flight 234, or 6E234."
    );
  }

  return {
    carrier,
    flightNumber,
    airlineName: input.airline?.trim() || undefined,
  };
}

export function normalizeAirportCode(value?: string | null) {
  const code = value?.trim().toUpperCase();
  if (!code) return undefined;
  if (!/^[A-Z]{3}$/.test(code)) {
    throw new Error(`Airport code must be 3 letters (got "${value}")`);
  }
  return code;
}

/** Local departure date YYYY-MM-DD. */
export function normalizeDepartureDate(value: string) {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) {
    throw new Error("Departure date must be YYYY-MM-DD");
  }
  return d.toISOString().slice(0, 10);
}
