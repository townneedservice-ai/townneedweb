-- Additive migration against the active PascalCase schema baseline.

-- CreateEnum
CREATE TYPE "CatalogBookingType" AS ENUM ('service', 'transport');

-- CreateEnum
CREATE TYPE "TransportVerification" AS ENUM ('pending', 'verified', 'rejected');

-- CreateEnum
CREATE TYPE "TransportTripStatus" AS ENUM ('requested', 'assigned', 'confirmed', 'picked_up', 'completed', 'cancelled');

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "bookingType" "CatalogBookingType" NOT NULL DEFAULT 'service';

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "transportLicence" JSONB,
ADD COLUMN     "transportVerification" "TransportVerification" NOT NULL DEFAULT 'pending';

-- CreateTable
CREATE TABLE "TransportVehicleType" (
    "id" SERIAL NOT NULL,
    "subcategoryId" INTEGER NOT NULL,
    "description" TEXT,
    "image" TEXT,
    "passengerCapacity" INTEGER,
    "loadingCapacityKg" INTEGER,
    "requiresGoods" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TransportVehicleType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportServiceArea" (
    "cityKey" TEXT NOT NULL,
    "boundary" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TransportServiceArea_pkey" PRIMARY KEY ("cityKey")
);

-- CreateTable
CREATE TABLE "TransportCityVehicle" (
    "cityKey" TEXT NOT NULL,
    "vehicleTypeId" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TransportCityVehicle_pkey" PRIMARY KEY ("cityKey","vehicleTypeId")
);

-- CreateTable
CREATE TABLE "TransportFareRule" (
    "cityKey" TEXT NOT NULL,
    "vehicleTypeId" INTEGER NOT NULL,
    "startingMinor" INTEGER NOT NULL,
    "perKmMinor" INTEGER NOT NULL,
    "minimumMinor" INTEGER NOT NULL,
    "helperMinor" INTEGER NOT NULL DEFAULT 0,
    "otherCharges" JSONB NOT NULL DEFAULT '[]',
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "active" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransportFareRule_pkey" PRIMARY KEY ("cityKey","vehicleTypeId")
);

