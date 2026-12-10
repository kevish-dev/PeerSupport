BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "Testimonial" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "authorName" TEXT NOT NULL,
  "authorRole" TEXT,
  "authorImageUrl" TEXT,
  "quote" TEXT NOT NULL,
  "rating" INTEGER,
  "isPublished" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

ALTER TABLE "Testimonial"
  ADD COLUMN "sessionType" TEXT,
  ADD COLUMN "bookingId" TEXT,
  ADD COLUMN "publicationConsent" BOOLEAN NOT NULL DEFAULT false,
  ALTER COLUMN "isPublished" SET DEFAULT false,
  ALTER COLUMN "rating" DROP DEFAULT,
  ALTER COLUMN "rating" DROP NOT NULL,
  ADD CONSTRAINT "Testimonial_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS "Testimonial_isPublished_sortOrder_idx" ON "Testimonial"("isPublished", "sortOrder");
CREATE INDEX "Testimonial_bookingId_idx" ON "Testimonial"("bookingId");

COMMIT;
