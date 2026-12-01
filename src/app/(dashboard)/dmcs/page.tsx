import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AddDmcDialog } from "@/components/dmcs/add-dmc-dialog";
import { EditDmcDialog } from "@/components/dmcs/edit-dmc-dialog";
import { listDmcCountryTabs, listDmcProfiles } from "@/lib/services/dmc.service";
import { cn } from "@/lib/utils";

export default async function DmcsPage({
  searchParams,
}: {
  searchParams: Promise<{ country?: string; search?: string }>;
}) {
  const { country, search } = await searchParams;
  const countryCode = country?.toUpperCase() || undefined;

  const [tabs, dmcs, allDmcs] = await Promise.all([
    listDmcCountryTabs(),
    listDmcProfiles({
      search,
      countryCode,
    }),
    countryCode ? listDmcProfiles({ search }) : Promise.resolve(null),
  ]);

  const activeTab = countryCode || "all";
  const activeCountry = tabs.find((t) => t.code === activeTab) || null;
  const totalCount = allDmcs ? allDmcs.length : dmcs.length;

  return (
    <div>
      <Header
        title="DMCs"
        description="Destination Management Companies — browse and add partners by country"
        actions={
          <AddDmcDialog
            defaultCountry={
              activeCountry
                ? { code: activeCountry.code, name: activeCountry.name }
                : null
            }
          />
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link
          href={search ? `/dmcs?search=${encodeURIComponent(search)}` : "/dmcs"}
          className={cn(
            "rounded-full border px-3 py-1.5 text-sm transition-colors",
            activeTab === "all"
              ? "border-primary bg-primary/10 text-primary"
              : "hover:bg-muted"
          )}
        >
          All ({totalCount})
        </Link>
        {tabs.map((tab) => {
          const href = search
            ? `/dmcs?country=${tab.code}&search=${encodeURIComponent(search)}`
            : `/dmcs?country=${tab.code}`;
          return (
            <Link
              key={tab.code}
              href={href}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm transition-colors",
                activeTab === tab.code
                  ? "border-primary bg-primary/10 text-primary"
                  : "hover:bg-muted"
              )}
            >
              {tab.name} ({tab.count})
            </Link>
          );
        })}
      </div>

      <form className="mb-4" action="/dmcs" method="get">
        {countryCode ? <input type="hidden" name="country" value={countryCode} /> : null}
        <div className="flex gap-2">
          <input
            name="search"
            defaultValue={search || ""}
            placeholder="Search DMC name, email, sales person…"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </div>
      </form>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {activeCountry ? `${activeCountry.name} DMCs` : "All DMCs"} ({dmcs.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {dmcs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No DMCs yet
              {activeCountry ? ` for ${activeCountry.name}` : ""}. Use Add DMC to create one —
              pick UAE (United Arab Emirates) for Dubai partners, etc.
            </p>
          ) : (
            dmcs.map((dmc) => (
              <div
                key={dmc.id}
                className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1">
                  <p className="font-semibold">{dmc.name}</p>
                  <p className="text-sm text-muted-foreground">{dmc.operationsEmail}</p>
                  {dmc.salesPerson ? (
                    <p className="text-xs text-muted-foreground">Sales: {dmc.salesPerson}</p>
                  ) : null}
                  {dmc.emails.length > 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Other: {dmc.emails.join(", ")}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {dmc.countries.map((name, i) => (
                      <Badge key={`${dmc.countryCodes[i]}-${name}`} variant="outline">
                        {name}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <EditDmcDialog dmc={dmc} />
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/dmcs/${dmc.id}`}>View</Link>
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
