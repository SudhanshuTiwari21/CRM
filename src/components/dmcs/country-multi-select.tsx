"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type CountryChoice = {
  code: string;
  name: string;
  flag?: string;
};

type Props = {
  value: CountryChoice[];
  onChange: (next: CountryChoice[]) => void;
  disabled?: boolean;
};

export function CountryMultiSelect({ value, onChange, disabled }: Props) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<CountryChoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState<"api" | "fallback" | null>(null);

  useEffect(() => {
    let cancelled = false;
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        const qs = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : "";
        const res = await fetch(`/api/crm/countries${qs}`, { credentials: "include" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load countries");
        if (!cancelled) {
          setOptions(data.countries || []);
          setSource(data.source || null);
        }
      } catch {
        if (!cancelled) setOptions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query]);

  const selectedCodes = useMemo(
    () => new Set(value.map((c) => c.code.toUpperCase())),
    [value]
  );

  function toggle(country: CountryChoice) {
    if (disabled) return;
    const code = country.code.toUpperCase();
    if (selectedCodes.has(code)) {
      onChange(value.filter((c) => c.code.toUpperCase() !== code));
    } else {
      onChange([...value, { code, name: country.name, flag: country.flag }]);
    }
  }

  function remove(code: string) {
    onChange(value.filter((c) => c.code.toUpperCase() !== code.toUpperCase()));
  }

  return (
    <div className="space-y-3">
      {value.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {value.map((c) => (
            <Badge key={c.code} variant="secondary" className="gap-1 pr-1">
              <span>
                {c.flag ? `${c.flag} ` : ""}
                {c.name}
              </span>
              {!disabled ? (
                <button
                  type="button"
                  className="rounded-sm p-0.5 hover:bg-muted"
                  onClick={() => remove(c.code)}
                  aria-label={`Remove ${c.name}`}
                >
                  <X className="h-3 w-3" />
                </button>
              ) : null}
            </Badge>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No countries selected yet.</p>
      )}

      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search countries (e.g. UAE, Dubai → United Arab Emirates)"
          className="pl-8"
          disabled={disabled}
        />
        {loading ? (
          <Loader2 className="absolute right-2.5 top-2.5 h-4 w-4 animate-spin text-muted-foreground" />
        ) : null}
      </div>

      <div className="max-h-48 overflow-y-auto rounded-md border">
        {options.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">
            {loading ? "Loading…" : "No countries match."}
          </p>
        ) : (
          options.slice(0, 80).map((country) => {
            const active = selectedCodes.has(country.code.toUpperCase());
            return (
              <button
                key={country.code}
                type="button"
                disabled={disabled}
                onClick={() => toggle(country)}
                className={cn(
                  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/60",
                  active && "bg-muted"
                )}
              >
                <span className="w-5 text-center">{country.flag || "🌐"}</span>
                <span className="flex-1">{country.name}</span>
                <span className="text-xs text-muted-foreground">{country.code}</span>
                {active ? <Check className="h-4 w-4 text-primary" /> : null}
              </button>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">
          {source === "api"
            ? "Countries from the live country catalog"
            : source === "fallback"
              ? "Using offline country list"
              : ""}
        </p>
        {value.length > 0 && !disabled ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange([])}>
            Clear all
          </Button>
        ) : null}
      </div>
    </div>
  );
}
