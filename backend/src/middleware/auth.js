import jwt from "jsonwebtoken";
import { prisma } from "../config/database.js";
import { ApiError } from "../utils/apiError.js";
import { getRoleProfileState } from "../utils/mentorApproval.js";
import { ADMIN_ROLES, STAFF_ROLES } from "../utils/staffRoles.js";
import { recordExperienceError } from "../observability/userExperienceMetrics.js";

const mapRequestUser = (user) => {
  const hasMenteeProfile = Boolean(user.menteeProfile);
  const hasMentorProfile = Boolean(user.mentorProfile);

  const onboardingCompleted =
    (user.role === "MENTEE" && hasMenteeProfile) ||
    (user.role === "MENTOR" && hasMentorProfile) ||
    STAFF_ROLES.includes(user.role);

  const { menteeProfile, mentorProfile, ...safeUser } = user;

  return {
    ...safeUser,
    onboardingCompleted,
    ...getRoleProfileState(user),
  };
};

// JWT Authentication Middleware
const authenticateJWT = async (req, res, next) => {
  try {
    // Read token from cookie instead of Authorization header
    const token = req.cookies.token;

    if (!token) {
      return res
        .status(401)
        .json(
          new ApiError(
            401,
            "Authentication token missing",
            "Please log in to access this resource",
          ),
        );
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // JWTs are intentionally short-lived credentials, not the source of truth
    // for account state. Re-read authorization-critical fields so suspension,
    // role changes, and deactivation take effect immediately.
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        name: true,
        role: true,
        isActive: true,
        deletedAt: true,
        sessionVersion: true,
        autoApproveMentorProfile: true,
        mentorProfile: { select: { approvalStatus: true, isVerified: true, id: true } },
        menteeProfile: { select: { id: true } },
      },
    });

    if (!user || user.deletedAt || !user.isActive) {
      return res
        .status(403)
        .json(
          new ApiError(
            403,
            "Account is deactivated",
            "Your account has been deactivated",
          ),
        );
    }

    if ((decoded.sessionVersion ?? 0) !== user.sessionVersion) {
      return res.status(401).json({ success: false, message: 'Your session expired. Sign in again.' });
    }

    req.user = {
      ...decoded,
      id: user.id,
      name: user.name,
      role: user.role,
      isActive: user.isActive,
      sessionVersion: user.sessionVersion,
      ...getRoleProfileState(user),
    };
    next();
  } catch (error) {
    recordExperienceError(res, error);
    if (error.name === "TokenExpiredError") {
      return res
        .status(401)
        .json(
          new ApiError(
            401,
            "Token expired",
            "Your authentication token has expired",
          ),
        );
    }

    return res
      .status(401)
      .json(
        new ApiError(401, "Invalid token", "The provided token is invalid"),
      );
  }
};

// Optional JWT Authentication (doesn't fail if no token)
const optionalAuth = async (req, res, next) => {
  try {
    // Read token from cookie
    const token = req.cookies.token;

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      const current = await prisma.user.findFirst({
        where: { id: decoded.id, isActive: true, deletedAt: null, sessionVersion: decoded.sessionVersion ?? 0 },
        select: { id: true },
      });
      if (current) {
        req.user = decoded;
      }
    }

    next();
  } catch (error) {
    // Continue without authentication
    next();
  }
};

// Role-based Authorization Middleware
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res
        .status(401)
        .json(
          new ApiError(
            401,
            "Authentication required",
            "Please log in to access this resource",
          ),
        );
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res
        .status(403)
        .json(
          new ApiError(
            403,
            "Access denied",
            "You do not have permission to access this resource",
          ),
        );
    }

    next();
  };
};

// Admin only middleware
const adminOnly = (req, res, next) => {
  if (!req.user) {
    return res
      .status(401)
      .json(
        new ApiError(
          401,
          "Authentication required",
          "Please log in to access this resource",
        ),
      );
  }

  if (!ADMIN_ROLES.includes(req.user.role)) {
    return res
      .status(403)
      .json(
        new ApiError(
          403,
          "Access denied",
          "You do not have permission to access this resource",
        ),
      );
  }

  next();
};

const requireApprovedMentor = (req, res, next) => {
  if (req.user?.role !== 'MENTOR') {
    return res.status(403).json(new ApiError(403, 'Access denied', 'Mentor access is required'));
  }
  if (!req.user.mentorProfileId || req.user.mentorApprovalStatus !== 'APPROVED' || !req.user.mentorIsVerified) {
    return res.status(403).json(new ApiError(403, 'Mentor approval pending', 'This action is available after your mentor application is approved'));
  }
  next();
};

export { authenticateJWT, optionalAuth, authorizeRoles, adminOnly, requireApprovedMentor };
