BEGIN;
SET LOCAL lock_timeout = '10s';

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('RAZORPAY', 'CASHFREE');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('REQUESTED', 'PENDING', 'SUCCEEDED', 'FAILED');

-- AlterEnum
ALTER TYPE "PayoutStatus" ADD VALUE 'REVERSED';

-- AlterEnum
ALTER TYPE "WalletTransactionType" ADD VALUE 'REFUND_HOLD';

-- AlterTable
ALTER TABLE "MentorProfile" ADD COLUMN     "cashfreeBeneficiaryId" TEXT,
ADD COLUMN     "cashfreeBeneficiaryMode" TEXT;

-- AlterTable
ALTER TABLE "MentorWallet" ADD COLUMN     "availableMinor" INTEGER,
ADD COLUMN     "paidMinor" INTEGER,
ADD COLUMN     "pendingMinor" INTEGER,
ADD COLUMN     "refundHoldMinor" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reservedMinor" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "amountMinor" INTEGER,
ADD COLUMN     "checkoutExpiresAt" TIMESTAMP(3),
ADD COLUMN     "checkoutRequestId" TEXT,
ADD COLUMN     "disputed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "earningAvailableMinor" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "earningPendingMinor" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lateCharge" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mentorAmountMinor" INTEGER,
ADD COLUMN     "platformFeeMinor" INTEGER,
ADD COLUMN     "provider" "PaymentProvider" NOT NULL DEFAULT 'RAZORPAY',
ADD COLUMN     "providerMode" TEXT,
ADD COLUMN     "providerOrderId" TEXT,
ADD COLUMN     "providerPaymentId" TEXT,
ADD COLUMN     "refundedMinor" INTEGER,
ADD COLUMN     "releaseAfter" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Payout" ADD COLUMN     "amountMinor" INTEGER,
ADD COLUMN     "cashfreeBeneficiaryId" TEXT,
ADD COLUMN     "cashfreeMode" TEXT,
ADD COLUMN     "cashfreeStatus" TEXT,
ADD COLUMN     "cashfreeTransferId" TEXT,
ADD COLUMN     "providerCheckedAt" TIMESTAMP(3),
ADD COLUMN     "requestKey" TEXT;

-- AlterTable
ALTER TABLE "WalletTransaction" ADD COLUMN     "amountMinor" INTEGER,
ADD COLUMN     "balanceAfterMinor" INTEGER,
ADD COLUMN     "balanceBeforeMinor" INTEGER,
ADD COLUMN     "payoutId" TEXT,
ADD COLUMN     "refundId" TEXT;

-- CreateTable
CREATE TABLE "PaymentRefund" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "providerRefundId" TEXT,
    "amountMinor" INTEGER NOT NULL,
    "mentorDebitMinor" INTEGER NOT NULL,
    "heldMinor" INTEGER NOT NULL,
    "heldAvailableMinor" INTEGER NOT NULL,
    "recoveryMinor" INTEGER NOT NULL DEFAULT 0,
    "reason" TEXT,
    "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
    "providerStatus" TEXT,
    "nextCheckAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentRefund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashfreeEvent" (
    "id" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "orderReference" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextCheckAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashfreeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayoutAllocation" (
    "payoutId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,

    CONSTRAINT "PayoutAllocation_pkey" PRIMARY KEY ("payoutId","paymentId")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaymentRefund_requestKey_key" ON "PaymentRefund"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentRefund_providerRefundId_key" ON "PaymentRefund"("providerRefundId");

-- CreateIndex
CREATE INDEX "PaymentRefund_status_nextCheckAt_idx" ON "PaymentRefund"("status", "nextCheckAt");

-- CreateIndex
CREATE INDEX "PaymentRefund_paymentId_idx" ON "PaymentRefund"("paymentId");

-- CreateIndex
CREATE INDEX "CashfreeEvent_mode_processedAt_nextCheckAt_idx" ON "CashfreeEvent"("mode", "processedAt", "nextCheckAt");

-- CreateIndex
CREATE INDEX "PayoutAllocation_paymentId_idx" ON "PayoutAllocation"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "MentorProfile_cashfreeBeneficiaryId_key" ON "MentorProfile"("cashfreeBeneficiaryId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_providerOrderId_key" ON "Payment"("providerOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_providerPaymentId_key" ON "Payment"("providerPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_checkoutRequestId_key" ON "Payment"("checkoutRequestId");

-- CreateIndex
CREATE INDEX "Payment_provider_providerMode_releaseAfter_idx" ON "Payment"("provider", "providerMode", "releaseAfter");

-- CreateIndex
CREATE UNIQUE INDEX "Payout_requestKey_key" ON "Payout"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "Payout_cashfreeTransferId_key" ON "Payout"("cashfreeTransferId");

-- AddForeignKey
ALTER TABLE "PaymentRefund" ADD CONSTRAINT "PaymentRefund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutAllocation" ADD CONSTRAINT "PayoutAllocation_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "Payout"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutAllocation" ADD CONSTRAINT "PayoutAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Preserve existing wallet history and keep older Razorpay writers compatible
-- during a rolling deployment. New Cashfree writes use integer paise.
UPDATE "MentorWallet"
SET "pendingMinor" = round("pendingBalance"::numeric * 100)::integer,
    "availableMinor" = round("availableBalance"::numeric * 100)::integer,
    "paidMinor" = round("withdrawnBalance"::numeric * 100)::integer;

UPDATE "WalletTransaction"
SET "amountMinor" = round("amount"::numeric * 100)::integer,
    "balanceBeforeMinor" = round("balanceBefore"::numeric * 100)::integer,
    "balanceAfterMinor" = round("balanceAfter"::numeric * 100)::integer;

CREATE FUNCTION peersupport_sync_wallet_paise() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW."pendingMinor" := coalesce(NEW."pendingMinor", round(NEW."pendingBalance"::numeric * 100)::integer);
    NEW."availableMinor" := coalesce(NEW."availableMinor", round(NEW."availableBalance"::numeric * 100)::integer);
    NEW."paidMinor" := coalesce(NEW."paidMinor", round(NEW."withdrawnBalance"::numeric * 100)::integer);
  ELSE
    IF NEW."pendingMinor" IS NOT DISTINCT FROM OLD."pendingMinor" AND NEW."pendingBalance" IS DISTINCT FROM OLD."pendingBalance" THEN
      NEW."pendingMinor" := round(NEW."pendingBalance"::numeric * 100)::integer;
    END IF;
    IF NEW."availableMinor" IS NOT DISTINCT FROM OLD."availableMinor" AND NEW."availableBalance" IS DISTINCT FROM OLD."availableBalance" THEN
      NEW."availableMinor" := round(NEW."availableBalance"::numeric * 100)::integer;
    END IF;
    IF NEW."paidMinor" IS NOT DISTINCT FROM OLD."paidMinor" AND NEW."withdrawnBalance" IS DISTINCT FROM OLD."withdrawnBalance" THEN
      NEW."paidMinor" := round(NEW."withdrawnBalance"::numeric * 100)::integer;
    END IF;
  END IF;
  NEW."pendingBalance" := NEW."pendingMinor" / 100.0;
  NEW."availableBalance" := NEW."availableMinor" / 100.0;
  NEW."withdrawnBalance" := NEW."paidMinor" / 100.0;
  RETURN NEW;
END;
$$;

CREATE TRIGGER peersupport_wallet_paise
BEFORE INSERT OR UPDATE ON "MentorWallet"
FOR EACH ROW EXECUTE FUNCTION peersupport_sync_wallet_paise();

COMMIT;
