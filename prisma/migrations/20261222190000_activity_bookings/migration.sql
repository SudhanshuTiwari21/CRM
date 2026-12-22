-- AlterEnum
ALTER TYPE "ProductType" ADD VALUE IF NOT EXISTS 'ACTIVITY';

-- CreateTable
CREATE TABLE "ActivityBooking" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "activityName" TEXT NOT NULL,
    "bookingReference" TEXT,
    "guestTitle" TEXT NOT NULL DEFAULT 'Mr',
    "guestName" TEXT NOT NULL,
    "travelDate" TIMESTAMP(3) NOT NULL,
    "transferType" TEXT NOT NULL DEFAULT 'Without Transfers',
    "validTill" TIMESTAMP(3),
    "duration" TEXT,
    "timings" TEXT,
    "venueAddress" TEXT,
    "mapsUrl" TEXT,
    "terms" TEXT,
    "tickets" JSONB NOT NULL,
    "baseFare" DECIMAL(12,2),
    "serviceCharge" DECIMAL(12,2),
    "serviceChargeGstMode" "ServiceChargeGstMode" NOT NULL DEFAULT 'EXTRA',
    "discountAmount" DECIMAL(12,2),
    "invoiceTaxType" "InvoiceTaxType" NOT NULL DEFAULT 'NON_ITC',
    "buyerGstin" TEXT,
    "buyerState" TEXT,
    "buyerStateCode" TEXT,
    "placeOfSupply" TEXT,
    "invoiceNarration" TEXT,
    "msmeNumber" TEXT,
    "hsnSac" TEXT NOT NULL DEFAULT '998554',
    "cgstRate" DECIMAL(5,2),
    "sgstRate" DECIMAL(5,2),
    "igstRate" DECIMAL(5,2),
    "cgstAmount" DECIMAL(12,2),
    "sgstAmount" DECIMAL(12,2),
    "igstAmount" DECIMAL(12,2),

    CONSTRAINT "ActivityBooking_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ActivityBooking_bookingId_key" ON "ActivityBooking"("bookingId");

ALTER TABLE "ActivityBooking" ADD CONSTRAINT "ActivityBooking_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
