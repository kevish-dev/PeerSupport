BEGIN;

ALTER TABLE "PaymentRefund"
    DROP CONSTRAINT "PaymentRefund_paymentId_fkey",
    ADD CONSTRAINT "PaymentRefund_paymentId_fkey"
      FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayoutAllocation"
    DROP CONSTRAINT "PayoutAllocation_payoutId_fkey",
    DROP CONSTRAINT "PayoutAllocation_paymentId_fkey",
    ADD CONSTRAINT "PayoutAllocation_payoutId_fkey"
      FOREIGN KEY ("payoutId") REFERENCES "Payout"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "PayoutAllocation_paymentId_fkey"
      FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MentorVerificationCall"
    DROP CONSTRAINT "MentorVerificationCall_scheduledById_fkey",
    ADD CONSTRAINT "MentorVerificationCall_scheduledById_fkey"
      FOREIGN KEY ("scheduledById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BlogPost"
    DROP CONSTRAINT "BlogPost_authorId_fkey",
    ADD CONSTRAINT "BlogPost_authorId_fkey"
      FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Testimonial"
    DROP CONSTRAINT "Testimonial_bookingId_fkey",
    ADD CONSTRAINT "Testimonial_bookingId_fkey"
      FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
