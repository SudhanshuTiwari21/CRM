-- CreateTable
CREATE TABLE "CrmRole" (
    "id" TEXT NOT NULL,
    "brandId" "CrmBrand" NOT NULL DEFAULT 'BOOK_TO_ROAM',
    "name" TEXT NOT NULL,
    "description" TEXT,
    "permissions" JSONB NOT NULL,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "systemKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmRole_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "User" ADD COLUMN "roleId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "CrmRole_brandId_name_key" ON "CrmRole"("brandId", "name");

-- CreateIndex
CREATE INDEX "CrmRole_brandId_idx" ON "CrmRole"("brandId");

-- CreateIndex
CREATE INDEX "User_roleId_idx" ON "User"("roleId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "CrmRole"("id") ON DELETE SET NULL ON UPDATE CASCADE;
