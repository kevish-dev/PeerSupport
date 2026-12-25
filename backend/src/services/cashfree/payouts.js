import { randomUUID } from 'node:crypto';
import { prisma } from '../../config/database.js';
import { cashfreeMode, cashfreeRequest, requireCashfree, rupees, serviceError, toMinor } from '../../config/cashfree.js';
import { assertCheckoutAvailable } from '../MaintenanceService.js';
import { getPayoutSettings } from '../PayoutSettingsService.js';
import { financialTransaction, lockWallet, recordWalletChange } from './ledger.js';
import { eligibleEarnings } from './earnings.js';

export async function linkCashfreeBeneficiary(mentorProfileId, value) {
  requireCashfree('payout');
  await assertCheckoutAvailable();
  const beneficiaryId = typeof value === 'string' ? value.trim() : '';
  if (!/^[a-zA-Z0-9_-]{1,60}$/.test(beneficiaryId)) throw serviceError(400, 'Enter a valid Cashfree beneficiary ID');
  const beneficiary = await cashfreeRequest('payout', '/payout/beneficiary?beneficiary_id=' + encodeURIComponent(beneficiaryId));
  if (beneficiary.beneficiary_id !== beneficiaryId || beneficiary.beneficiary_status !== 'VERIFIED') {
    throw serviceError(400, 'The beneficiary must be verified in Cashfree Payouts');
  }
  try {
    return await financialTransaction(async (tx) => {
      const profile = await tx.mentorProfile.findUnique({ where: { id: mentorProfileId } });
      if (!profile) throw serviceError(404, 'Mentor profile not found');
      if (await tx.payout.count({ where: { mentorProfileId, status: { in: ['REQUESTED', 'APPROVED', 'PROCESSING'] } } })) {
        throw serviceError(409, 'Resolve the active withdrawal before changing the beneficiary');
      }
      return tx.mentorProfile.update({
        where: { id: mentorProfileId },
        data: { cashfreeBeneficiaryId: beneficiaryId, cashfreeBeneficiaryMode: cashfreeMode() },
        select: { id: true, cashfreeBeneficiaryId: true, cashfreeBeneficiaryMode: true },
      });
    });
  } catch (error) {
    if (error.code === 'P2002') throw serviceError(409, 'That beneficiary is linked to another mentor');
    throw error;
  }
}

