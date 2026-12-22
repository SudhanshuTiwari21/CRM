/**
 * Map free-text lead/trip destinations (e.g. "Mumbai-Dubai", "Bali, Thailand")
 * to ISO country codes for DMC matching.
 */

import { FALLBACK_COUNTRIES } from "@/lib/countries-data";

export type MatchedCountry = {
  code: string;
  name: string;
  via: string;
};

/** City / alias → ISO2. Keys are lowercase. */
const CITY_TO_COUNTRY: Record<string, { code: string; name: string }> = {
  dubai: { code: "AE", name: "United Arab Emirates" },
  دبي: { code: "AE", name: "United Arab Emirates" },
  دبى: { code: "AE", name: "United Arab Emirates" },
  الإمارات: { code: "AE", name: "United Arab Emirates" },
  الامارات: { code: "AE", name: "United Arab Emirates" },
  "abu dhabi": { code: "AE", name: "United Arab Emirates" },
  "abu-dhabi": { code: "AE", name: "United Arab Emirates" },
  sharjah: { code: "AE", name: "United Arab Emirates" },
  uae: { code: "AE", name: "United Arab Emirates" },
  "united arab emirates": { code: "AE", name: "United Arab Emirates" },
  mumbai: { code: "IN", name: "India" },
  delhi: { code: "IN", name: "India" },
  "new delhi": { code: "IN", name: "India" },
  bangalore: { code: "IN", name: "India" },
  bengaluru: { code: "IN", name: "India" },
  chennai: { code: "IN", name: "India" },
  hyderabad: { code: "IN", name: "India" },
  kolkata: { code: "IN", name: "India" },
  goa: { code: "IN", name: "India" },
  jaipur: { code: "IN", name: "India" },
  kerala: { code: "IN", name: "India" },
  dehradun: { code: "IN", name: "India" },
  mussoorie: { code: "IN", name: "India" },
  rishikesh: { code: "IN", name: "India" },
  haridwar: { code: "IN", name: "India" },
  shimla: { code: "IN", name: "India" },
  manali: { code: "IN", name: "India" },
  srinagar: { code: "IN", name: "India" },
  kochi: { code: "IN", name: "India" },
  cochin: { code: "IN", name: "India" },
  india: { code: "IN", name: "India" },
  phuket: { code: "TH", name: "Thailand" },
  bangkok: { code: "TH", name: "Thailand" },
  krabi: { code: "TH", name: "Thailand" },
  pattaya: { code: "TH", name: "Thailand" },
  "chiang mai": { code: "TH", name: "Thailand" },
  thailand: { code: "TH", name: "Thailand" },
  bali: { code: "ID", name: "Indonesia" },
  jakarta: { code: "ID", name: "Indonesia" },
  indonesia: { code: "ID", name: "Indonesia" },
  singapore: { code: "SG", name: "Singapore" },
  "kuala lumpur": { code: "MY", name: "Malaysia" },
  langkawi: { code: "MY", name: "Malaysia" },
  malaysia: { code: "MY", name: "Malaysia" },
  maldives: { code: "MV", name: "Maldives" },
  male: { code: "MV", name: "Maldives" },
  colombo: { code: "LK", name: "Sri Lanka" },
  "sri lanka": { code: "LK", name: "Sri Lanka" },
  srilanka: { code: "LK", name: "Sri Lanka" },
  kathmandu: { code: "NP", name: "Nepal" },
  nepal: { code: "NP", name: "Nepal" },
  bhutan: { code: "BT", name: "Bhutan" },
  thimphu: { code: "BT", name: "Bhutan" },
  istanbul: { code: "TR", name: "Turkey" },
  turkey: { code: "TR", name: "Turkey" },
  turkiye: { code: "TR", name: "Turkey" },
  paris: { code: "FR", name: "France" },
  france: { code: "FR", name: "France" },
  switzerland: { code: "CH", name: "Switzerland" },
  zurich: { code: "CH", name: "Switzerland" },
  geneva: { code: "CH", name: "Switzerland" },
  london: { code: "GB", name: "United Kingdom" },
  "united kingdom": { code: "GB", name: "United Kingdom" },
  uk: { code: "GB", name: "United Kingdom" },
  georgia: { code: "GE", name: "Georgia" },
  tbilisi: { code: "GE", name: "Georgia" },
  baku: { code: "AZ", name: "Azerbaijan" },
  azerbaijan: { code: "AZ", name: "Azerbaijan" },
  egypt: { code: "EG", name: "Egypt" },
  cairo: { code: "EG", name: "Egypt" },
  jordan: { code: "JO", name: "Jordan" },
  amman: { code: "JO", name: "Jordan" },
  vietnam: { code: "VN", name: "Vietnam" },
  hanoi: { code: "VN", name: "Vietnam" },
  "ho chi minh": { code: "VN", name: "Vietnam" },
  japan: { code: "JP", name: "Japan" },
  tokyo: { code: "JP", name: "Japan" },
  australia: { code: "AU", name: "Australia" },
  sydney: { code: "AU", name: "Australia" },
  melbourne: { code: "AU", name: "Australia" },
  mauritius: { code: "MU", name: "Mauritius" },
  seychelles: { code: "SC", name: "Seychelles" },
  kenya: { code: "KE", name: "Kenya" },
  nairobi: { code: "KE", name: "Kenya" },
  tanzania: { code: "TZ", name: "Tanzania" },
  "south africa": { code: "ZA", name: "South Africa" },
  "cape town": { code: "ZA", name: "South Africa" },
  "hong kong": { code: "HK", name: "Hong Kong" },
  qatar: { code: "QA", name: "Qatar" },
  doha: { code: "QA", name: "Qatar" },
  oman: { code: "OM", name: "Oman" },
  muscat: { code: "OM", name: "Oman" },
  bahrain: { code: "BH", name: "Bahrain" },
  "saudi arabia": { code: "SA", name: "Saudi Arabia" },
  riyadh: { code: "SA", name: "Saudi Arabia" },
  jeddah: { code: "SA", name: "Saudi Arabia" },
  greece: { code: "GR", name: "Greece" },
  athens: { code: "GR", name: "Greece" },
  santorini: { code: "GR", name: "Greece" },
  italy: { code: "IT", name: "Italy" },
  rome: { code: "IT", name: "Italy" },
  spain: { code: "ES", name: "Spain" },
  barcelona: { code: "ES", name: "Spain" },
  morocco: { code: "MA", name: "Morocco" },
  marrakech: { code: "MA", name: "Morocco" },
  portugal: { code: "PT", name: "Portugal" },
  lisbon: { code: "PT", name: "Portugal" },
  germany: { code: "DE", name: "Germany" },
  berlin: { code: "DE", name: "Germany" },
  austria: { code: "AT", name: "Austria" },
  vienna: { code: "AT", name: "Austria" },
  netherlands: { code: "NL", name: "Netherlands" },
  amsterdam: { code: "NL", name: "Netherlands" },
};

