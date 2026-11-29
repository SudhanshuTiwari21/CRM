import { Header } from "@/components/layout/header";
import { FlightWatchForm } from "@/components/flight-watch/flight-watch-form";

export default function NewFlightTrackingPage() {
  return (
    <div>
      <Header
        title="New test flight watch"
        description="Create a tracking booking and start FlightByte alerts for the customer email."
      />
      <FlightWatchForm />
    </div>
  );
}