export async function reserveCashfreePayout(userId, { amount, requestId } = {}) {
  requireCashfree('payout');
  await assertCheckoutAvailable();
  const amountMinor = toMinor(amount);
  if (typeof amount !== 'number' || rupees(amountMinor) !== amount ||
      !Number.isSafeInteger(amountMinor) || amountMinor < 100 || amountMinor > 2147483647) {
    throw serviceError(400, 'Enter an amount of at least ₹1 with at most two decimal places');
  }
  if (requestId !== undefined && !/^[0-9a-f-]{36}$/i.test(requestId)) {
    throw serviceError(400, 'Invalid withdrawal request ID');
  }
  const mode = cashfreeMode();
  const key = requestId ? userId + ':' + requestId : randomUUID();
  return financialTransaction(async (tx) => {
    const profile = await tx.mentorProfile.findUnique({ where: { userId } });
    if (!profile) throw serviceError(404, 'Mentor profile not found');
    const wallet = await lockWallet(tx, profile.id);
    const duplicate = await tx.payout.findUnique({ where: { requestKey: key } });
    if (duplicate) {
      if (duplicate.cashfreeMode !== mode || duplicate.amountMinor !== amountMinor) throw serviceError(409, 'This withdrawal request already has a different amount');
      return duplicate;
    }
    if (profile.approvalStatus !== 'APPROVED' || !profile.isVerified ||
        profile.cashfreeBeneficiaryMode !== mode || !profile.cashfreeBeneficiaryId) {
      throw serviceError(409, 'Contact support to link a verified payout account');
    }
    if (await tx.payout.count({ where: { mentorProfileId: profile.id, OR: [{ cashfreeMode: mode }, { cashfreeMode: null }], status: { in: ['REQUESTED', 'APPROVED', 'PROCESSING'] } } })) {
      throw serviceError(409, 'You already have a withdrawal in progress');
    }

    const earnings = await tx.payment.findMany({
      where: {
        ...eligibleEarnings(profile.id), earningAvailableMinor: { gt: 0 },
      },
      orderBy: [{ paidAt: 'asc' }, { id: 'asc' }],
    });
    let remaining = amountMinor;
    const allocations = [];
    for (const earning of earnings) {
      if (remaining === 0) break;
      const used = Math.min(remaining, earning.earningAvailableMinor);
      allocations.push({ paymentId: earning.id, amountMinor: used });
      remaining -= used;
    }
    if (remaining > 0 || (wallet.availableMinor ?? toMinor(wallet.availableBalance)) < amountMinor) {
      throw serviceError(400, 'Insufficient eligible Cashfree earnings for this withdrawal');
    }
    const { autoApprovePayouts } = await getPayoutSettings(tx);
    const id = randomUUID();
    const payout = await tx.payout.create({
      data: {
        id, mentorProfileId: profile.id, amount, netAmount: amount, amountMinor, requestKey: key,
        cashfreeMode: mode, cashfreeTransferId: 'ps' + id.replaceAll('-', ''),
        cashfreeBeneficiaryId: profile.cashfreeBeneficiaryId,
        ...(autoApprovePayouts && { status: 'APPROVED', autoApproved: true, approvedAt: new Date() }),
        allocations: { create: allocations },
      },
    });
    for (const allocation of allocations) {
      await tx.payment.update({
        where: { id: allocation.paymentId },
        data: { earningAvailableMinor: { decrement: allocation.amountMinor } },
      });
    }
    await recordWalletChange(tx, wallet, {
      payoutId: id, type: 'PAYOUT', key: 'cashfree:payout-reserved:' + id,
      available: -amountMinor, reserved: amountMinor, amount: -amountMinor, description: 'Cashfree withdrawal reserved',
    });
    return payout;
  });
}

export async function rejectCashfreePayout(id, reason) {
  return financialTransaction(async (tx) => {
    const payout = await tx.payout.findUnique({ where: { id }, include: { allocations: true } });
    if (!payout || !['REQUESTED', 'APPROVED'].includes(payout.status)) {
      throw serviceError(409, 'Cashfree must confirm the status of a submitted withdrawal');
    }
    return applyPayoutState(tx, payout, 'FAILED', { failedReason: reason || 'Rejected before submission' });
  });
}

export async function processCashfreePayout(payout, allowSubmit, checkedAt = new Date()) {
  const claimed = await prisma.payout.updateMany({
    where: { id: payout.id, status: payout.status, providerCheckedAt: payout.providerCheckedAt },
    data: { providerCheckedAt: checkedAt },
  });
  if (claimed.count) await reconcilePayout(payout, allowSubmit);
}

