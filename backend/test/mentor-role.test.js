import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getRoleProfileState } from '../src/utils/mentorApproval.js';

test('session profile fields follow the current account role', () => {
  const profiles = {
    mentorProfile: { id: 'mentor', approvalStatus: 'APPROVED', isVerified: true },
    menteeProfile: { id: 'mentee' },
  };
  for (const role of ['SUPER_ADMIN', 'ADMIN', 'SUPPORT', 'MENTEE']) {
    assert.deepEqual(getRoleProfileState({ role, ...profiles }), {
      mentorProfileId: null, mentorApprovalStatus: null, mentorIsVerified: false,
      menteeProfileId: role === 'MENTEE' ? 'mentee' : null,
    });
  }
  assert.equal(getRoleProfileState({ role: 'MENTOR', autoApproveMentorProfile: true }).mentorApprovalStatus, 'APPROVED');
  assert.equal(getRoleProfileState({ role: 'MENTOR', ...profiles }).mentorIsVerified, true);
});

test('changing a pending mentor’s role removes the application from every review queue', {
  skip: !process.env.MENTOR_TEST_DATABASE_URL,
}, async (t) => {
  const url = new URL(process.env.MENTOR_TEST_DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname) && /^\/ps_payment_test\d*$/.test(url.pathname));
  process.env.DATABASE_URL = url.href;
  process.env.INDEXNOW_KEY = '';
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Unexpected external request during a role change');
  });
  const { prisma } = await import('../src/config/database.js');
  t.after(() => prisma.$disconnect());
  const { default: users } = await import('../src/services/AdminUserService.js');
  const { default: mentors } = await import('../src/services/AdminMentorService.js');
  const { default: applications } = await import('../src/services/MentorProfileService.js');
  const { default: dashboard } = await import('../src/services/AdminDashboardService.js');
  const { default: verification } = await import('../src/services/MentorVerificationService.js');
  const person = role => prisma.user.create({ data: {
    role, name: role, email: randomUUID() + '@example.invalid', isVerified: true,
  } });
  const actor = await person('SUPER_ADMIN');
  const applicant = await person('MENTOR');
  const profile = await prisma.mentorProfile.create({ data: {
    userId: applicant.id, username: randomUUID(), bio: 'Test', contactNumber: '9000000000', expertiseTags: [],
    searchProfileEnabled: false,
  } });
  const changeRole = role => users.updateAccount(actor.id, applicant.id, { role });
  const includesProfile = rows => rows.some(row => row.id === profile.id);
  async function checkPending(expected) {
    const list = await mentors.listMentors({ search: profile.username, approvalStatus: 'PENDING' });
    assert.equal(list.pagination.total, Number(expected));
    assert.equal(includesProfile(list.mentors), expected);
    assert.equal(includesProfile(await applications.listWaitlist()), expected);
    assert.equal(includesProfile((await dashboard.getStats({ period: 'lifetime' })).recentApplications), expected);
  }

  await checkPending(true);
  assert.equal((await mentors.getMentorDetail(profile.id)).id, profile.id);
  await changeRole('SUPER_ADMIN');
  await checkPending(false);
  assert.equal((await mentors.listMentors({ search: profile.username })).pagination.total, 0);
  assert.equal((await users.getUserDetail(applicant.id)).mentorProfile, null);
  const account = (await users.listUsers({ search: applicant.email })).users[0];
  assert.equal(account.role, 'SUPER_ADMIN');
  assert.equal(account.mentorApprovalStatus, null);
  const missing = { statusCode: 404 };
  await assert.rejects(mentors.getMentorDetail(profile.id), missing);
  await assert.rejects(applications.updateApproval(profile.id, {
    approvalStatus: 'APPROVED', expectedApprovalStatus: 'PENDING',
  }), missing);
  await assert.rejects(mentors.suspendMentor(profile.id), missing);
  await assert.rejects(mentors.unsuspendMentor(profile.id), missing);
  await assert.rejects(verification.getCallsForMentor(profile.id), missing);
  await assert.rejects(verification.scheduleCall({
    mentorProfileId: profile.id, scheduledById: actor.id, startsAt: new Date(Date.now() + 86400000),
  }), missing);

  await changeRole('MENTEE');
  await checkPending(false);
  await changeRole('MENTOR');
  await checkPending(true);
  await users.updateAccount(actor.id, applicant.id, { isActive: false });
  await checkPending(false);
  await users.updateAccount(actor.id, applicant.id, { isActive: true });
  assert.equal((await mentors.getMentorDetail(profile.id)).approvalStatus, 'PENDING');
  assert.equal((await mentors.suspendMentor(profile.id)).approvalStatus, 'SUSPENDED');
  assert.equal((await mentors.unsuspendMentor(profile.id)).approvalStatus, 'APPROVED');
  await changeRole('ADMIN');
  const approved = await mentors.listMentors({ search: profile.username, approvalStatus: 'APPROVED' });
  assert.equal(approved.pagination.total, 0);
});
