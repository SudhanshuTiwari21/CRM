-- AlterTable
ALTER TABLE "AgencySettings" ADD COLUMN "flightByteApiKey" TEXT;

-- AlterTable
ALTER TABLE "FlightWatchBooking" ADD COLUMN "brandId" "CrmBrand" NOT NULL DEFAULT 'BOOK_TO_ROAM';
ALTER TABLE "FlightWatchBooking" ADD COLUMN "bookingId" TEXT;

-- CreateIndex
CREATE INDEX "FlightWatchBooking_brandId_idx" ON "FlightWatchBooking"("brandId");

-- CreateIndex
CREATE INDEX "FlightWatchBooking_bookingId_idx" ON "FlightWatchBooking"("bookingId");

-- AddForeignKey
ALTER TABLE "FlightWatchBooking" ADD CONSTRAINT "FlightWatchBooking_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
