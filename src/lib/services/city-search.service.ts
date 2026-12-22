export type CitySearchResult = {
  id: string;
  city: string;
  country: string;
  state: string;
  countryCode: string;
  label: string;
};

type RankedCity = CitySearchResult & {
  population: number;
  score: number;
};

const CACHE_MS = 1000 * 60 * 30;
const cache = new Map<string, { at: number; cities: CitySearchResult[] }>();

const PHOTON_KEEP = new Set([
  "city",
  "town",
  "village",
  "municipality",
  "state",
  "island",
  "county",
  "district",
]);

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function isEnglishLabel(value: string) {
  return /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}]+$/u.test(value);
}

function labelFor(city: string, state: string, country: string) {
  const parts = [city];
  if (state && fold(state) !== fold(city)) parts.push(state);
  if (country && fold(country) !== fold(city)) parts.push(country);
  return parts.join(", ");
}

function scoreCity(query: string, city: string, population: number) {
  const q = fold(query);
  const name = fold(city);
  let score = Math.log10((population || 0) + 10);
  if (name === q) score += 100;
  else if (name.startsWith(q)) score += 40;
  else if (name.includes(q)) score += 10;
  return score;
}

function remember(query: string, cities: CitySearchResult[]) {
  cache.set(fold(query), { at: Date.now(), cities });
}

async function fetchJson(url: string, headers?: Record<string, string>) {
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "FlightBookingCRM/1.0 (proposal city search)",
      ...headers,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`City lookup failed (${res.status})`);
  return res.json();
}

async function searchPhoton(query: string): Promise<RankedCity[]> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("lang", "en");
  url.searchParams.set("limit", "12");
  const data = (await fetchJson(url.toString())) as {
    features?: Array<{
      properties?: {
        osm_id?: number;
        name?: string;
        state?: string;
        country?: string;
        countrycode?: string;
        type?: string;
        osm_value?: string;
      };
    }>;
  };

  return (data.features || [])
    .map((feature, index) => {
      const props = feature.properties || {};
      const kind = (props.osm_value || props.type || "").toLowerCase();
      const city = (props.name || "").trim();
      const country = (props.country || "").trim();
      const state = (props.state || "").trim();
      if (!city || !PHOTON_KEEP.has(kind) || !isEnglishLabel(city)) return null;
      if (country && !isEnglishLabel(country)) return null;
      return {
        id: `photon-${props.osm_id || index}`,
        city,
        country,
        state,
        countryCode: (props.countrycode || "").toUpperCase(),
        label: labelFor(city, state, country),
        population: kind === "city" || kind === "state" || kind === "island" ? 500000 : 1000,
        score: scoreCity(query, city, kind === "city" || kind === "state" ? 800000 : 20000),
      } satisfies RankedCity;
    })
    .filter((row): row is RankedCity => Boolean(row));
}

async function searchOpenMeteo(query: string): Promise<RankedCity[]> {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", query);
  url.searchParams.set("count", "10");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");
  const data = (await fetchJson(url.toString())) as {
    results?: Array<{
      id?: number;
      name?: string;
      admin1?: string;
      country?: string;
      country_code?: string;
      population?: number;
      feature_code?: string;
    }>;
  };

  return (data.results || [])
    .map((row) => {
      const city = (row.name || "").trim();
      const country = (row.country || "").trim();
      const state = (row.admin1 || "").trim();
      const feature = row.feature_code || "";
      if (!city || !isEnglishLabel(city)) return null;
      if (feature && !feature.startsWith("PPL") && feature !== "ISL" && feature !== "ADM1") {
        return null;
      }
      const population = row.population || 0;
      return {
        id: `meteo-${row.id || city}`,
        city,
        country,
        state,
        countryCode: (row.country_code || "").toUpperCase(),
        label: labelFor(city, state, country),
        population,
        score: scoreCity(query, city, population),
      } satisfies RankedCity;
    })
    .filter((row): row is RankedCity => Boolean(row));
}

async function searchNominatim(query: string): Promise<RankedCity[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "8");
  url.searchParams.set("accept-language", "en");
  const data = (await fetchJson(url.toString(), { "Accept-Language": "en" })) as Array<{
    place_id: number;
    name?: string;
    display_name?: string;
    address?: {
      city?: string;
      town?: string;
      village?: string;
      state?: string;
      country?: string;
      country_code?: string;
    };
  }>;

  return data
    .map((row) => {
      const city = (
        row.address?.city ||
        row.address?.town ||
        row.address?.village ||
        row.name ||
        row.display_name?.split(",")[0] ||
        ""
      ).trim();
      const country = (row.address?.country || "").trim();
      const state = (row.address?.state || "").trim();
      if (!city || !isEnglishLabel(city)) return null;
      return {
        id: `nominatim-${row.place_id}`,
        city,
        country,
        state,
        countryCode: (row.address?.country_code || "").toUpperCase(),
        label: labelFor(city, state, country),
        population: 0,
        score: scoreCity(query, city, 0),
      } satisfies RankedCity;
    })
    .filter((row): row is RankedCity => Boolean(row));
}

function mergeCities(query: string, groups: RankedCity[][]) {
  const byKey = new Map<string, RankedCity>();
  for (const group of groups) {
    for (const row of group) {
      const key = `${fold(row.city)}|${fold(row.country) || row.countryCode}`;
      const existing = byKey.get(key);
      if (!existing || row.score > existing.score || (!existing.state && row.state)) {
        byKey.set(key, {
          ...row,
          state: row.state || existing?.state || "",
          label: labelFor(row.city, row.state || existing?.state || "", row.country),
          score: Math.max(row.score, existing?.score || 0),
        });
      }
    }
  }

  return [...byKey.values()]
    .sort((a, b) => b.score - a.score || b.population - a.population || a.city.localeCompare(b.city))
    .slice(0, 8)
    .map(({ population: _population, score: _score, ...city }) => city);
}

export async function searchCities(query: string): Promise<CitySearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const cached = cache.get(fold(q));
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.cities;

  const settled = await Promise.allSettled([
    searchPhoton(q),
    searchOpenMeteo(q),
  ]);
  const groups = settled
    .filter((result): result is PromiseFulfilledResult<RankedCity[]> => result.status === "fulfilled")
    .map((result) => result.value);

  let cities = mergeCities(q, groups);
  if (!cities.length) {
    try {
      cities = mergeCities(q, [await searchNominatim(q)]);
    } catch {
      cities = [];
    }
  }

  remember(q, cities);
  return cities;
}
