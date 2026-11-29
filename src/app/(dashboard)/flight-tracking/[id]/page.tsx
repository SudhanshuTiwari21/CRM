import { notFound } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { FlightWatchDetail } from "@/components/flight-watch/flight-watch-detail";
import { getFlightWatchBooking } from "@/lib/services/flight-watch.service";
import { ArrowLeft } from "lucide-react";

type Props = { params: Promise<{ id: string }> };

export default async function FlightTrackingDetailPage({ params }: Props) {
  const { id } = await params;
  const booking = await getFlightWatchBooking(id);
  if (!booking) notFound();

  const serialized = {
    id: booking.id,
    publicRef: booking.publicRef,
    customerName: booking.customerName,
    customerEmail: booking.customerEmail,
    customerPhone: booking.customerPhone,
    passengerName: booking.passengerName,
    pnr: booking.pnr,
    carrier: booking.carrier,
    flightNumber: booking.flightNumber,
    departureDate: booking.departureDate,
    origin: booking.origin,
    destination: booking.destination,
    airlineName: booking.airlineName,
    status: booking.status,
    subscriptionId: booking.subscriptionId,
    flightKey: booking.flightKey,
    subscriptionStatus: booking.subscriptionStatus,
    lastEventAt: booking.lastEventAt?.toISOString() ?? null,
    errorMessage: booking.errorMessage,
    events: booking.events.map((ev) => ({
      id: ev.id,
      eventId: ev.eventId,
      eventType: ev.eventType,
      summary: ev.summary,
      emailSent: ev.emailSent,
      emailError: ev.emailError,
      createdAt: ev.createdAt.toISOString(),
    })),
  };

  return (
    <div>
      <Header
        title={`${booking.carrier}${booking.flightNumber}`}
        description={`${booking.publicRef} · ${booking.customerName}`}
        actions={
          <Button asChild variant="outline">
            <Link href="/flight-tracking">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Link>
          </Button>
        }
      />
      <FlightWatchDetail booking={serialized} />
    </div>
  );
}
