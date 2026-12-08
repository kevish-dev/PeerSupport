import { recordMentorOnboarding } from '../observability/posthogOnboarding.js';
import { notifyMentorIndex } from './SearchIndexService.js';
import { prisma } from '../config/database.js';
import emailService from './EmailService.js';
import { destroyAsset, isSameCloudinaryAsset } from '../config/cloudinary.js';
import {
  createMentorProfileSchema,
  updateMentorProfileSchema,
  updateMentorApprovalSchema,
} from '../validators/mentorProfile.validator.js';

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const removeUploadedAsset = async (url) => {
  if (!url) return;
  await destroyAsset(url);
};

const profileInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      profilePicture: true,
    },
  },
  mentorServices: {
    where: { isActive: true },
        orderBy: { createdAt: 'asc' },
  },
  availabilityWindows: {
    include: {
      windowServices: {
        include: {
          mentorService: {
            select: { title: true },
          },
        },
      },
    },
    orderBy: { startTime: 'asc' },
  },
};

const mapProfile = (profile) => ({
  id: profile.id,
  userId: profile.userId,
  username: profile.username,
  searchProfileEnabled: profile.searchProfileEnabled,
  name: profile.user.name || null,
  email: profile.user.email,
  linkedInUrl: profile.linkedInUrl,
  contactNumber: profile.contactNumber,
  bio: profile.bio,
  expertiseTags: profile.expertiseTags,
  // Normalized services
  services: (profile.mentorServices || []).map((ms) => ({
    id: ms.id,
    serviceId: ms.id,
    serviceName: ms.title,
    label: ms.title, // Added for frontend compatibility
    serviceSlug: ms.title?.toLowerCase().replace(/\s+/g, '-'),
    serviceType: ms.title?.toLowerCase().replace(/\s+/g, '-'), // Added for frontend compatibility
    price: ms.price,
    pricePerSession: ms.price, // Added for frontend compatibility
    durationMinutes: ms.durationMinutes,
    bufferMinutes: ms.bufferMinutes,
    isActive: ms.isActive,
  })),
  // Normalized availability windows
  availability: (profile.availabilityWindows || []).map((w) => ({
    id: w.id,
    specificDate: w.specificDate
      ? new Date(w.specificDate).toISOString().split('T')[0]
      : null,
    startTime: w.startTime,
    endTime: w.endTime,
    services: (w.windowServices || []).map((ws) => ({
      windowServiceId: ws.id,
      mentorServiceId: ws.mentorServiceId,
      serviceName: ws.mentorService?.title,
    })),
  })),
  ugCollegeProfile: profile.ugCollegeProfile,
  pgProfile: profile.pgCollegeProfile,
  workExperience: profile.workExperience,
  certifications: profile.certifications,
  profilePhotoUrl: profile.user?.profilePicture,
  collegeDocumentUrl: profile.collegeDocumentUrl,
  education: profile.education,
  professionalExperience: profile.professionalExperience,
  mentoringQA: profile.mentoringQA || null,
  averageRating: profile.averageRating,
  totalSessions: profile.totalSessions,
  isVerified: profile.isVerified,
  approvalStatus: profile.approvalStatus,
  adminReviewNotes: profile.adminReviewNotes,
  reviewedAt: profile.reviewedAt,
  createdAt: profile.createdAt,
  updatedAt: profile.updatedAt,
});

class MentorProfileService {
  async getById(mentorProfileId) {
    if (!mentorProfileId) {
      throw createServiceError(404, 'Mentor profile not found');
    }

    const profile = await prisma.mentorProfile.findUnique({
      where: { id: mentorProfileId },
      include: profileInclude,
    });

    if (!profile) {
      throw createServiceError(404, 'Mentor onboarding profile not found');
    }
    
    return mapProfile(profile);
  }

  async getByUserId(userId) {
    if (!userId) {
      throw createServiceError(400, 'User ID is required');
    }

    const profile = await prisma.mentorProfile.findUnique({
      where: { userId },
      include: profileInclude,
    });

    if (!profile) {
      throw createServiceError(404, 'Mentor profile not found');
    }
    
    return mapProfile(profile);
  }

