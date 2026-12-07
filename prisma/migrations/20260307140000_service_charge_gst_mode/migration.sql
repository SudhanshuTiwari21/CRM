-- CreateEnum
CREATE TYPE "ServiceChargeGstMode" AS ENUM ('EXTRA', 'INCLUSIVE');

-- AlterTable
ALTER TABLE "FlightBooking" ADD COLUMN "serviceChargeGstMode" "ServiceChargeGstMode" NOT NULL DEFAULT 'EXTRA';

-- AlterTable
ALTER TABLE "HotelBooking" ADD COLUMN "serviceChargeGstMode" "ServiceChargeGstMode" NOT NULL DEFAULT 'EXTRA';
