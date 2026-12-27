import authService, {
  mapUserWithOnboardingState,
} from "../services/AuthService.js";
import { ApiResponse } from "../utils/apiResponse.js";
import { ApiError } from "../utils/apiError.js";
import { prisma as database } from "../config/database.js";
import { STAFF_ROLES } from "../utils/staffRoles.js";
import { recordStaffAudit } from "../services/StaffAuditService.js";
import { googleAuthFailureUrl } from "../utils/googleAuthFlow.js";
import { respond, sendControllerError } from "../utils/controllerResponse.js";
import { forgotPasswordSchema, resetPasswordSchema } from "../validators/auth.validator.js";
import { requestPasswordReset, resetPassword } from "../services/PasswordResetService.js";
import { setTimeout as delay } from "node:timers/promises";

let resetRequestWindow = 0;
let resetRequestCount = 0;

const auditStaffLogin = (user, method) => {
  if (!STAFF_ROLES.includes(user.role)) return;
  return recordStaffAudit(database, user.id, {
    action: "STAFF_SIGNED_IN", targetType: "User", targetId: user.id, details: { method },
  });
};


class AuthController {
  // Get currently authenticated user
  async getMe(req, res) {
    try {
      const { prisma } = await import("../config/database.js");
      const authServiceModule = await import("../services/AuthService.js");

      const updatedUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        include: {
          mentorProfile: {
            select: { id: true, approvalStatus: true, isVerified: true },
          },
          menteeProfile: { select: { id: true } },
        },
      });

      if (!updatedUser) {
        return res.status(404).json(new ApiError(404, "User not found"));
      }
      if (updatedUser.sessionVersion !== req.user.sessionVersion) {
        return res.status(401).json(new ApiError(401, "Your session expired. Sign in again."));
      }

      const mappedUser =
        authServiceModule.mapUserWithOnboardingState(updatedUser);

