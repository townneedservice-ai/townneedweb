-- Additive foundation for optional automatic transport assignment.

ALTER TABLE "Vendor"
  ADD COLUMN "baseLocationAddress" TEXT,
  ADD COLUMN "baseLatitude" DOUBLE PRECISION,
  ADD COLUMN "baseLongitude" DOUBLE PRECISION,
  ADD COLUMN "basePlaceId" TEXT,
  ADD COLUMN "baseLocationConfirmed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "baseLocationUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "automaticRideNotifications" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Vendor"
  ADD COLUMN "transportNotificationMethod" TEXT NOT NULL DEFAULT 'telegram';

CREATE TABLE "TransportDriverTelegram" (
  "vendorId" INTEGER NOT NULL,
  "telegramUserId" TEXT NOT NULL,
  "chatId" TEXT NOT NULL,
  "username" TEXT,
  "status" TEXT NOT NULL DEFAULT 'connected',
  "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "disconnectedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "TransportDriverTelegram_pkey" PRIMARY KEY ("vendorId"),
  CONSTRAINT "TransportDriverTelegram_vendorId_fkey"
    FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "TransportTelegramConnectionToken" (
  "id" TEXT NOT NULL,
  "vendorId" INTEGER NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "TransportTelegramConnectionToken_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TransportTelegramConnectionToken_vendorId_fkey"
    FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "TransportAutoAssignmentSetting" (
  "id" TEXT NOT NULL,
  "cityKey" TEXT NOT NULL,
  "vehicleTypeId" INTEGER,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "strategy" TEXT NOT NULL DEFAULT 'nearest',
  "primaryRadiusKm" DOUBLE PRECISION NOT NULL DEFAULT 3,
  "extendedRadiusKm" DOUBLE PRECISION NOT NULL DEFAULT 5,
  "maxAttempts" INTEGER NOT NULL DEFAULT 5,
  "reminderMinutes" INTEGER NOT NULL DEFAULT 5,
  "responseTimeoutMinutes" INTEGER NOT NULL DEFAULT 10,
  "maxBookingWaitMinutes" INTEGER NOT NULL DEFAULT 30,
  "expandRadius" BOOLEAN NOT NULL DEFAULT true,
  "walletValidation" BOOLEAN NOT NULL DEFAULT true,
  "telegramNotification" BOOLEAN NOT NULL DEFAULT true,
  "telegramAdminNotification" BOOLEAN NOT NULL DEFAULT true,
  "manualOverride" BOOLEAN NOT NULL DEFAULT true,
  "automaticReassignment" BOOLEAN NOT NULL DEFAULT true,
  "automaticCancellation" BOOLEAN NOT NULL DEFAULT false,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "TransportAutoAssignmentSetting_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TransportAutoAssignmentSetting_cityKey_fkey"
    FOREIGN KEY ("cityKey") REFERENCES "City"("key") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TransportAutoAssignmentSetting_vehicleTypeId_fkey"
    FOREIGN KEY ("vehicleTypeId") REFERENCES "TransportVehicleType"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "TransportAssignmentAttempt" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "assignmentId" TEXT,
  "vendorId" INTEGER NOT NULL,
  "vehicleId" INTEGER NOT NULL,
  "attemptNumber" INTEGER NOT NULL,
  "assignmentType" TEXT NOT NULL DEFAULT 'automatic',
  "strategy" TEXT,
  "estimatedDistanceKm" DOUBLE PRECISION,
  "status" TEXT NOT NULL DEFAULT 'offered',
  "notificationStatus" TEXT NOT NULL DEFAULT 'pending',
  "notificationSentAt" TIMESTAMP(3),
  "reminderSentAt" TIMESTAMP(3),
  "responseDeadline" TIMESTAMP(3),
  "respondedAt" TIMESTAMP(3),
  "responseReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "TransportAssignmentAttempt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TransportAssignmentAttempt_bookingId_fkey"
    FOREIGN KEY ("bookingId") REFERENCES "TransportBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TransportAssignmentAttempt_assignmentId_fkey"
    FOREIGN KEY ("assignmentId") REFERENCES "TransportAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "TransportAssignmentAttempt_vendorId_fkey"
    FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TransportAssignmentAttempt_vehicleId_fkey"
    FOREIGN KEY ("vehicleId") REFERENCES "TransportVehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "TransportDriverTelegram_telegramUserId_key" ON "TransportDriverTelegram"("telegramUserId");
CREATE UNIQUE INDEX "TransportDriverTelegram_chatId_key" ON "TransportDriverTelegram"("chatId");
CREATE UNIQUE INDEX "TransportTelegramConnectionToken_tokenHash_key" ON "TransportTelegramConnectionToken"("tokenHash");
CREATE INDEX "TransportTelegramConnectionToken_vendorId_expiresAt_idx" ON "TransportTelegramConnectionToken"("vendorId", "expiresAt");
CREATE UNIQUE INDEX "TransportAutoAssignmentSetting_cityKey_vehicleTypeId_key" ON "TransportAutoAssignmentSetting"("cityKey", "vehicleTypeId");
CREATE INDEX "TransportAutoAssignmentSetting_cityKey_enabled_idx" ON "TransportAutoAssignmentSetting"("cityKey", "enabled");
CREATE UNIQUE INDEX "TransportAssignmentAttempt_bookingId_attemptNumber_key" ON "TransportAssignmentAttempt"("bookingId", "attemptNumber");
CREATE INDEX "TransportAssignmentAttempt_status_responseDeadline_idx" ON "TransportAssignmentAttempt"("status", "responseDeadline");
CREATE INDEX "TransportAssignmentAttempt_vendorId_status_idx" ON "TransportAssignmentAttempt"("vendorId", "status");
