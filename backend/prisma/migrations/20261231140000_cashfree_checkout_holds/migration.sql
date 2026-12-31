BEGIN;

ALTER TABLE "Payment" ALTER COLUMN "bookingId" DROP NOT NULL;

CREATE TABLE "CheckoutHold" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "paymentId" TEXT NOT NULL UNIQUE REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "menteeId" TEXT NOT NULL,
    "mentorProfileId" TEXT NOT NULL,
    "mentorServiceId" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "details" JSONB
);
CREATE INDEX "CheckoutHold_mentorProfileId_startTime_endTime_idx"
    ON "CheckoutHold"("mentorProfileId", "startTime", "endTime");
CREATE INDEX "CheckoutHold_menteeId_idx" ON "CheckoutHold"("menteeId");

-- Preserve the provider order, payment ID and existing return URL. Move only
-- unfulfilled orders with no session history. Never match by person or price.
INSERT INTO "CheckoutHold" ("id", "paymentId", "menteeId", "mentorProfileId", "mentorServiceId",
                            "startTime", "endTime", "details")
SELECT b.id, p.id, b."menteeId", b."mentorProfileId", b."mentorServiceId", b."startTime", b."endTime",
       CASE WHEN b.status = 'PAYMENT_PENDING' AND p."paymentStatus" = 'PENDING'
                  AND p."checkoutExpiresAt" > (now() AT TIME ZONE 'UTC')
            THEN jsonb_strip_nulls(jsonb_build_object(
              'menteePhone', b."menteePhone", 'menteeEmail', b."menteeEmail",
              'purposeOfCall', b."purposeOfCall", 'notes', b.notes,
              'discussionTopic', b."discussionTopic", 'specificQuestions', b."specificQuestions",
              'sharedFeedbackBookingId', b."sharedFeedbackBookingId",
              'sharedDocumentIds', (SELECT jsonb_agg(d."documentId") FROM "BookingSharedDocument" d
                                    WHERE d."bookingId" = b.id)
            )) END
FROM "Booking" b JOIN "Payment" p ON p."bookingId" = b.id
WHERE p.provider = 'CASHFREE' AND p."paymentStatus" IN ('PENDING', 'FAILED')
  AND p."providerPaymentId" IS NULL AND p."paidAt" IS NULL
  AND b.status IN ('PAYMENT_PENDING', 'CANCELLED_BY_MENTEE', 'CANCELLED_BY_MENTOR')
  AND b."meetingLink" IS NULL AND b."parentBookingId" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "Booking" c WHERE c."parentBookingId" = b.id)
  AND NOT EXISTS (SELECT 1 FROM "SessionAttendance" a WHERE a."bookingId" = b.id)
  AND NOT EXISTS (SELECT 1 FROM "SessionFeedback" f WHERE f."bookingId" = b.id)
  AND NOT EXISTS (SELECT 1 FROM "Review" r WHERE r."bookingId" = b.id)
  AND NOT EXISTS (SELECT 1 FROM "Testimonial" t WHERE t."bookingId" = b.id);

UPDATE "Payment" p SET "bookingId" = NULL,
  "paymentStatus" = CASE WHEN h.details IS NULL THEN 'FAILED'::"PaymentStatus" ELSE p."paymentStatus" END
FROM "CheckoutHold" h WHERE p.id = h."paymentId" AND p."bookingId" = h.id;

DELETE FROM "Booking" b USING "CheckoutHold" h WHERE b.id = h.id;
COMMIT;
