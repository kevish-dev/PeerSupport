CREATE TABLE "CloudinaryErasure" (
    "id" TEXT NOT NULL,
    "prefixes" TEXT[] NOT NULL,
    "assets" JSONB NOT NULL DEFAULT '[]',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CloudinaryErasure_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CloudinaryErasure_nextAttemptAt_idx" ON "CloudinaryErasure"("nextAttemptAt");
