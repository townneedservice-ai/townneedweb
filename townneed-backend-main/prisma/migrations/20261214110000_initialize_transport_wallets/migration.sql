-- Give every existing transport driver a wallet record without changing balances.
INSERT INTO "TransportWallet" ("vendorId", "balanceMinor", "reservedMinor", "active", "version")
SELECT v."id", 0, 0, true, 0
FROM "Vendor" v
WHERE EXISTS (SELECT 1 FROM "TransportVehicle" tv WHERE tv."vendorId" = v."id")
  AND NOT EXISTS (SELECT 1 FROM "TransportWallet" tw WHERE tw."vendorId" = v."id");
