import { prisma } from '../../config/database.js';
import { rupees, toMinor } from '../../config/cashfree.js';

export async function financialTransaction(work) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(work, { isolationLevel: 'Serializable', timeout: 10000 });
    } catch (error) {
      const postgresCode = error.meta?.code || error.meta?.driverAdapterError?.cause?.originalCode;
      const retryable = error.code === 'P2034' || ['40001', '40P01'].includes(postgresCode) ||
        (error.code === 'P2010' && /Code: `(?:40001|40P01)`/.test(error.message));
      if (!retryable || attempt === 3) throw error;
    }
  }
}

export async function lockWallet(tx, mentorProfileId) {
  await tx.mentorWallet.upsert({
    where: { mentorProfileId },
    update: {},
    create: { mentorProfileId },
  });
  const [wallet] = await tx.$queryRaw`SELECT * FROM "MentorWallet" WHERE "mentorProfileId" = ${mentorProfileId} FOR UPDATE`;
  return wallet;
}

export async function recordWalletChange(tx, wallet, entry) {
  const { pending = 0, available = 0, paid = 0, reserved = 0, refundHold = 0 } = entry;
  const before = wallet.availableMinor ?? toMinor(wallet.availableBalance);
  const next = {
    pendingMinor: (wallet.pendingMinor ?? toMinor(wallet.pendingBalance)) + pending,
    availableMinor: before + available,
    paidMinor: (wallet.paidMinor ?? toMinor(wallet.withdrawnBalance)) + paid,
    reservedMinor: wallet.reservedMinor + reserved,
    refundHoldMinor: wallet.refundHoldMinor + refundHold,
  };
  if (Object.values(next).some((value) => value < 0)) throw new Error('Invalid wallet balance');
  await tx.mentorWallet.update({ where: { id: wallet.id }, data: next });
  await tx.walletTransaction.create({
    data: {
      walletId: wallet.id,
      bookingId: entry.bookingId,
      payoutId: entry.payoutId,
      refundId: entry.refundId,
      type: entry.type,
      idempotencyKey: entry.key,
      amount: rupees(entry.amount),
      amountMinor: entry.amount,
      balanceBefore: rupees(before),
      balanceAfter: rupees(next.availableMinor),
      balanceBeforeMinor: before,
      balanceAfterMinor: next.availableMinor,
      description: entry.description,
    },
  });
}
