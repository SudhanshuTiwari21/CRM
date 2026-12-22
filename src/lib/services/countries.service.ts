import { FALLBACK_COUNTRIES, type CountryOption } from "@/lib/countries-data";

type ApiCountry = {
  alpha2Code?: string;
  name?: string;
  flag?: string;
};

let cached: { at: number; countries: CountryOption[]; source: "api" | "fallback" } | null =
  null;
const CACHE_MS = 1000 * 60 * 60 * 12;

const COMMON_NAMES: Record<string, string> = {
  BO: "Bolivia",
  CD: "Democratic Republic of the Congo",
  CG: "Congo",
  CZ: "Czechia",
  GB: "United Kingdom",
  IR: "Iran",
  KP: "North Korea",
  KR: "South Korea",
  LA: "Laos",
  MD: "Moldova",
  RU: "Russia",
  SY: "Syria",
  SZ: "Eswatini",
  TR: "Turkey",
  TZ: "Tanzania",
  US: "United States",
  VE: "Venezuela",
  VN: "Vietnam",
};

function displayName(code: string, name: string) {
  return COMMON_NAMES[code] || name;
}

function normalizeList(list: CountryOption[]) {
  const seen = new Set<string>();
  return list
    .filter((c) => c.code && c.name)
    .map((c) => ({
      code: c.code.toUpperCase(),
      name: displayName(c.code.toUpperCase(), c.name),
      flag: c.flag,
    }))
    .filter((c) => {
      if (seen.has(c.code)) return false;
      seen.add(c.code);
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function fetchCountryCatalog(): Promise<CountryOption[] | null> {
  try {
    const res = await fetch("https://www.apicountries.com/countries", {
      headers: { Accept: "application/json", "User-Agent": "FlightBookingCRM/1.0" },
      next: { revalidate: 60 * 60 * 12 },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as ApiCountry[];
    if (!Array.isArray(data) || data.length < 50) return null;
    return normalizeList(
      data.map((country) => ({
        code: (country.alpha2Code || "").toUpperCase(),
        name: country.name || "",
        flag: country.flag,
      }))
    );
  } catch {
    return null;
  }
}

export async function listCountries(search?: string): Promise<{
  countries: CountryOption[];
  source: "api" | "fallback";
}> {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    const fromApi = await fetchCountryCatalog();
    cached = fromApi
      ? { at: Date.now(), countries: fromApi, source: "api" }
      : {
          at: Date.now(),
          countries: normalizeList(FALLBACK_COUNTRIES),
          source: "fallback",
        };
  }

  let countries = cached.countries;
  const q = search?.trim().toLowerCase();
  if (q) {
    const aliases: Record<string, string> = {
      uae: "ae",
      uk: "gb",
      usa: "us",
      "united states of america": "us",
    };
    const aliasCode = aliases[q];
    countries = countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        (aliasCode ? c.code.toLowerCase() === aliasCode : false)
    );
  }

  return { countries, source: cached.source };
}

export async function resolveCountries(
  selected: { code?: string; name?: string }[]
): Promise<{ countries: string[]; countryCodes: string[] }> {
  const { countries: catalog } = await listCountries();
  const byCode = new Map(catalog.map((c) => [c.code.toUpperCase(), c]));
  const byName = new Map(catalog.map((c) => [c.name.toLowerCase(), c]));

  const codes: string[] = [];
  const names: string[] = [];
  const seen = new Set<string>();

  for (const item of selected) {
    const code = item.code?.trim().toUpperCase();
    const name = item.name?.trim();
    const match =
      (code && byCode.get(code)) ||
      (name && byName.get(name.toLowerCase())) ||
      null;
    if (!match || seen.has(match.code)) continue;
    seen.add(match.code);
    codes.push(match.code);
    names.push(match.name);
  }

  return { countries: names, countryCodes: codes };
}