-- CreateTable
CREATE TABLE "TransportVehicle" (
    "id" SERIAL NOT NULL,
    "vendorId" INTEGER NOT NULL,
    "vehicleTypeId" INTEGER NOT NULL,
    "registrationNumber" TEXT NOT NULL,
    "image" TEXT,
    "passengerCapacity" INTEGER,
    "loadingCapacityKg" INTEGER,
    "documents" JSONB,
    "verification" "TransportVerification" NOT NULL DEFAULT 'pending',
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransportVehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportFareQuote" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "cityKey" TEXT NOT NULL,
    "vehicleTypeId" INTEGER NOT NULL,
    "trip" JSONB NOT NULL,
    "fare" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransportFareQuote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportBooking" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "quoteId" TEXT NOT NULL,
    "cityKey" TEXT NOT NULL,
    "vehicleTypeId" INTEGER NOT NULL,
    "trip" JSONB NOT NULL,
    "fare" JSONB NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerMobile" TEXT NOT NULL,
    "status" "TransportTripStatus" NOT NULL DEFAULT 'requested',
    "cashCollectedAt" TIMESTAMP(3),
    "cashCollectedBy" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransportBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportAssignment" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "vendorId" INTEGER NOT NULL,
    "vehicleId" INTEGER NOT NULL,
    "vendorName" TEXT NOT NULL,
    "mobile" TEXT,
    "whatsapp" TEXT,
    "registrationNumber" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "channel" TEXT,
    "releasedAt" TIMESTAMP(3),
    "releaseReason" TEXT,

    CONSTRAINT "TransportAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportReservation" (
    "assignmentId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "vendorId" INTEGER NOT NULL,
    "vehicleId" INTEGER NOT NULL,

    CONSTRAINT "TransportReservation_pkey" PRIMARY KEY ("assignmentId")
);

-- CreateTable
CREATE TABLE "TransportHistory" (
    "id" SERIAL NOT NULL,
    "bookingId" TEXT NOT NULL,
    "fromStatus" "TransportTripStatus",
    "toStatus" "TransportTripStatus" NOT NULL,
    "actor" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransportHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportVerificationCode" (
    "userId" INTEGER NOT NULL,
    "hash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TransportVerificationCode_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "TransportVehicleType_subcategoryId_key" ON "TransportVehicleType"("subcategoryId");

-- CreateIndex
CREATE INDEX "TransportCityVehicle_vehicleTypeId_idx" ON "TransportCityVehicle"("vehicleTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "TransportVehicle_registrationNumber_key" ON "TransportVehicle"("registrationNumber");

-- CreateIndex
CREATE INDEX "TransportVehicle_vendorId_active_verification_idx" ON "TransportVehicle"("vendorId", "active", "verification");

-- CreateIndex
CREATE INDEX "TransportVehicle_vehicleTypeId_idx" ON "TransportVehicle"("vehicleTypeId");

-- CreateIndex
CREATE INDEX "TransportFareQuote_expiresAt_idx" ON "TransportFareQuote"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "TransportBooking_quoteId_key" ON "TransportBooking"("quoteId");

-- CreateIndex
CREATE INDEX "TransportBooking_userId_createdAt_idx" ON "TransportBooking"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "TransportBooking_cityKey_status_createdAt_idx" ON "TransportBooking"("cityKey", "status", "createdAt");

-- CreateIndex
CREATE INDEX "TransportAssignment_bookingId_createdAt_idx" ON "TransportAssignment"("bookingId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TransportReservation_bookingId_key" ON "TransportReservation"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "TransportReservation_vendorId_key" ON "TransportReservation"("vendorId");

-- CreateIndex
CREATE UNIQUE INDEX "TransportReservation_vehicleId_key" ON "TransportReservation"("vehicleId");

-- CreateIndex
CREATE INDEX "TransportHistory_bookingId_id_idx" ON "TransportHistory"("bookingId", "id");

-- AddForeignKey
ALTER TABLE "TransportVehicleType" ADD CONSTRAINT "TransportVehicleType_subcategoryId_fkey" FOREIGN KEY ("subcategoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportServiceArea" ADD CONSTRAINT "TransportServiceArea_cityKey_fkey" FOREIGN KEY ("cityKey") REFERENCES "City"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportCityVehicle" ADD CONSTRAINT "TransportCityVehicle_cityKey_fkey" FOREIGN KEY ("cityKey") REFERENCES "TransportServiceArea"("cityKey") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportCityVehicle" ADD CONSTRAINT "TransportCityVehicle_vehicleTypeId_fkey" FOREIGN KEY ("vehicleTypeId") REFERENCES "TransportVehicleType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportFareRule" ADD CONSTRAINT "TransportFareRule_cityKey_vehicleTypeId_fkey" FOREIGN KEY ("cityKey", "vehicleTypeId") REFERENCES "TransportCityVehicle"("cityKey", "vehicleTypeId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportVehicle" ADD CONSTRAINT "TransportVehicle_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportVehicle" ADD CONSTRAINT "TransportVehicle_vehicleTypeId_fkey" FOREIGN KEY ("vehicleTypeId") REFERENCES "TransportVehicleType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportFareQuote" ADD CONSTRAINT "TransportFareQuote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportBooking" ADD CONSTRAINT "TransportBooking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportBooking" ADD CONSTRAINT "TransportBooking_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "TransportFareQuote"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportAssignment" ADD CONSTRAINT "TransportAssignment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "TransportBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportAssignment" ADD CONSTRAINT "TransportAssignment_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportAssignment" ADD CONSTRAINT "TransportAssignment_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "TransportVehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportReservation" ADD CONSTRAINT "TransportReservation_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "TransportAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportHistory" ADD CONSTRAINT "TransportHistory_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "TransportBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportVerificationCode" ADD CONSTRAINT "TransportVerificationCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