  async create(userId, payload) {
    const parsedData = createMentorProfileSchema.parse(payload);
    
    // Extract fields that don't match MentorProfile model directly
    const { fullName, profilePhotoUrl, pgProfile, mentoringQA, ...restData } = parsedData;

    const existingProfile = await prisma.mentorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (existingProfile) {
      throw createServiceError(409, 'Mentor onboarding profile already exists');
    }

    // Default username if not provided (Prisma requires it to be unique)
    const baseUsername = `mentor_${userId}`;

    const createdProfile = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId, role: 'MENTOR', isActive: true, deletedAt: null },
        data: { name: fullName, profilePicture: profilePhotoUrl },
        select: { autoApproveMentorProfile: true },
      });
      const profile = await tx.mentorProfile.create({
        data: {
          userId,
          username: baseUsername,
          ...restData,
          pgCollegeProfile: pgProfile,
          mentoringQA,
          onboardingSubmittedAt: new Date(),
          isVerified: user.autoApproveMentorProfile,
          approvalStatus: user.autoApproveMentorProfile ? 'APPROVED' : 'PENDING',
        },
        include: profileInclude,
      });
      if (user.autoApproveMentorProfile) {
        await tx.user.update({ where: { id: userId }, data: { autoApproveMentorProfile: false } });
        await emailService.sendMentorApprovedEmail(profile.user, tx);
      }
      return profile;
    });

    await recordMentorOnboarding(userId, 'mentor_onboarding_step_completed', { step: 'expertise' }, 'expertise');
    await recordMentorOnboarding(userId, 'mentor_application_submitted');
    if (createdProfile.isVerified) {
      if (createdProfile.searchProfileEnabled) notifyMentorIndex(createdProfile.id);
      await recordMentorOnboarding(
        userId, 'mentor_application_approved', { method: 'automatic' }, createdProfile.onboardingSubmittedAt.toISOString(),
      );
    }
    return mapProfile(createdProfile);
  }

  async update(userId, payload) {
    const parsedData = updateMentorProfileSchema.parse(payload);
    const { fullName, profilePhotoUrl, pgProfile, mentoringQA, ...restData } = parsedData;

    const existingProfile = await prisma.mentorProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        approvalStatus: true,
        collegeDocumentUrl: true,
        user: { select: { profilePicture: true } }
      },
    });

    if (!existingProfile) {
      throw createServiceError(404, 'Mentor onboarding profile not found');
    }

    const nextProfilePhotoUrl = profilePhotoUrl ?? existingProfile.user?.profilePicture;
    const nextCollegeDocumentUrl = restData.collegeDocumentUrl ?? existingProfile.collegeDocumentUrl;

    // An approval is an administrative decision, not a side effect of normal
    // profile edits. A rejected mentor may update and resubmit their profile,
    // but an approved mentor must remain approved until an admin changes it.
    const mustResubmit = existingProfile.approvalStatus === 'REJECTED';

    const updatedProfile = await prisma.$transaction(async (tx) => {
      if (fullName || profilePhotoUrl) {
        await tx.user.update({
          where: { id: userId },
          data: { ...(fullName ? { name: fullName } : {}), ...(profilePhotoUrl ? { profilePicture: nextProfilePhotoUrl } : {}) },
        });
      }
      return tx.mentorProfile.update({
        where: { userId },
        data: {
          ...restData,
          ...(pgProfile !== undefined ? { pgCollegeProfile: pgProfile } : {}),
          ...(mentoringQA !== undefined ? { mentoringQA } : {}),
          collegeDocumentUrl: nextCollegeDocumentUrl,
          ...(mustResubmit ? {
            approvalStatus: 'PENDING',
            isVerified: false,
            adminReviewNotes: null,
            reviewedAt: null,
            onboardingSubmittedAt: new Date(),
          } : {}),
        },
        include: profileInclude,
      });
    });

    if (mustResubmit) {
      await recordMentorOnboarding(userId, 'mentor_onboarding_step_completed', { step: 'expertise' }, 'expertise');
      await recordMentorOnboarding(userId, 'mentor_application_resubmitted', {}, updatedProfile.onboardingSubmittedAt.toISOString());
    }

    if (
      profilePhotoUrl
      && existingProfile.user?.profilePicture
      && profilePhotoUrl !== existingProfile.user.profilePicture
      && !isSameCloudinaryAsset(profilePhotoUrl, existingProfile.user.profilePicture)
    ) {
      await removeUploadedAsset(existingProfile.user.profilePicture);
    }

    if (
      restData.collegeDocumentUrl &&
      existingProfile.collegeDocumentUrl &&
      restData.collegeDocumentUrl !== existingProfile.collegeDocumentUrl &&
      !isSameCloudinaryAsset(restData.collegeDocumentUrl, existingProfile.collegeDocumentUrl)
    ) {
      await removeUploadedAsset(existingProfile.collegeDocumentUrl);
    }

    if (updatedProfile.searchProfileEnabled && updatedProfile.approvalStatus === "APPROVED" && updatedProfile.isVerified) {
      notifyMentorIndex(updatedProfile.id);
    }
    return mapProfile(updatedProfile);
  }

  async setSearchProfileVisibility(userId, enabled) {
    if (typeof enabled !== "boolean") throw createServiceError(400, "Choose whether to publish your search profile");
    const profile = await prisma.mentorProfile.findUnique({
      where: { userId },
      select: { id: true, searchProfileEnabled: true },
    });
    if (!profile) throw createServiceError(404, "Mentor profile not found");
    const [updated] = await prisma.mentorProfile.updateManyAndReturn({
      where: { id: profile.id },
      data: { searchProfileEnabled: enabled },
      select: { id: true, searchProfileEnabled: true, approvalStatus: true, isVerified: true },
    });
    if (!updated) throw createServiceError(404, "Mentor profile not found");
    if (profile.searchProfileEnabled !== enabled && updated.approvalStatus === "APPROVED" && updated.isVerified) {
      notifyMentorIndex(updated.id);
    }
    return { id: updated.id, searchProfileEnabled: updated.searchProfileEnabled };
  }

  async delete(userId) {
    const existingProfile = await prisma.mentorProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        collegeDocumentUrl: true,
        searchProfileEnabled: true,
        user: { select: { profilePicture: true } }
      },
    });

    if (!existingProfile) {
      throw createServiceError(404, 'Mentor onboarding profile not found');
    }

    await removeUploadedAsset(existingProfile.user?.profilePicture);
    await removeUploadedAsset(existingProfile.collegeDocumentUrl);

    await prisma.mentorProfile.delete({ where: { userId } });

    if (existingProfile.searchProfileEnabled) notifyMentorIndex(existingProfile.id);
    return { deleted: true };
  }

  async listWaitlist() {
    const profiles = await prisma.mentorProfile.findMany({
      where: { approvalStatus: 'PENDING' },
      include: profileInclude,
      orderBy: {
        createdAt: 'asc',
      },
    });

    return profiles.map(mapProfile);
  }

  async updateApproval(profileId, payload) {
    const parsedData = updateMentorApprovalSchema.parse(payload);

    const approving = parsedData.approvalStatus === 'APPROVED';
    const notes = parsedData.adminReviewNotes || null;
    const { updatedProfile, statusChanged } = await prisma.$transaction(async (tx) => {
      // Serialize reviews so concurrent requests queue one email per decision.
      const [profile] = await tx.$queryRaw`
        SELECT "approvalStatus"::text, "isVerified" FROM "MentorProfile"
        WHERE id = ${profileId} FOR UPDATE
      `;
      if (!profile) throw createServiceError(404, 'Mentor profile not found');
      if (parsedData.expectedApprovalStatus && profile.approvalStatus !== parsedData.expectedApprovalStatus) {
        throw createServiceError(409, 'This mentor application has already been reviewed.');
      }

      const updatedProfile = await tx.mentorProfile.update({
        where: { id: profileId },
        data: {
          approvalStatus: parsedData.approvalStatus,
          isVerified: approving,
          adminReviewNotes: notes,
          reviewedAt: new Date(),
        },
        include: profileInclude,
      });
      const statusChanged = profile.approvalStatus !== updatedProfile.approvalStatus;
      if (approving && (statusChanged || !profile.isVerified)) {
        await emailService.sendMentorApprovedEmail({ ...updatedProfile.user, note: notes ?? undefined }, tx);
      } else if (!approving && statusChanged) {
        await emailService.sendMentorRejectedEmail({ ...updatedProfile.user, reason: notes }, tx);
      }
      return { updatedProfile, statusChanged };
    });

    if (statusChanged) {
      const submittedAt = updatedProfile.onboardingSubmittedAt ?? updatedProfile.createdAt;
      if (updatedProfile.approvalStatus === 'APPROVED') {
        await recordMentorOnboarding(updatedProfile.userId, 'mentor_application_approved', { method: 'manual' }, submittedAt.toISOString());
      } else if (updatedProfile.approvalStatus === 'REJECTED') {
        await recordMentorOnboarding(updatedProfile.userId, 'mentor_application_rejected', {}, submittedAt.toISOString());
      }
    }

    if (updatedProfile.searchProfileEnabled) notifyMentorIndex(updatedProfile.id);
    return mapProfile(updatedProfile);
  }
}

export default new MentorProfileService();
