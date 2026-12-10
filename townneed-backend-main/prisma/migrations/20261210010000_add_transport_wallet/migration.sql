-- Apply against the current active Prisma schema baseline.

-- AlterTable
ALTER TABLE "TransportBooking" ADD COLUMN     "walletAssessment" JSONB;

-- CreateTable
CREATE TABLE "TransportWallet" (
    "vendorId" INTEGER NOT NULL,
    "balanceMinor" INTEGER NOT NULL DEFAULT 0,
    "reservedMinor" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TransportWallet_pkey" PRIMARY KEY ("vendorId")
);

-- CreateTable
CREATE TABLE "TransportWalletSettings" (
    "scope" TEXT NOT NULL,
    "settings" JSONB NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransportWalletSettings_pkey" PRIMARY KEY ("scope")
);

-- CreateTable
CREATE TABLE "TransportWalletHold" (
    "bookingId" TEXT NOT NULL,
    "vendorId" INTEGER NOT NULL,
    "feeMinor" INTEGER NOT NULL,
    "taxMinor" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransportWalletHold_pkey" PRIMARY KEY ("bookingId")
);

-- CreateTable
CREATE TABLE "TransportWalletEntry" (
    "id" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "vendorId" INTEGER NOT NULL,
    "bookingId" TEXT,
    "cityKey" TEXT,
    "vehicleTypeId" INTEGER,
    "kind" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "beforeMinor" INTEGER NOT NULL,
    "afterMinor" INTEGER NOT NULL,
    "reservedMinor" INTEGER NOT NULL,
    "feeRevenueMinor" INTEGER NOT NULL DEFAULT 0,
    "taxMinor" INTEGER NOT NULL DEFAULT 0,
    "reversalOfId" TEXT,
    "paymentMethod" TEXT,
    "paymentReference" TEXT,
    "paymentReceivedAt" TIMESTAMP(3),
    "admin" TEXT NOT NULL,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransportWalletEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportWalletReceipt" (
    "entryId" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,

    CONSTRAINT "TransportWalletReceipt_pkey" PRIMARY KEY ("entryId")
);

-- CreateIndex
CREATE INDEX "TransportWalletHold_vendorId_idx" ON "TransportWalletHold"("vendorId");

-- CreateIndex
CREATE UNIQUE INDEX "TransportWalletEntry_requestKey_key" ON "TransportWalletEntry"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "TransportWalletEntry_reversalOfId_key" ON "TransportWalletEntry"("reversalOfId");

-- CreateIndex
CREATE INDEX "TransportWalletEntry_vendorId_createdAt_idx" ON "TransportWalletEntry"("vendorId", "createdAt");

-- CreateIndex
CREATE INDEX "TransportWalletEntry_kind_createdAt_idx" ON "TransportWalletEntry"("kind", "createdAt");

-- CreateIndex
CREATE INDEX "TransportWalletEntry_bookingId_idx" ON "TransportWalletEntry"("bookingId");

-- AddForeignKey
ALTER TABLE "TransportWallet" ADD CONSTRAINT "TransportWallet_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportWalletHold" ADD CONSTRAINT "TransportWalletHold_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "TransportBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportWalletHold" ADD CONSTRAINT "TransportWalletHold_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "TransportWallet"("vendorId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportWalletEntry" ADD CONSTRAINT "TransportWalletEntry_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "TransportWallet"("vendorId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportWalletEntry" ADD CONSTRAINT "TransportWalletEntry_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "TransportBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportWalletEntry" ADD CONSTRAINT "TransportWalletEntry_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "TransportWalletEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportWalletReceipt" ADD CONSTRAINT "TransportWalletReceipt_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "TransportWalletEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "TransportWallet" ADD CONSTRAINT "TransportWallet_balance_guard"
  CHECK ("balanceMinor" >= 0 AND "reservedMinor" >= 0 AND "reservedMinor" <= "balanceMinor");
ALTER TABLE "TransportWalletHold" ADD CONSTRAINT "TransportWalletHold_positive"
  CHECK ("feeMinor" >= 0 AND "taxMinor" >= 0 AND "feeMinor"::bigint + "taxMinor" > 0);
ALTER TABLE "TransportWalletEntry" ADD CONSTRAINT "TransportWalletEntry_valid_amounts"
  CHECK ("amountMinor" > 0 AND "beforeMinor" >= 0 AND "afterMinor" >= 0
    AND "reservedMinor" >= 0 AND "reservedMinor" <= "afterMinor");

CREATE FUNCTION townneed_reject_wallet_history_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Wallet history is append-only';
END;
$$;
CREATE TRIGGER townneed_wallet_entries_append_only
  BEFORE UPDATE OR DELETE ON "TransportWalletEntry"
  FOR EACH ROW EXECUTE FUNCTION townneed_reject_wallet_history_changes();
CREATE TRIGGER townneed_wallet_receipts_append_only
  BEFORE UPDATE OR DELETE ON "TransportWalletReceipt"
  FOR EACH ROW EXECUTE FUNCTION townneed_reject_wallet_history_changes();

ALTER TABLE "TransportWalletEntry" ADD COLUMN "submissionId" TEXT;
CREATE UNIQUE INDEX "TransportWalletEntry_submissionId_key" ON "TransportWalletEntry"("submissionId");