export async function reconcilePayout(payout, allowSubmit) {
  if (payout.cashfreeMode !== cashfreeMode() || !['APPROVED', 'PROCESSING', 'COMPLETED'].includes(payout.status)) return;
  const id = payout.cashfreeTransferId;
  const path = '/payout/transfers';
  let result;
  try {
    result = await cashfreeRequest('payout', path + '?transfer_id=' + encodeURIComponent(id));
  } catch (error) {
    if (error.providerHttpStatus !== 404 || !allowSubmit || payout.status === 'COMPLETED') throw error;
    await assertCheckoutAvailable();
    const claimed = await financialTransaction(async (tx) => {
      const current = await tx.payout.findUnique({
        where: { id: payout.id },
        include: { allocations: true, mentorProfile: { include: { user: true } } },
      });
      const profile = current?.mentorProfile;
      if (!current || !['APPROVED', 'PROCESSING'].includes(current.status) ||
          profile.approvalStatus !== 'APPROVED' || !profile.isVerified || !profile.user.isActive || profile.user.deletedAt ||
          profile.cashfreeBeneficiaryId !== payout.cashfreeBeneficiaryId || profile.cashfreeBeneficiaryMode !== payout.cashfreeMode ||
          current.amountMinor !== payout.amountMinor || current.cashfreeMode !== payout.cashfreeMode ||
          !current.allocations.length || current.allocations.some((a) => a.amountMinor <= 0) ||
          current.allocations.reduce((sum, a) => sum + a.amountMinor, 0) !== current.amountMinor) return false;
      const eligibleCount = await tx.payoutAllocation.count({
        where: { payoutId: payout.id, payment: eligibleEarnings(profile.id) },
      });
      if (eligibleCount !== current.allocations.length) return false;
      await tx.payout.update({ where: { id: current.id }, data: { status: 'PROCESSING' } });
      return true;
    });
    if (!claimed) return;
    result = await cashfreeRequest('payout', path, {
      method: 'POST',
      body: {
        transfer_id: id, transfer_amount: rupees(payout.amountMinor),
        beneficiary_details: { beneficiary_id: payout.cashfreeBeneficiaryId },
        ...(process.env.CASHFREE_PAYOUT_FUNDSOURCE_ID && { fundsource_id: process.env.CASHFREE_PAYOUT_FUNDSOURCE_ID }),
      },
    });
  }

  if (result.transfer_id !== id || toMinor(result.transfer_amount) !== payout.amountMinor ||
      result.beneficiary_details?.beneficiary_id !== payout.cashfreeBeneficiaryId) {
    await prisma.payout.updateMany({
      where: { id: payout.id, status: { in: ['APPROVED', 'PROCESSING', 'COMPLETED'] } },
      data: { cashfreeStatus: 'DETAILS_MISMATCH' },
    });
    throw serviceError(502, 'Cashfree transfer details did not match the withdrawal');
  }
  let status = 'PROCESSING';
  if (result.status === 'SUCCESS' && result.status_code === 'COMPLETED') status = 'COMPLETED';
  if (['FAILED', 'REJECTED', 'MANUALLY_REJECTED'].includes(result.status)) status = 'FAILED';
  if (result.status === 'REVERSED') status = 'REVERSED';

  await financialTransaction(async (tx) => {
    const current = await tx.payout.findUnique({ where: { id: payout.id }, include: { allocations: true } });
    if (!current || !['APPROVED', 'PROCESSING', 'COMPLETED'].includes(current.status) ||
        (current.status === 'COMPLETED' && status !== 'REVERSED')) return;
    return applyPayoutState(tx, current, status, {
      cashfreeStatus: result.status_code || result.status,
      transactionRef: result.transfer_utr || (result.cf_transfer_id && String(result.cf_transfer_id)) || undefined,
      payoutMethod: result.transfer_mode,
      ...(status === 'FAILED' && { failedReason: result.status_code || result.status }),
    });
  });
}

async function applyPayoutState(tx, payout, status, fields) {
  const updated = await tx.payout.update({
    where: { id: payout.id },
    data: { ...fields, status, ...(status !== 'PROCESSING' && { processedAt: new Date() }) },
  });
  if (status === 'PROCESSING') return updated;

  const amount = payout.amountMinor;
  const restore = status === 'FAILED' || status === 'REVERSED';
  if (restore) {
    for (const allocation of payout.allocations) {
      await tx.payment.update({
        where: { id: allocation.paymentId },
        data: { earningAvailableMinor: { increment: allocation.amountMinor } },
      });
    }
  }
  const wasPaid = payout.status === 'COMPLETED';
  const wallet = await lockWallet(tx, payout.mentorProfileId);
  await recordWalletChange(tx, wallet, {
    payoutId: payout.id, type: 'PAYOUT', key: 'cashfree:payout:' + payout.id + ':' + status,
    available: restore ? amount : 0, reserved: wasPaid ? 0 : -amount,
    paid: restore ? (wasPaid ? -amount : 0) : amount,
    amount: restore ? amount : 0,
    description: restore ? 'Cashfree withdrawal returned to wallet' : 'Cashfree withdrawal credited to beneficiary',
  });
  return updated;
}
