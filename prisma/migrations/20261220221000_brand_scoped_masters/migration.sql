-- Each agency keeps its own hotel, airline, passenger, and MSME records.
-- Existing shared rows stay on Book to Roam and are copied to TechRecoil.

ALTER TABLE "AgencySettings" ADD COLUMN "smtpPass" TEXT;

ALTER TABLE "HotelProfile" ADD COLUMN "brandId" "CrmBrand" NOT NULL DEFAULT 'BOOK_TO_ROAM';
ALTER TABLE "AirlineProfile" ADD COLUMN "brandId" "CrmBrand" NOT NULL DEFAULT 'BOOK_TO_ROAM';
ALTER TABLE "SavedPassenger" ADD COLUMN "brandId" "CrmBrand" NOT NULL DEFAULT 'BOOK_TO_ROAM';
ALTER TABLE "AgencyMsme" ADD COLUMN "brandId" "CrmBrand" NOT NULL DEFAULT 'BOOK_TO_ROAM';

UPDATE "SavedPassenger" AS passenger
SET "brandId" = owner."brandId"
FROM "User" AS owner
WHERE passenger."createdById" = owner."id";

DROP INDEX "HotelProfile_name_key";
DROP INDEX "AirlineProfile_name_key";
DROP INDEX "AgencyMsme_number_key";

INSERT INTO "HotelProfile" (
  "id", "brandId", "name", "address", "city", "country", "phone", "email", "emails",
  "checkInTime", "checkOutTime", "createdAt", "updatedAt"
)
SELECT
  'tr' || "id", 'TECHRECOIL', "name", "address", "city", "country", "phone", "email", "emails",
  "checkInTime", "checkOutTime", "createdAt", "updatedAt"
FROM "HotelProfile"
WHERE "brandId" = 'BOOK_TO_ROAM';

UPDATE "HotelBooking" AS hotel_booking
SET "hotelProfileId" = 'tr' || hotel_booking."hotelProfileId"
FROM "Booking" AS booking
WHERE hotel_booking."bookingId" = booking."id"
  AND booking."brandId" = 'TECHRECOIL'
  AND hotel_booking."hotelProfileId" IS NOT NULL;

INSERT INTO "AirlineProfile" (
  "id", "brandId", "name", "iataCode", "logoUrl", "createdAt", "updatedAt"
)
SELECT
  'tr' || "id", 'TECHRECOIL', "name", "iataCode", "logoUrl", "createdAt", "updatedAt"
FROM "AirlineProfile"
WHERE "brandId" = 'BOOK_TO_ROAM';

INSERT INTO "AgencyMsme" (
  "id", "brandId", "label", "number", "isDefault", "createdAt", "updatedAt"
)
SELECT
  'tr' || "id", 'TECHRECOIL', "label", "number", "isDefault", "createdAt", "updatedAt"
FROM "AgencyMsme"
WHERE "brandId" = 'BOOK_TO_ROAM';

INSERT INTO "SavedPassenger" (
  "id", "brandId", "title", "firstName", "lastName", "gender", "paxType", "seat", "meal",
  "handBaggage", "checkInBaggage", "baggagePreset", "cabinBaggagePreset",
  "frequentFlyerAirline", "frequentFlyerNumber", "wheelchairAssistance",
  "dateOfBirth", "passportNumber", "passportIssuingCountry", "passportIssueDate", "passportExpiryDate",
  "createdById", "createdAt", "updatedAt"
)
SELECT
  'tr' || passenger."id", 'TECHRECOIL', passenger."title", passenger."firstName", passenger."lastName",
  passenger."gender", passenger."paxType", passenger."seat", passenger."meal",
  passenger."handBaggage", passenger."checkInBaggage", passenger."baggagePreset", passenger."cabinBaggagePreset",
  passenger."frequentFlyerAirline", passenger."frequentFlyerNumber", passenger."wheelchairAssistance",
  passenger."dateOfBirth", passenger."passportNumber", passenger."passportIssuingCountry",
  passenger."passportIssueDate", passenger."passportExpiryDate",
  NULL, passenger."createdAt", passenger."updatedAt"
FROM "SavedPassenger" AS passenger
WHERE passenger."brandId" = 'BOOK_TO_ROAM'
  AND passenger."createdById" IS NULL;

CREATE UNIQUE INDEX "HotelProfile_brandId_name_key" ON "HotelProfile"("brandId", "name");
CREATE INDEX "HotelProfile_brandId_idx" ON "HotelProfile"("brandId");
CREATE UNIQUE INDEX "AirlineProfile_brandId_name_key" ON "AirlineProfile"("brandId", "name");
CREATE INDEX "AirlineProfile_brandId_idx" ON "AirlineProfile"("brandId");
CREATE UNIQUE INDEX "AgencyMsme_brandId_number_key" ON "AgencyMsme"("brandId", "number");
CREATE INDEX "AgencyMsme_brandId_idx" ON "AgencyMsme"("brandId");
CREATE INDEX "SavedPassenger_brandId_idx" ON "SavedPassenger"("brandId");