const COUNTRY_NAME_INDEX = FALLBACK_COUNTRIES.map((country) => ({
  code: country.code.toUpperCase(),
  name: country.name,
  key: country.name.toLowerCase(),
})).sort((a, b) => b.key.length - a.key.length);

function normalizeKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Split "Mumbai-Dubai", "Bali / Thailand", "Dubai to Abu Dhabi" into tokens. */
export function tokenizeDestinations(raw?: string | null): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/\s*(?:,|\/|\||\s+to\s+|\s+-\s+|→|->)\s*/i)
    .flatMap((part) => {
      // Also split compact "Mumbai-Dubai" (no spaces around hyphen)
      if (/^[A-Za-z][A-Za-z\s]*-[A-Za-z][A-Za-z\s-]*$/.test(part.trim())) {
        return part.split("-").map((p) => p.trim());
      }
      return [part.trim()];
    })
    .map((t) => t.trim())
    .filter(Boolean);
}

function lookupToken(token: string): MatchedCountry | null {
  const key = normalizeKey(token);
  if (!key) return null;

  const city = CITY_TO_COUNTRY[key];
  if (city) return { code: city.code, name: city.name, via: token };

  const country = COUNTRY_NAME_INDEX.find(
    (item) => item.key === key || item.code.toLowerCase() === key
  );
  if (country) return { code: country.code, name: country.name, via: token };

  // Partial contains (e.g. "Dubai Marina"), but ignore tiny fragments.
  if (key.length >= 4) {
    for (const [alias, mapped] of Object.entries(CITY_TO_COUNTRY)) {
      if (alias.length < 4) continue;
      if (key.includes(alias)) {
        return { code: mapped.code, name: mapped.name, via: token };
      }
    }
    const named = COUNTRY_NAME_INDEX.find((item) => key.includes(item.key));
    if (named) return { code: named.code, name: named.name, via: token };
  }
  return null;
}

function matchCountryNamesInText(raw?: string | null): MatchedCountry[] {
  const text = normalizeKey(raw || "");
  if (!text) return [];
  const hits: MatchedCountry[] = [];
  for (const country of COUNTRY_NAME_INDEX) {
    const pattern = new RegExp(`(?:^|[^a-z])${country.key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[^a-z]|$)`);
    if (pattern.test(text)) {
      hits.push({ code: country.code, name: country.name, via: country.name });
    }
  }
  for (const [alias, mapped] of Object.entries(CITY_TO_COUNTRY)) {
    if (alias.length < 3) continue;
    if (text.includes(alias)) {
      hits.push({ code: mapped.code, name: mapped.name, via: alias });
    }
  }
  return hits;
}

/**
 * Resolve destination text + optional structured cities to unique countries.
 * When both India and foreign destinations appear (e.g. Mumbai-Dubai), India is
 * treated as origin and dropped so outbound DMCs get the enquiry.
 */
export function matchDestinationCountries(params: {
  destinationsText?: string | null;
  cities?: string[] | null;
}): MatchedCountry[] {
  const tokens = [
    ...tokenizeDestinations(params.destinationsText),
    ...(params.cities || []).map((c) => c.trim()).filter(Boolean),
  ];

  const byCode = new Map<string, MatchedCountry>();
  for (const token of tokens) {
    const match = lookupToken(token);
    if (!match) continue;
    if (!byCode.has(match.code)) byCode.set(match.code, match);
  }
  for (const match of matchCountryNamesInText(params.destinationsText)) {
    if (!byCode.has(match.code)) byCode.set(match.code, match);
  }
  for (const city of params.cities || []) {
    for (const match of matchCountryNamesInText(city)) {
      if (!byCode.has(match.code)) byCode.set(match.code, match);
    }
  }

  const all = [...byCode.values()];
  const foreign = all.filter((c) => c.code !== "IN");
  if (foreign.length > 0 && all.some((c) => c.code === "IN")) {
    return foreign;
  }
  return all;
}
