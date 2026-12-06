BEGIN;
SET LOCAL lock_timeout = '5s';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "autoApproveMentorProfile" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "MentorVerificationSettings" (
    "id" INTEGER NOT NULL,
    "autoApproveNewMentors" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "MentorVerificationSettings_pkey" PRIMARY KEY ("id")
);

COMMIT;
