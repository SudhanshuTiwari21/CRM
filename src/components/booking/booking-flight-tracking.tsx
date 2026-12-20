import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/utils";

export type BookingFlightWatch = {
  id: string;
  publicRef: string;
  carrier: string;
  flightNumber: string;
  departureDate: string;
  origin: string | null;
  destination: string | null;
  status: string;
  lastEventAt: Date | null;
  errorMessage: string | null;
  events: Array<{
    id: string;
    summary: string | null;
    eventType: string;
    createdAt: Date;
  }>;
};

export function BookingFlightTracking({
  watches,
  configured,
}: {
  watches: BookingFlightWatch[];
  configured: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Flight tracking</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!configured && watches.length === 0 && (
          <p className="text-muted-foreground">
            Flight tracker API key is not configured, so flight tracking for this booking is disabled.
          </p>
        )}
        {configured && watches.length === 0 && (
          <p className="text-muted-foreground">Flight tracking has not started for this booking yet.</p>
        )}
        {watches.map((watch) => (
          <div key={watch.id} className="rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">
                {watch.carrier}
                {watch.flightNumber}
                {watch.origin && watch.destination ? ` · ${watch.origin} → ${watch.destination}` : ""}
              </p>
              <Badge variant={watch.status === "WATCHING" ? "default" : "outline"}>{watch.status}</Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {watch.publicRef} · {watch.departureDate}
              {watch.lastEventAt ? ` · Last update ${formatDateTime(watch.lastEventAt)}` : ""}
            </p>
            {watch.errorMessage && <p className="mt-1 text-xs text-destructive">{watch.errorMessage}</p>}
            {watch.events.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {watch.events.map((event) => (
                  <li key={event.id}>
                    {formatDateTime(event.createdAt)} · {event.summary || event.eventType}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
