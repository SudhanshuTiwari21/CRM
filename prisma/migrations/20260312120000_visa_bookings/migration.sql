-- AlterEnum
ALTER TYPE "ProductType" ADD VALUE IF NOT EXISTS 'VISA';

-- CreateTable
CREATE TABLE "VisaBooking" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "destinationCountry" TEXT NOT NULL,
    "visaType" TEXT NOT NULL DEFAULT 'TOURIST',
    "entryType" TEXT NOT NULL DEFAULT 'SINGLE',
    "processingType" TEXT NOT NULL DEFAULT 'NORMAL',
    "nationality" TEXT NOT NULL DEFAULT 'Indian',
    "applicationRef" TEXT,
    "visaNumber" TEXT,
    "travelFrom" TIMESTAMP(3),
    "travelTo" TIMESTAMP(3),
    "appointmentDate" TIMESTAMP(3),
    "stayDuration" TEXT,
    "remarks" TEXT,
    "applicants" JSONB NOT NULL,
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
    "hsnSac" TEXT NOT NULL DEFAULT '998559',
    "cgstRate" DECIMAL(5,2),
    "sgstRate" DECIMAL(5,2),
    "igstRate" DECIMAL(5,2),
    "cgstAmount" DECIMAL(12,2),
    "sgstAmount" DECIMAL(12,2),
    "igstAmount" DECIMAL(12,2),

    CONSTRAINT "VisaBooking_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VisaBooking_bookingId_key" ON "VisaBooking"("bookingId");

ALTER TABLE "VisaBooking" ADD CONSTRAINT "VisaBooking_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
