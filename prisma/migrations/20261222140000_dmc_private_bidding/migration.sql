-- Private DMC bidding for sent package proposals.

CREATE TYPE "MarketplaceListingStatus" AS ENUM ('OPEN', 'CLOSED', 'AWARDED');
CREATE TYPE "MarketplaceBidStatus" AS ENUM ('SUBMITTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');

CREATE TABLE "MarketplaceListing" (
    "id" TEXT NOT NULL,
    "publicRef" TEXT NOT NULL,
    "brandId" "CrmBrand" NOT NULL DEFAULT 'BOOK_TO_ROAM',
    "tripPlanId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "destinations" TEXT,
    "countries" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "countryCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "travelDate" TIMESTAMP(3),
    "returnDate" TIMESTAMP(3),
    "adultCount" INTEGER,
    "childCount" INTEGER,
    "infantCount" INTEGER,
    "durationDays" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "requirement" TEXT,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "status" "MarketplaceListingStatus" NOT NULL DEFAULT 'OPEN',
    "closesAt" TIMESTAMP(3),
    "summary" JSONB,
    "awardedBidId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketplaceListing_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MarketplaceInvite" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "dmcProfileId" TEXT,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceInvite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MarketplaceBid" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "inviteId" TEXT,
    "dmcProfileId" TEXT,
    "companyName" TEXT NOT NULL,
    "contactName" TEXT,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "message" TEXT,
    "inclusions" TEXT,
    "status" "MarketplaceBidStatus" NOT NULL DEFAULT 'SUBMITTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketplaceBid_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MarketplaceListing_publicRef_key" ON "MarketplaceListing"("publicRef");
CREATE UNIQUE INDEX "MarketplaceListing_tripPlanId_key" ON "MarketplaceListing"("tripPlanId");
CREATE INDEX "MarketplaceListing_brandId_idx" ON "MarketplaceListing"("brandId");
CREATE INDEX "MarketplaceListing_status_idx" ON "MarketplaceListing"("status");
CREATE INDEX "MarketplaceListing_leadId_idx" ON "MarketplaceListing"("leadId");

CREATE UNIQUE INDEX "MarketplaceInvite_token_key" ON "MarketplaceInvite"("token");
CREATE UNIQUE INDEX "MarketplaceInvite_listingId_email_key" ON "MarketplaceInvite"("listingId", "email");
CREATE INDEX "MarketplaceInvite_dmcProfileId_idx" ON "MarketplaceInvite"("dmcProfileId");

CREATE INDEX "MarketplaceBid_listingId_idx" ON "MarketplaceBid"("listingId");
CREATE INDEX "MarketplaceBid_inviteId_idx" ON "MarketplaceBid"("inviteId");
CREATE INDEX "MarketplaceBid_dmcProfileId_idx" ON "MarketplaceBid"("dmcProfileId");
CREATE INDEX "MarketplaceBid_status_idx" ON "MarketplaceBid"("status");

ALTER TABLE "MarketplaceListing" ADD CONSTRAINT "MarketplaceListing_tripPlanId_fkey" FOREIGN KEY ("tripPlanId") REFERENCES "TripPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MarketplaceListing" ADD CONSTRAINT "MarketplaceListing_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MarketplaceInvite" ADD CONSTRAINT "MarketplaceInvite_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MarketplaceInvite" ADD CONSTRAINT "MarketplaceInvite_dmcProfileId_fkey" FOREIGN KEY ("dmcProfileId") REFERENCES "DmcProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "MarketplaceBid" ADD CONSTRAINT "MarketplaceBid_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MarketplaceBid" ADD CONSTRAINT "MarketplaceBid_inviteId_fkey" FOREIGN KEY ("inviteId") REFERENCES "MarketplaceInvite"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MarketplaceBid" ADD CONSTRAINT "MarketplaceBid_dmcProfileId_fkey" FOREIGN KEY ("dmcProfileId") REFERENCES "DmcProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
