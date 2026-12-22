import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/booking/status-badge";
import { ConfirmPnrDialog } from "@/components/booking/confirm-pnr-dialog";
import { AdminBookingToolbar } from "@/components/booking/admin-booking-toolbar";
import { BookingQuickActions } from "@/components/booking/booking-quick-actions";
import { ResendWhatsAppButton } from "@/components/booking/resend-whatsapp-button";
import { CHANNEL_LABELS, PRODUCT_LABELS } from "@/lib/constants";
import { formatCurrency, formatDateTime, formatDate } from "@/lib/utils";
import { formatFlightWallClock } from "@/lib/flight-datetime";
import type { FlightSegment, FlightPassenger, HotelGuest, BusPassenger, VisaApplicant, ActivityTicket } from "@/types/booking";
import { activityMapsUrl } from "@/lib/constants";
import { normalizeHotelRooms } from "@/lib/hotel-rooms";
import { buildBaseFareLines, passengerFareLabel } from "@/lib/flight-fare-breakup";
import { addonDetailLines, addonTypeLabel } from "@/lib/flight-addon";
import { buildSectorSummary, connectionGapText, connectionGapTitle, itineraryBadgeLabel, multiCityUsesConnections, showsConnectionAfter } from "@/lib/flight-layover";
import { resolveCancellationCategory, computeB2BNetRefund } from "@/lib/cancellation-category";
import { cancellationStageLabel } from "@/lib/cancellation-request";
import { getBookingCustomerContact, formatBillingAddress } from "@/lib/cash-customer";
import { passengerHasFrequentFlyer } from "@/lib/frequent-flyer";
import { passengerNeedsWheelchair } from "@/lib/special-assistance";
import { formatPassportDate } from "@/lib/passport-dates";
import { FreqFlyerStatusPanel } from "@/components/booking/freq-flyer-status-panel";
import { SpecialAssistanceStatusPanel } from "@/components/booking/special-assistance-status-panel";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getActiveDbBrand } from "@/lib/brand-context";
import { getFlightTrackerStatus } from "@/lib/flightbyte/client";
import { BookingFlightTracking } from "@/components/booking/booking-flight-tracking";
import { VisaCaseTracking } from "@/components/booking/visa-case-tracking";
import { visaCaseStatusLabel } from "@/lib/visa-tracking";
import { CloneBookingButton } from "@/components/booking/clone-booking-button";

