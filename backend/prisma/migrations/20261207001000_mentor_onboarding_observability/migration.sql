ALTER TABLE "MentorProfile" ADD COLUMN "onboardingSubmittedAt" TIMESTAMP(3);

CREATE TABLE "MentorOnboardingEvent" (
    "id" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "distinctId" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "properties" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "deliveredAt" TIMESTAMP(3),
    CONSTRAINT "MentorOnboardingEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MentorOnboardingEvent_eventKey_key" ON "MentorOnboardingEvent"("eventKey");
CREATE INDEX "MentorOnboardingEvent_deliveredAt_nextAttemptAt_idx" ON "MentorOnboardingEvent"("deliveredAt", "nextAttemptAt");