      // Refresh the token in case their approval status or other state changed
      const token = authServiceModule.default.generateToken(mappedUser, req.user.sessionVersion);
      res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      return res
        .status(200)
        .json(
          new ApiResponse(200, "Current user fetched", { user: mappedUser }),
        );
    } catch (error) {
      return res
        .status(500)
        .json(new ApiError(500, "Failed to fetch current user", error.message));
    }
  }

  // Register with Email/Password
  async register(req, res) {
    try {
      const { email, password, name, role } = req.body;

      const result = await authService.register({
        email,
        password,
        name,
        role,
      });

      // Set JWT token in HTTP-only cookie
      res.cookie("token", result.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 21 * 24 * 60 * 60 * 1000, // 21 days
      });

      // Return user data without token
      res
        .status(201)
        .json(
          new ApiResponse(201, "Registration successful", {
            user: result.user,
          }),
        );
    } catch (error) {
      const status = error.statusCode ?? (error.name === "ZodError" ? 400 : 500);
      const message = status < 500 ? error.issues?.[0]?.message ?? error.message : "Registration failed";
      res.status(status).json({ success: false, statusCode: status, message });
    }
  }

  // Login with Email/Password
  async login(req, res) {
    try {
      const { email, password } = req.body;

      const result = await authService.login({ email, password });
      await auditStaffLogin(result.user, "password");

      // Set JWT token in HTTP-only cookie
      res.cookie("token", result.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      // Return user data without token
      res
        .status(200)
        .json(new ApiResponse(200, "Login successful", { user: result.user }));
    } catch (error) {
      res.status(401).json(new ApiError(401, "Login failed", error.message));
    }
  }

  // Select onboarding role (MENTEE or MENTOR)
  async selectRole(req, res) {
    try {
      const { role } = req.body;

      const result = await authService.selectRole(req.user.id, { role }, req.user.sessionVersion);

      res.cookie("token", result.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      return res
        .status(200)
        .json(
          new ApiResponse(200, "Role selected successfully", {
            user: result.user,
          }),
        );
    } catch (error) {
      const statusCode = error?.name === "ZodError" ? 400 : error.statusCode || 500;
      return res.status(statusCode).json({
        success: false,
        message: error.message || "Failed to select role",
      });
    }
  }

  // Google OAuth Callback Handler
  async googleCallback(req, res) {
    try {
      if (!req.user) {
        return res.redirect(googleAuthFailureUrl(req.query.state, "authentication_failed"));
      }

      const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
      const path = await authService.getPostAuthRedirectPath(req.user.id);
      const destination = new URL(path, frontendUrl);
      destination.searchParams.set("success", "true");
      await auditStaffLogin(req.user, "google");

      // Generate JWT token with full stateless profile
      const mappedUser = mapUserWithOnboardingState(req.user);
      const token = authService.generateToken(mappedUser);

      // Set JWT token in HTTP-only cookie
      res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      return res.redirect(destination.toString());
    } catch {
      console.error("[Google auth] Could not establish session");
      return res.redirect(googleAuthFailureUrl(req.query.state, "server_error"));
    }
  }

  forgotPassword(req, res) {
    res.set("Cache-Control", "no-store");
    return respond(res, {
      message: "If this email uses password sign-in, a reset link will arrive shortly.",
      action: async () => {
        const { email } = forgotPasswordSchema.parse(req.body);
        const started = Date.now();
        const window = Math.floor(started / 60_000);
        if (resetRequestWindow !== window) {
          resetRequestWindow = window;
          resetRequestCount = 0;
        }
        if (++resetRequestCount <= 120) await requestPasswordReset(email);
        await delay(Math.max(0, 350 - (Date.now() - started)));
      },
      error: { exposeServerError: false, logErrorDetails: false, fallback: "Could not request a reset. Please try again." },
    });
  }

  resetPassword(req, res) {
    res.set("Cache-Control", "no-store");
    return respond(res, {
      message: "Password reset. Sign in with your new password.",
      action: () => {
        const { token, password } = resetPasswordSchema.parse(req.body);
        return resetPassword(token, password);
      },
      error: { exposeServerError: false, logErrorDetails: false, fallback: "Could not reset your password. Please try again." },
    });
  }

  async changePassword(req, res) {
    try {
      const { currentPassword, newPassword } = req.body;

      const { sessionVersion } = await authService.changePassword(req.user.id, {
        currentPassword,
        newPassword,
      }, req.user.sessionVersion);

      const { exp, iat, ...session } = req.user;
      const token = authService.generateToken({ ...session, sessionVersion });
      res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.status(200).json(new ApiResponse(200, "Password changed successfully"));
    } catch (error) {
      return sendControllerError(res, error, { exposeServerError: false, logErrorDetails: false, fallback: "Password change failed" });
    }
  }

  // Logout - clear JWT cookie
  logout(req, res) {
    try {
      // Clear the token cookie
      res.clearCookie("token", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
      });

      // Also handle passport session logout if exists
      if (req.logout) {
        req.logout((err) => {
          if (err) {
            console.error("Passport logout error:", err);
          }
        });
      }

      res.status(200).json(new ApiResponse(200, "Logged out successfully"));
    } catch (error) {
      res.status(500).json(new ApiError(500, "Logout failed", error.message));
    }
  }
  // Update profile (name)
  async updateProfile(req, res) {
    try {
      const { name } = req.body;
      const { prisma } = await import("../config/database.js");
      const updatedUser = await prisma.user.update({
        where: { id: req.user.id },
        data: { name: name?.trim() || req.user.name },
        include: {
          mentorProfile: {
            select: { id: true, approvalStatus: true, isVerified: true },
          },
          menteeProfile: { select: { id: true } },
        },
      });

      const mappedUser = mapUserWithOnboardingState(updatedUser);
      const token = authService.generateToken(mappedUser, req.user.sessionVersion);

      res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      return res
        .status(200)
        .json(new ApiResponse(200, "Profile updated", { user: mappedUser }));
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: error.message || "Update failed" });
    }
  }
}

export default new AuthController();
