ALTER TABLE "Payout" ADD COLUMN "autoApproved" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "PayoutSettings" (
    "id" INTEGER NOT NULL,
    "autoApprovePayouts" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PayoutSettings_pkey" PRIMARY KEY ("id")
);