export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const brandId = await getActiveDbBrand();
  const booking = await prisma.booking.findFirst({
    where: { id, brandId },
    include: {
      customer: true,
      assignedAgent: { select: { name: true, email: true } },
      flightBooking: true,
      hotelBooking: true,
      busBooking: true,
      visaBooking: true,
      activityBooking: true,
      payments: true,
      documents: true,
      emailLogs: { orderBy: { createdAt: "desc" } },
      whatsappLogs: { orderBy: { createdAt: "desc" } },
      activityLogs: {
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      },
      cancellation: {
        include: { cancelledBy: { select: { name: true } } },
      },
      cancellationRequests: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      flightWatches: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          publicRef: true,
          carrier: true,
          flightNumber: true,
          departureDate: true,
          origin: true,
          destination: true,
          status: true,
          lastEventAt: true,
          errorMessage: true,
          events: {
            orderBy: { createdAt: "desc" },
            take: 5,
            select: { id: true, summary: true, eventType: true, createdAt: true },
          },
        },
      },
    },
  });

  if (!booking) notFound();

  const agents = await prisma.user.findMany({
    where: { active: true, brandId },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const isHotel = booking.productType === "HOTEL";
  const isFlight = booking.productType === "FLIGHT";
  const flightPassengers = (booking.flightBooking?.passengers as unknown as FlightPassenger[]) || [];
  const fareLines =
    booking.flightBooking?.baseFare != null
      ? buildBaseFareLines(flightPassengers, Number(booking.flightBooking.baseFare))
      : [];
  const isRoundTrip = booking.flightBooking?.tripType === "ROUND_TRIP";
  const isAddonTrip = booking.flightBooking?.tripType === "ADDON_SERVICES";
  const canConfirmPnr =
    ["PROCESSING", "FAILED"].includes(booking.status) ||
    (booking.status === "CONFIRMED" && booking.documents.length === 0) ||
    (isHotel && booking.status === "TICKET_SENT" && !booking.hotelBooking?.confirmationNo);

  const cancellationCategory =
    booking.productType === "FLIGHT" || booking.productType === "HOTEL"
      ? resolveCancellationCategory(booking)
      : undefined;

  const displayCustomer = getBookingCustomerContact(booking);
  const billingAddress = formatBillingAddress(displayCustomer);

  return (
    <div>
      <div className="mb-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/bookings">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Bookings
          </Link>
        </Button>
      </div>

      <Header
        title={booking.publicRef}
        description={`${PRODUCT_LABELS[booking.productType]} • ${CHANNEL_LABELS[booking.channel]}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <CloneBookingButton bookingId={booking.id} />
            <BookingQuickActions bookingId={booking.id} agents={agents} />
            {canConfirmPnr && (
              <ConfirmPnrDialog
                bookingId={booking.id}
                existingPnr={booking.hotelBooking?.confirmationNo || booking.pnr}
                isRoundTrip={isRoundTrip}
                resume={booking.status === "CONFIRMED" && booking.documents.length === 0}
                isHotel={isHotel}
                hotelPendingSupplier={isHotel && !booking.hotelBooking?.confirmationNo}
                showEticket={booking.flightBooking?.showEticket}
                passengers={flightPassengers.map((p) => ({
                  firstName: p.firstName,
                  lastName: p.lastName,
                  ticketNumber: p.ticketNumber,
                }))}
              />
            )}
            <AdminBookingToolbar
              bookingId={booking.id}
              publicRef={booking.publicRef}
              productType={booking.productType}
              status={booking.status}
              paymentStatus={booking.paymentStatus}
              pnr={booking.pnr}
              internalNotes={booking.internalNotes}
              totalAmount={Number(booking.totalAmount)}
              cancellationCategory={cancellationCategory}
              creditEnabled={booking.customer.creditEnabled}
              billingType={booking.billingType}
              customerId={booking.customerId}
              customerContact={displayCustomer}
              flight={booking.flightBooking}
              hotel={booking.hotelBooking}
              visa={
                booking.visaBooking
                  ? (JSON.parse(JSON.stringify(booking.visaBooking)) as typeof booking.visaBooking)
                  : null
              }
              activity={
                booking.activityBooking
                  ? (JSON.parse(JSON.stringify(booking.activityBooking)) as typeof booking.activityBooking)
                  : null
              }
            />
          </div>
        }
      />

      <div className="mb-6 flex flex-wrap gap-3">
        <StatusBadge status={booking.status} />
        {booking.billingType === "CASH" && <Badge variant="secondary">Cash Bill</Badge>}
        {booking.billingType === "LEDGER" && <Badge variant="outline">Ledger Bill</Badge>}
        {booking.pnr && <Badge variant="info">PNR: {booking.pnr}</Badge>}
        {booking.visaBooking?.trackingEnabled && (
          <Badge variant="secondary">{visaCaseStatusLabel(booking.visaBooking.caseStatus)}</Badge>
        )}
        <Badge variant="outline">{formatCurrency(booking.totalAmount)}</Badge>
        <Badge variant="outline">Payment: {booking.paymentStatus}</Badge>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="itinerary">Itinerary</TabsTrigger>
          <TabsTrigger value="passengers">Passengers</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="cancellation">Cancellation</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Customer</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {booking.billingType === "CASH" && displayCustomer.billTo === "COMPANY" && (
                  <p><span className="text-muted-foreground">Bill to:</span> Company</p>
                )}
                <p>
                  <span className="text-muted-foreground">
                    {displayCustomer.billTo === "COMPANY" ? "Company:" : "Name:"}
                  </span>{" "}
                  {displayCustomer.name}
                </p>
                {displayCustomer.contactPerson && (
                  <p><span className="text-muted-foreground">Contact:</span> {displayCustomer.contactPerson}</p>
                )}
                <p><span className="text-muted-foreground">Phone:</span> {displayCustomer.phone}</p>
                <p><span className="text-muted-foreground">Email:</span> {displayCustomer.email || "-"}</p>
                {displayCustomer.gstin && (
                  <p><span className="text-muted-foreground">GSTIN:</span> {displayCustomer.gstin}</p>
                )}
                {displayCustomer.pan && (
                  <p><span className="text-muted-foreground">PAN:</span> {displayCustomer.pan}</p>
                )}
                {billingAddress && (
                  <p><span className="text-muted-foreground">Billing Address:</span> {billingAddress}</p>
                )}
                {booking.billingType === "LEDGER" && (
                <Link href={`/customers/${booking.customer.id}`} className="text-primary text-sm hover:underline">
                  View customer profile →
                </Link>
                )}
                {booking.billingType === "CASH" && (
                  <p className="text-xs text-muted-foreground">Cash walk-in - no ledger profile</p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Booking Info</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p><span className="text-muted-foreground">Created:</span> {formatDateTime(booking.createdAt)}</p>
                <p><span className="text-muted-foreground">Agent:</span> {booking.assignedAgent?.name || "Unassigned"}</p>
                <p><span className="text-muted-foreground">Confirmed:</span> {booking.confirmedAt ? formatDateTime(booking.confirmedAt) : "-"}</p>
                <p><span className="text-muted-foreground">Supplier Ref:</span> {booking.supplierRef || "-"}</p>
                {booking.internalNotes && (
                  <p className="whitespace-pre-line"><span className="text-muted-foreground">Notes:</span> {booking.internalNotes}</p>
                )}
              </CardContent>
            </Card>
          </div>
          {booking.flightBooking && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader><CardTitle className="text-base">Frequent Flyer</CardTitle></CardHeader>
                <CardContent>
                  <FreqFlyerStatusPanel
                    bookingId={booking.id}
                    passengers={flightPassengers}
                    updatedToAirline={booking.flightBooking.freqFlyerUpdatedToAirline}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-base">Special Assistance</CardTitle></CardHeader>
                <CardContent>
                  <SpecialAssistanceStatusPanel
                    bookingId={booking.id}
                    passengers={flightPassengers}
                    updatedToAirline={booking.flightBooking.specialAssistanceUpdatedToAirline}
                  />
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        <TabsContent value="itinerary">
          {booking.flightBooking && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {isAddonTrip ? "Add-on Service" : "Flight"} - {booking.flightBooking.airline}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {isAddonTrip
                    ? addonTypeLabel(booking.flightBooking.addonType, booking.flightBooking.addonCustomLabel)
                    : buildSectorSummary(
                        booking.flightBooking.segments as unknown as FlightSegment[],
                        booking.flightBooking.tripType
                      )}{" "}
                  • {itineraryBadgeLabel(
                    booking.flightBooking.tripType,
                    booking.flightBooking.segments as unknown as FlightSegment[]
                  )}
                  {booking.flightBooking.checkInAssistance && (
                    <span className="ml-2 inline-flex rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-800 dark:bg-violet-950 dark:text-violet-200">
                      Check-in assistance
                    </span>
                  )}
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                {isAddonTrip ? (
                  <div className="rounded-lg border p-4 space-y-2 text-sm">
                    {addonDetailLines(
                      booking.flightBooking.addonType,
                      booking.flightBooking.addonCustomLabel,
                      booking.flightBooking.addonCustomValue,
                      flightPassengers,
                      booking.flightBooking.segments as unknown as FlightSegment[]
                    ).map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </div>
                ) : (
                <>
                {(booking.flightBooking.segments as unknown as FlightSegment[]).map((seg, i, arr) => (
                  <div key={i} className="space-y-3">
                    <div className="rounded-lg border p-4">
                      <p className="font-medium">
                        {seg.flightNumber}
                        {seg.aircraft ? ` • ${seg.aircraft}` : ""}
                      </p>
                      <p className="mt-2 text-sm">
                        {seg.fromCity} ({seg.fromAirport}) → {seg.toCity} ({seg.toAirport})
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {formatFlightWallClock(seg.departureAt, "display")} - {formatFlightWallClock(seg.arrivalAt, "display")}
                      </p>
                      {(seg.departureTerminal || seg.terminal) && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {seg.departureTerminal && `Dep: ${seg.departureTerminal}`}
                          {seg.departureTerminal && seg.terminal && " • "}
                          {seg.terminal && `Arr: ${seg.terminal}`}
                        </p>
                      )}
                      {(seg.seats || []).length > 0 && (
                        <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                          {(seg.seats || []).map((assignment) => {
                            const pax = flightPassengers[assignment.passengerIndex];
                            const name = pax
                              ? `${pax.title} ${pax.firstName} ${pax.lastName || ""}`.trim()
                              : `Passenger ${assignment.passengerIndex + 1}`;
                            return (
                              <p key={`${i}-${assignment.passengerIndex}`}>
                                Seat {assignment.seat} · {name}
                              </p>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {i < arr.length - 1 &&
                      (booking.flightBooking!.tripType !== "MULTI_CITY" ||
                        !multiCityUsesConnections(arr) ||
                        showsConnectionAfter(booking.flightBooking!.tripType, arr, i)) && (
                      <div className="ml-6 rounded-lg border border-dashed border-amber-300 bg-amber-50/50 px-4 py-3 text-sm dark:border-amber-700 dark:bg-amber-950/20">
                        <p className="font-medium text-amber-900 dark:text-amber-100">
                          {connectionGapTitle(booking.flightBooking!.tripType, i, arr)}
                        </p>
                        <p className="text-muted-foreground">
                          {connectionGapText(seg, arr[i + 1], booking.flightBooking!.tripType, i, arr)}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
                </>
                )}
              </CardContent>
            </Card>
          )}
          {isFlight && !isAddonTrip && (
            <div className="mt-4">
              <BookingFlightTracking
                watches={booking.flightWatches}
                configured={(await getFlightTrackerStatus(brandId)).configured}
              />
            </div>
          )}
          {booking.hotelBooking && (
            <Card>
              <CardHeader><CardTitle className="text-base">{booking.hotelBooking.propertyName}</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>{booking.hotelBooking.propertyAddress}</p>
                {(booking.hotelBooking.city || booking.hotelBooking.country) && (
                  <p>
                    {[booking.hotelBooking.city, booking.hotelBooking.country]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                )}
                {booking.hotelBooking.propertyPhone && (
                  <p>Phone: {booking.hotelBooking.propertyPhone}</p>
                )}
                <p>Check-in: {formatDate(booking.hotelBooking.checkIn)}</p>
                <p>Check-out: {formatDate(booking.hotelBooking.checkOut)}</p>
                <p>Nights: {booking.hotelBooking.nights} • Room: {booking.hotelBooking.roomType}</p>
                {booking.hotelBooking.confirmationNo && <p>Confirmation: {booking.hotelBooking.confirmationNo}</p>}
                <div className="rounded-md border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-900 dark:bg-amber-950/20">
                  <p className="font-medium">
                    Extra Services opted: {booking.hotelBooking.extraServicesOpted ? "Yes" : "No"}
                  </p>
                  {booking.hotelBooking.extraServicesOpted ? (
                    <>
                      {booking.hotelBooking.extraServicesReservationsEmail ? (
                        <p className="mt-1 text-sm">
                          Reservations email:{" "}
                          <span className="font-medium">
                            {booking.hotelBooking.extraServicesReservationsEmail}
                          </span>
                        </p>
                      ) : (
                        <p className="mt-1 text-sm text-amber-700 dark:text-amber-400">
                          Reservations email missing — add it to notify the hotel
                        </p>
                      )}
                      {booking.hotelBooking.extraServicesNotes ? (
                        <p className="mt-1 text-muted-foreground whitespace-pre-wrap">
                          {booking.hotelBooking.extraServicesNotes}
                        </p>
                      ) : null}
                      <p className="mt-1 text-xs text-muted-foreground">
                        Notified to hotel:{" "}
                        {booking.hotelBooking.extraServicesNotifiedToHotel ? "Yes" : "No"}
                        {booking.hotelBooking.extraServicesNotifiedAt
                          ? ` · ${formatDateTime(booking.hotelBooking.extraServicesNotifiedAt)}`
                          : ""}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">Internal only — not on client voucher</p>
                    </>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          )}
          {booking.visaBooking && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {booking.visaBooking.destinationCountry} Visa
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>Type: {booking.visaBooking.visaType}</p>
                <p>Entry: {booking.visaBooking.entryType}</p>
                <p>Processing: {booking.visaBooking.processingType}</p>
                <p>Nationality: {booking.visaBooking.nationality}</p>
                {booking.visaBooking.applicationRef && (
                  <p>Application Ref: {booking.visaBooking.applicationRef}</p>
                )}
                {booking.visaBooking.visaNumber && <p>Visa Number: {booking.visaBooking.visaNumber}</p>}
                {booking.visaBooking.travelFrom && (
                  <p>Travel From: {formatDate(booking.visaBooking.travelFrom)}</p>
                )}
                {booking.visaBooking.travelTo && (
                  <p>Travel To: {formatDate(booking.visaBooking.travelTo)}</p>
                )}
                {booking.visaBooking.appointmentDate && (
                  <p>Appointment: {formatDate(booking.visaBooking.appointmentDate)}</p>
                )}
                {booking.visaBooking.stayDuration && <p>Stay: {booking.visaBooking.stayDuration}</p>}
                {booking.visaBooking.remarks && (
                  <p className="whitespace-pre-wrap text-muted-foreground">{booking.visaBooking.remarks}</p>
                )}
              </CardContent>
            </Card>
          )}
          {booking.visaBooking && (
            <div className="mt-4">
              <VisaCaseTracking
                bookingId={booking.id}
                visa={{
                  trackingEnabled: booking.visaBooking.trackingEnabled,
                  caseStatus: booking.visaBooking.caseStatus,
                  trackingNumber: booking.visaBooking.trackingNumber,
                  trackingUrl: booking.visaBooking.trackingUrl,
                  trackingUpdatedAt: booking.visaBooking.trackingUpdatedAt,
                  trackingHistory: booking.visaBooking.trackingHistory,
                }}
              />
            </div>
          )}
          {booking.activityBooking && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{booking.activityBooking.activityName}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>This is your E-Ticket</p>
                {booking.activityBooking.bookingReference && (
                  <p>Booking Reference: {booking.activityBooking.bookingReference}</p>
                )}
                <p>
                  Guest Name: {[booking.activityBooking.guestTitle, booking.activityBooking.guestName].filter(Boolean).join(" ")}
                </p>
                <p>Travel Date: {formatDate(booking.activityBooking.travelDate)}</p>
                <p>Transfer Type: {booking.activityBooking.transferType}</p>
                {booking.activityBooking.validTill && (
                  <p>Valid Till: {formatDate(booking.activityBooking.validTill)}</p>
                )}
                {booking.activityBooking.duration && (
                  <p>Duration (Approximately): {booking.activityBooking.duration}</p>
                )}
                {booking.activityBooking.timings && <p>Timings: {booking.activityBooking.timings}</p>}
                {booking.activityBooking.venueAddress && (
                  <p className="whitespace-pre-wrap">How to get here: {booking.activityBooking.venueAddress}</p>
                )}
                {activityMapsUrl(booking.activityBooking.venueAddress, booking.activityBooking.mapsUrl) && (
                  <p>
                    <a
                      href={activityMapsUrl(booking.activityBooking.venueAddress, booking.activityBooking.mapsUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline"
                    >
                      Open in Google Maps
                    </a>
                  </p>
                )}
                {booking.activityBooking.terms && (
                  <p className="whitespace-pre-wrap text-muted-foreground">
                    Terms and Conditions for Tickets: {booking.activityBooking.terms}
                  </p>
                )}
              </CardContent>
            </Card>
          )}
          {booking.busBooking && (
            <Card>
              <CardHeader><CardTitle className="text-base">{booking.busBooking.operator}</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>Route: {booking.busBooking.route}</p>
                <p>Boarding: {booking.busBooking.boardingPoint}</p>
                <p>Dropping: {booking.busBooking.droppingPoint}</p>
                <p>Departure: {formatDateTime(booking.busBooking.departureAt)}</p>
                <p>Arrival: {formatDateTime(booking.busBooking.arrivalAt)}</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="passengers">
          <Card>
            <CardContent className="pt-6">
              {booking.flightBooking && (
                <div className="space-y-3">
                  {(booking.flightBooking.passengers as unknown as FlightPassenger[]).map((p, i) => (
                    <div key={i} className="flex items-center justify-between rounded-lg border p-3">
                      <div>
                        <p className="font-medium">{p.title} {p.firstName} {p.lastName}</p>
                        <p className="text-sm text-muted-foreground">{p.gender}</p>
                        {passengerHasFrequentFlyer(p) && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            FF: {p.frequentFlyerAirline || "-"} · {p.frequentFlyerNumber || "-"}
                          </p>
                        )}
                        {passengerNeedsWheelchair(p) && (
                          <p className="mt-1 text-sm text-violet-700 dark:text-violet-300">
                            Wheelchair assistance requested
                          </p>
                        )}
                        {(p.dateOfBirth || p.passportNumber) && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            DOB: {formatPassportDate(p.dateOfBirth)}
                            {p.passportNumber
                              ? ` · Passport: ${p.passportNumber} (${p.passportIssuingCountry || "-"}) · Exp: ${formatPassportDate(p.passportExpiryDate)}`
                              : ""}
                          </p>
                        )}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        Seat: {p.seat || "-"} | Baggage: {p.checkInBaggage || "15 KG"}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {booking.hotelBooking && (
                <div className="space-y-4">
                  <div className="flex gap-4 text-sm">
                    <span>{booking.hotelBooking.adultsCount} Adult{booking.hotelBooking.adultsCount !== 1 ? "s" : ""}</span>
                    {booking.hotelBooking.childrenCount > 0 && (
                      <span>{booking.hotelBooking.childrenCount} Child{booking.hotelBooking.childrenCount !== 1 ? "ren" : ""}</span>
                    )}
                    <span>{booking.hotelBooking.roomsCount} Room{booking.hotelBooking.roomsCount !== 1 ? "s" : ""}</span>
                  </div>
                  {normalizeHotelRooms({
                    rooms: booking.hotelBooking.rooms,
                    roomsCount: booking.hotelBooking.roomsCount,
                    adultsCount: booking.hotelBooking.adultsCount,
                    childrenCount: booking.hotelBooking.childrenCount,
                    guests: booking.hotelBooking.guests,
                  }).map((room) => (
                    <div key={room.roomNumber} className="rounded-lg border p-3">
                      <p className="font-medium">
                        Room {room.roomNumber} · {room.adultsCount} Adult
                        {room.adultsCount !== 1 ? "s" : ""}
                        {room.childrenCount > 0
                          ? `, ${room.childrenCount} Child${room.childrenCount !== 1 ? "ren" : ""}`
                          : ""}
                      </p>
                      <div className="mt-2 space-y-1">
                        {room.guests.filter((g) => g.name?.trim()).length ? (
                          room.guests
                            .filter((g) => g.name?.trim())
                            .map((g, i) => (
                              <p key={i} className="text-sm text-muted-foreground">
                                {g.name}{" "}
                                <span className="capitalize">({g.type})</span>
                              </p>
                            ))
                        ) : (
                          <p className="text-sm text-muted-foreground">No guest names entered</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {booking.visaBooking && (
                <div className="space-y-3">
                  {(booking.visaBooking.applicants as unknown as VisaApplicant[]).map((p, i) => (
                    <div key={i} className="rounded-lg border p-3">
                      <p className="font-medium">
                        {[p.title, p.firstName, p.lastName].filter(Boolean).join(" ")}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Passport: {p.passportNumber || "-"} · DOB: {p.dateOfBirth || "-"} ·{" "}
                        {p.nationality || booking.visaBooking?.nationality}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {booking.activityBooking && (
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">Place Image against the scanner</p>
                  {(booking.activityBooking.tickets as unknown as ActivityTicket[]).map((ticket, i) => (
                    <div key={i} className="rounded-lg border p-3">
                      <p className="font-medium">
                        {ticket.guestName ||
                          [booking.activityBooking?.guestTitle, booking.activityBooking?.guestName]
                            .filter(Boolean)
                            .join(" ")}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Ticket Details · Type: {ticket.type} · Scan Code: {ticket.scanCode || "-"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {booking.busBooking && (
                <div className="space-y-3">
                  {(booking.busBooking.passengers as unknown as BusPassenger[]).map((p, i) => (
                    <div key={i} className="flex justify-between rounded-lg border p-3">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-sm text-muted-foreground">Seat {p.seat}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card>
            <CardContent className="pt-6 space-y-4">
              {booking.flightBooking?.baseFare != null && (
                <div className="rounded-lg border p-4 text-sm space-y-2">
                  <p className="font-medium">
                    Invoice: {booking.flightBooking.invoiceTaxType === "ITC" ? "ITC (B2B)" : "Non-ITC (B2C)"}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {fareLines.length > 0 ? (
                      <div className="sm:col-span-2 space-y-1">
                        <p className="text-muted-foreground">Base Fare (Passenger wise):</p>
                        {fareLines.map((line, idx) => {
                          const type = (line.passenger.paxType || "adult") as "adult" | "child" | "infant";
                          const typeIndex =
                            fareLines
                              .slice(0, idx + 1)
                              .filter((l) => (l.passenger.paxType || "adult") === type).length;
                          return (
                            <p key={`fare-${idx}`}>
                              {passengerFareLabel(line.passenger, typeIndex)}: {formatCurrency(line.amount)}
                            </p>
                          );
                        })}
                        <p className="font-medium pt-1">
                          Total Base Fare: {formatCurrency(Number(booking.flightBooking!.baseFare))}
                        </p>
                      </div>
                    ) : (
                      <p><span className="text-muted-foreground">Base Fare:</span> {formatCurrency(Number(booking.flightBooking.baseFare))}</p>
                    )}
                    <p><span className="text-muted-foreground">Service Charge:</span> {formatCurrency(Number(booking.flightBooking.serviceCharge || 0))}</p>
                    {Number(booking.flightBooking.cgstAmount) > 0 && (
                      <p><span className="text-muted-foreground">CGST ({Number(booking.flightBooking.cgstRate)}%):</span> {formatCurrency(Number(booking.flightBooking.cgstAmount))}</p>
                    )}
                    {Number(booking.flightBooking.sgstAmount) > 0 && (
                      <p><span className="text-muted-foreground">SGST ({Number(booking.flightBooking.sgstRate)}%):</span> {formatCurrency(Number(booking.flightBooking.sgstAmount))}</p>
                    )}
                    {Number(booking.flightBooking.igstAmount) > 0 && (
                      <p><span className="text-muted-foreground">IGST ({Number(booking.flightBooking.igstRate)}%):</span> {formatCurrency(Number(booking.flightBooking.igstAmount))}</p>
                    )}
                    {booking.flightBooking.buyerGstin && (
                      <p className="sm:col-span-2"><span className="text-muted-foreground">Buyer GSTIN:</span> {booking.flightBooking.buyerGstin}</p>
                    )}
                  </div>
                </div>
              )}
              {booking.visaBooking?.baseFare != null && (
                <div className="rounded-lg border p-4 text-sm space-y-2">
                  <p className="font-medium">
                    Invoice: {booking.visaBooking.invoiceTaxType === "ITC" ? "ITC (B2B)" : "Non-ITC (B2C)"}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <p><span className="text-muted-foreground">Visa Charges:</span> {formatCurrency(Number(booking.visaBooking.baseFare))}</p>
                    <p><span className="text-muted-foreground">Service Charge:</span> {formatCurrency(Number(booking.visaBooking.serviceCharge || 0))}</p>
                    {Number(booking.visaBooking.cgstAmount) > 0 && (
                      <p><span className="text-muted-foreground">CGST ({Number(booking.visaBooking.cgstRate)}%):</span> {formatCurrency(Number(booking.visaBooking.cgstAmount))}</p>
                    )}
                    {Number(booking.visaBooking.sgstAmount) > 0 && (
                      <p><span className="text-muted-foreground">SGST ({Number(booking.visaBooking.sgstRate)}%):</span> {formatCurrency(Number(booking.visaBooking.sgstAmount))}</p>
                    )}
                    {Number(booking.visaBooking.igstAmount) > 0 && (
                      <p><span className="text-muted-foreground">IGST ({Number(booking.visaBooking.igstRate)}%):</span> {formatCurrency(Number(booking.visaBooking.igstAmount))}</p>
                    )}
                    {booking.visaBooking.buyerGstin && (
                      <p className="sm:col-span-2"><span className="text-muted-foreground">Buyer GSTIN:</span> {booking.visaBooking.buyerGstin}</p>
                    )}
                  </div>
                </div>
              )}
              {booking.activityBooking?.baseFare != null && (
                <div className="rounded-lg border p-4 text-sm space-y-2">
                  <p className="font-medium">
                    Invoice: {booking.activityBooking.invoiceTaxType === "ITC" ? "ITC (B2B)" : "Non-ITC (B2C)"}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <p><span className="text-muted-foreground">Activity Charges:</span> {formatCurrency(Number(booking.activityBooking.baseFare))}</p>
                    <p><span className="text-muted-foreground">Service Charge:</span> {formatCurrency(Number(booking.activityBooking.serviceCharge || 0))}</p>
                    {Number(booking.activityBooking.cgstAmount) > 0 && (
                      <p><span className="text-muted-foreground">CGST ({Number(booking.activityBooking.cgstRate)}%):</span> {formatCurrency(Number(booking.activityBooking.cgstAmount))}</p>
                    )}
                    {Number(booking.activityBooking.sgstAmount) > 0 && (
                      <p><span className="text-muted-foreground">SGST ({Number(booking.activityBooking.sgstRate)}%):</span> {formatCurrency(Number(booking.activityBooking.sgstAmount))}</p>
                    )}
                    {Number(booking.activityBooking.igstAmount) > 0 && (
                      <p><span className="text-muted-foreground">IGST ({Number(booking.activityBooking.igstRate)}%):</span> {formatCurrency(Number(booking.activityBooking.igstAmount))}</p>
                    )}
                    {booking.activityBooking.buyerGstin && (
                      <p className="sm:col-span-2"><span className="text-muted-foreground">Buyer GSTIN:</span> {booking.activityBooking.buyerGstin}</p>
                    )}
                  </div>
                </div>
              )}
              {booking.hotelBooking?.baseFare != null && (
                <div className="rounded-lg border p-4 text-sm space-y-2">
                  <p className="font-medium">
                    Invoice: {booking.hotelBooking.invoiceTaxType === "ITC" ? "ITC (B2B)" : "Non-ITC (B2C)"}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <p><span className="text-muted-foreground">Hotel Charges:</span> {formatCurrency(Number(booking.hotelBooking.baseFare))}</p>
                    <p><span className="text-muted-foreground">Service Charge:</span> {formatCurrency(Number(booking.hotelBooking.serviceCharge || 0))}</p>
                    {Number(booking.hotelBooking.cgstAmount) > 0 && (
                      <p><span className="text-muted-foreground">CGST ({Number(booking.hotelBooking.cgstRate)}%):</span> {formatCurrency(Number(booking.hotelBooking.cgstAmount))}</p>
                    )}
                    {Number(booking.hotelBooking.sgstAmount) > 0 && (
                      <p><span className="text-muted-foreground">SGST ({Number(booking.hotelBooking.sgstRate)}%):</span> {formatCurrency(Number(booking.hotelBooking.sgstAmount))}</p>
                    )}
                    {Number(booking.hotelBooking.igstAmount) > 0 && (
                      <p><span className="text-muted-foreground">IGST ({Number(booking.hotelBooking.igstRate)}%):</span> {formatCurrency(Number(booking.hotelBooking.igstAmount))}</p>
                    )}
                    {booking.hotelBooking.buyerGstin && (
                      <p className="sm:col-span-2"><span className="text-muted-foreground">Buyer GSTIN:</span> {booking.hotelBooking.buyerGstin}</p>
                    )}
                  </div>
                </div>
              )}
              {booking.payments.length === 0 ? (
                <p className="text-muted-foreground">No payments recorded</p>
              ) : (
                booking.payments.map((p) => (
                  <div key={p.id} className="flex justify-between rounded-lg border p-3">
                    <div>
                      <p className="font-medium">{formatCurrency(p.amount)}</p>
                      <p className="text-sm text-muted-foreground">{p.method} • {p.status}</p>
                    </div>
                    <p className="text-sm text-muted-foreground">{formatDateTime(p.paidAt)}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents">
          <Card>
            <CardContent className="pt-6">
              {booking.documents.length === 0 ? (
                <p className="text-muted-foreground">No documents generated yet. Confirm PNR to generate.</p>
              ) : (
                <div className="space-y-2">
                  {booking.documents.map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between rounded-lg border p-3">
                      <div>
                        <p className="font-medium">{doc.type}</p>
                        <p className="text-sm text-muted-foreground">{doc.fileName}</p>
                      </div>
                      <Button variant="outline" size="sm" asChild>
                        <a href={`/api/documents/${doc.id}`} target="_blank" rel="noopener noreferrer">
                          View PDF
                        </a>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cancellation">
          <Card>
            <CardContent className="pt-6">
              {!booking.cancellation ? (
                <div className="space-y-2 text-sm text-muted-foreground">
                  {booking.cancellationRequests[0] && booking.cancellationRequests[0].stage !== "REJECTED" ? (
                    <div className="space-y-2 text-foreground">
                      <p>
                        Cancellation request{" "}
                        <Link href={`/cancellations/requests/${booking.cancellationRequests[0].id}`} className="text-primary hover:underline">
                          {booking.cancellationRequests[0].reference}
                        </Link>{" "}
                        is in the refund queue.
                      </p>
                      <p className="text-muted-foreground">
                        Stage: {cancellationStageLabel(booking.cancellationRequests[0].stage, booking.cancellationRequests[0].category)}
                      </p>
                    </div>
                  ) : (
                    <>
                      <p>This booking has not been cancelled.</p>
                      {(isFlight || isHotel) && booking.status !== "CANCELLED" && (
                        <p>Use the &quot;Request cancellation&quot; button in the header to add it to the cancellation queue.</p>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-4 text-sm">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="destructive">Cancelled</Badge>
                    <Badge variant={booking.cancellation.category === "B2B" ? "default" : "secondary"}>
                      {booking.cancellation.category}
                    </Badge>
                    {booking.cancellation.refundToCredit && (
                      <Badge variant="outline">Refunded to credit</Badge>
                    )}
                  </div>
                  <p><span className="text-muted-foreground">Reason:</span> {booking.cancellation.reason}</p>
                  <p>
                    <span className="text-muted-foreground">Cancelled:</span>{" "}
                    {formatDateTime(booking.cancellation.cancelledAt)}
                    {booking.cancellation.cancelledBy && ` by ${booking.cancellation.cancelledBy.name}`}
                  </p>
                  {booking.cancellation.category === "B2B" ? (
                    <div className="rounded-lg border p-4 space-y-2">
                      <p className="font-medium">B2B refund breakup</p>
                      <p><span className="text-muted-foreground">Refund from airlines:</span> {formatCurrency(Number(booking.cancellation.airlineRefund || 0))}</p>
                      <p><span className="text-muted-foreground">Supplier taxes & charges:</span> {formatCurrency(Number(booking.cancellation.supplierCharges || 0))}</p>
                      <p><span className="text-muted-foreground">Our taxes & charges:</span> {formatCurrency(Number(booking.cancellation.agencyCharges || 0))}</p>
                      <p className="font-medium pt-1">
                        Net refund: {formatCurrency(computeB2BNetRefund(
                          Number(booking.cancellation.airlineRefund || 0),
                          Number(booking.cancellation.supplierCharges || 0),
                          Number(booking.cancellation.agencyCharges || 0)
                        ))}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-lg border p-4 space-y-2">
                      <p className="font-medium">B2C refund breakup</p>
                      <p><span className="text-muted-foreground">Refund to customer:</span> {formatCurrency(Number(booking.cancellation.customerRefund || 0))}</p>
                      <p><span className="text-muted-foreground">Cancellation fee:</span> {formatCurrency(Number(booking.cancellation.cancellationFee || 0))}</p>
                      <p><span className="text-muted-foreground">Supplier penalty:</span> {formatCurrency(Number(booking.cancellation.supplierPenalty || 0))}</p>
                    </div>
                  )}
                  {booking.cancellation.notes && (
                    <p className="whitespace-pre-line">
                      <span className="text-muted-foreground">Notes:</span> {booking.cancellation.notes}
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity">
          <Card>
            <CardContent className="pt-6">
              <div className="space-y-4">
                {booking.activityLogs.map((log) => (
                  <div key={log.id} className="flex gap-3 border-l-2 border-primary/30 pl-4">
                    <div>
                      <p className="font-medium text-sm">{log.action.replace(/_/g, " ")}</p>
                      <p className="text-xs text-muted-foreground">
                        {log.user?.name || "System"} • {formatDateTime(log.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
                {booking.emailLogs.map((email) => (
                  <div key={email.id} className="flex gap-3 border-l-2 border-emerald-300 pl-4">
                    <div>
                      <p className="font-medium text-sm">Email: {email.template}</p>
                      <p className="text-xs text-muted-foreground">
                        To: {email.to} • {email.status} • {email.sentAt ? formatDateTime(email.sentAt) : "Pending"}
                      </p>
                    </div>
                  </div>
                ))}
                {booking.whatsappLogs.map((wa) => (
                  <div key={wa.id} className="flex gap-3 border-l-2 border-green-400 pl-4">
                    <div className="space-y-2">
                      <p className="font-medium text-sm">WhatsApp: {wa.template}</p>
                      <p className="text-xs text-muted-foreground">
                        To: {wa.to} • {wa.status} • {wa.sentAt ? formatDateTime(wa.sentAt) : "Pending"}
                      </p>
                      {wa.error && <p className="text-xs text-destructive">{wa.error}</p>}
                      {booking.whatsappLogs[0]?.status === "FAILED" &&
                        wa.id === booking.whatsappLogs[0].id &&
                        ["booking_confirmed", "itinerary_voucher", "booking_confirmation"].includes(wa.template) && (
                        <ResendWhatsAppButton bookingId={booking.id} />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
