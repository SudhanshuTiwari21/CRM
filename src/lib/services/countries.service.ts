import { FALLBACK_COUNTRIES, type CountryOption } from "@/lib/countries-data";

type RestCountry = {
  cca2?: string;
  name?: { common?: string };
  flag?: string;
};

let cached: { at: number; countries: CountryOption[]; source: "api" | "fallback" } | null =
  null;
const CACHE_MS = 1000 * 60 * 60 * 12; // 12h

function normalizeList(list: CountryOption[]) {
  const seen = new Set<string>();
  return list
    .filter((c) => c.code && c.name)
    .filter((c) => {
      const key = c.code.toUpperCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function fetchRestCountries(): Promise<CountryOption[] | null> {
  try {
    const res = await fetch(
      "https://restcountries.com/v3.1/all?fields=name,cca2,flag",
      { next: { revalidate: 60 * 60 * 12 } }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as RestCountry[];
    if (!Array.isArray(data) || data.length < 50) return null;
    return normalizeList(
      data.map((c) => ({
        code: (c.cca2 || "").toUpperCase(),
        name: c.name?.common || "",
        flag: c.flag,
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
    const fromApi = await fetchRestCountries();
    cached = fromApi
      ? { at: Date.now(), countries: fromApi, source: "api" }
      : { at: Date.now(), countries: FALLBACK_COUNTRIES, source: "fallback" };
  }

  let countries = cached.countries;
  const q = search?.trim().toLowerCase();
  if (q) {
    countries = countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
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
