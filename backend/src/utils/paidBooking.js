// A checkout hold blocks the slot, but establishes no mentor relationship.
// Keep paid refund history. Late captures are refunded without a session.
export const capturedPayment = {
  lateCharge: false,
  paymentStatus: { in: ['SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
};

export const paidBookingWhere = {
  NOT: { status: 'PAYMENT_PENDING' },
  payment: { is: capturedPayment },
};

// Participant checks still apply. Only the checkout owner can see unpaid holds.
export const visibleBookingWhere = (userId) => ({
  OR: [{ menteeId: userId }, paidBookingWhere],
});
