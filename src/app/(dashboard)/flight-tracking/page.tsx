import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { FlightWatchList } from "@/components/flight-watch/flight-watch-list";
import { Plus, Radar } from "lucide-react";

export default function FlightTrackingPage() {
  return (
    <div>
      <Header
        title="Test Flight Booking Tracking"
        description="Separate FlightByte watcher module — customers get delay/gate/status updates by email. Does not affect main bookings."
        actions={
          <Button asChild>
            <Link href="/flight-tracking/new">
              <Plus className="mr-2 h-4 w-4" />
              New watch booking
            </Link>
          </Button>
        }
      />

      <div className="mb-6 flex items-start gap-3 rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
        <Radar className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Set <code className="text-foreground">FLIGHTBYTE_KEY</code> and a public{" "}
          <code className="text-foreground">FLIGHTBYTE_WEBHOOK_BASE_URL</code> (ngrok in local). Creating
          a watch registers the flight with FlightByte; they push changes to this CRM, which emails the
          customer.
        </p>
      </div>

      <FlightWatchList />
    </div>
  );
}
