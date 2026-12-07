BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE "MentorProfile"
  ALTER COLUMN "searchProfileEnabled" SET DEFAULT true;

COMMIT;
