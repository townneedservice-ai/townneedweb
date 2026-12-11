-- Additive transport fee and tax configuration. All values are stored in JSON
-- so existing fare and booking records remain unchanged.
CREATE TABLE "TransportFeeTaxConfig" (
    "id" SERIAL NOT NULL,
    "scope" TEXT NOT NULL,
    "cityKey" TEXT,
    "vehicleTypeId" INTEGER,
    "config" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TransportFeeTaxConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TransportFeeTaxConfig_scope_key" ON "TransportFeeTaxConfig"("scope");
CREATE INDEX "TransportFeeTaxConfig_cityKey_vehicleTypeId_idx" ON "TransportFeeTaxConfig"("cityKey", "vehicleTypeId");
