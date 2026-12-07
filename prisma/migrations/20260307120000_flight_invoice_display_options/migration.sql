-- Invoice display options: optional journey date/timing, combine passenger lines
-- Existing bookings keep date/timing visible (DEFAULT true); new bookings opt in via form.
ALTER TABLE "FlightBooking" ADD COLUMN "showTravelDate" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "FlightBooking" ADD COLUMN "showJourneyTiming" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "FlightBooking" ADD COLUMN "combineInvoicePassengers" BOOLEAN NOT NULL DEFAULT false;
