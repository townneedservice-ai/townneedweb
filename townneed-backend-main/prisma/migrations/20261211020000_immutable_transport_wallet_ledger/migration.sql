-- Transport wallet ledger is append-only. Corrections must use the existing
-- reversal/refund APIs, which create a new auditable entry.
CREATE OR REPLACE FUNCTION townneed_prevent_transport_wallet_entry_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Transport wallet ledger entries are immutable';
END;
$$;

DROP TRIGGER IF EXISTS transport_wallet_entry_immutable ON "TransportWalletEntry";

CREATE TRIGGER transport_wallet_entry_immutable
BEFORE UPDATE OR DELETE ON "TransportWalletEntry"
FOR EACH ROW
EXECUTE FUNCTION townneed_prevent_transport_wallet_entry_mutation();
