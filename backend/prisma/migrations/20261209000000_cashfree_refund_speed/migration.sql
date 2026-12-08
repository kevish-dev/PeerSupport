BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TYPE "RefundSpeed" AS ENUM ('STANDARD', 'INSTANT');

ALTER TABLE "PaymentRefund"
  ADD COLUMN "requestedSpeed" "RefundSpeed",
  ADD COLUMN "acceptedSpeed" "RefundSpeed",
  ADD COLUMN "processedSpeed" "RefundSpeed";

COMMIT;
