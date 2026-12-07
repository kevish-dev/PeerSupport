BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE "MentorProfile"
  ADD COLUMN "searchProfileEnabled" BOOLEAN NOT NULL DEFAULT false;

COMMIT;
