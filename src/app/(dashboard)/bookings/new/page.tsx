import { Suspense } from "react";
import { Header } from "@/components/layout/header";
import { OfflineBookingWizard } from "@/components/booking/offline-booking-wizard";

export default function NewBookingPage() {
  return (
    <div>
      <Header
        title="New Offline Booking"
        description="Create an offline booking, or clone an existing one to autofill the form"
      />
      <Suspense fallback={<div className="py-8 text-center text-muted-foreground">Loading booking form...</div>}>
        <OfflineBookingWizard />
      </Suspense>
    </div>
  );
}
