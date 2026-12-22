DO $$ BEGIN
  CREATE TYPE "CancellationRequestStage" AS ENUM (
    'REQUESTED',
    'SUBMITTED',
    'PROCESSING',
    'AIRLINE_REFUND_RECEIVED',
    'CHARGES_APPLIED',
    'REFUND_APPROVED',
    'REFUND_INITIATED',
    'REFUND_COMPLETED',
    'REJECTED'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "CancellationRequest" (
    "id" TEXT NOT NULL,
    "brandId" "CrmBrand" NOT NULL DEFAULT 'BOOK_TO_ROAM',
    "bookingId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "category" "CancellationCategory" NOT NULL,
    "stage" "CancellationRequestStage" NOT NULL DEFAULT 'REQUESTED',
    "reason" TEXT NOT NULL,
    "notes" TEXT,
    "airlineRefund" DECIMAL(12,2),
    "supplierCharges" DECIMAL(12,2),
    "agencyCharges" DECIMAL(12,2),
    "customerRefund" DECIMAL(12,2),
    "cancellationFee" DECIMAL(12,2),
    "supplierPenalty" DECIMAL(12,2),
    "refundToCredit" BOOLEAN NOT NULL DEFAULT false,
    "previousBookingStatus" "BookingStatus" NOT NULL,
    "previousPaymentStatus" "PaymentStatus" NOT NULL,
    "bookingCancelled" BOOLEAN NOT NULL DEFAULT false,
    "requestedById" TEXT,
    "assignedToId" TEXT,
    "stageUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CancellationRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CancellationRequestEvent" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "userId" TEXT,
    "stage" "CancellationRequestStage" NOT NULL,
    "note" TEXT,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CancellationRequestEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CancellationRequest_brandId_reference_key" ON "CancellationRequest"("brandId", "reference");
CREATE INDEX IF NOT EXISTS "CancellationRequest_brandId_stage_stageUpdatedAt_idx" ON "CancellationRequest"("brandId", "stage", "stageUpdatedAt");
CREATE INDEX IF NOT EXISTS "CancellationRequest_bookingId_idx" ON "CancellationRequest"("bookingId");
CREATE INDEX IF NOT EXISTS "CancellationRequestEvent_requestId_createdAt_idx" ON "CancellationRequestEvent"("requestId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "CancellationRequest" ADD CONSTRAINT "CancellationRequest_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "CancellationRequest" ADD CONSTRAINT "CancellationRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "CancellationRequest" ADD CONSTRAINT "CancellationRequest_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "CancellationRequestEvent" ADD CONSTRAINT "CancellationRequestEvent_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "CancellationRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "CancellationRequestEvent" ADD CONSTRAINT "CancellationRequestEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
