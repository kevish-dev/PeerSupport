import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import bcrypt from 'bcryptjs';
import { recordMentorOnboarding } from '../observability/posthogOnboarding.js';
import { prisma } from './database.js';
import emailService from '../services/EmailService.js';
import { toFullSizeGooglePhoto } from '../utils/avatarUrl.js';
import { getMaintenanceStatus } from '../services/MaintenanceService.js';
import { shouldAutoApproveNewMentor } from '../services/MentorApprovalSettingsService.js';
import { readGoogleAuthFlow } from '../utils/googleAuthFlow.js';

// Serialize user for session
passport.serializeUser((user, done) => {
  done(null, user.id);
});

// Deserialize user from session
passport.deserializeUser(async (id, done) => {
  try {
    const user = await prisma.user.findUnique({ where: { id } });
    done(null, user);
  } catch (error) {
    done(error, null);
  }
});

// Local Strategy (Email/Password)
passport.use(
  new LocalStrategy(
    {
      usernameField: 'email',
      passwordField: 'password',
    },
    async (email, password, done) => {
      try {
        // Find user by email
        const user = await prisma.user.findUnique({
          where: { email: email.toLowerCase() },
        });

        if (!user?.isActive || user.deletedAt) {
          return done(null, false, { message: 'Invalid email or password' });
        }

        // Check if user registered with Google
        if (user.provider === 'GOOGLE' || !user.password) {
          return done(null, false, { 
            message: 'Please sign in with Google' 
          });
        }

        // Verify password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
          return done(null, false, { message: 'Invalid email or password' });
        }

        return done(null, user);
      } catch (error) {
        return done(error);
      }
    }
  )
);

// Google OAuth Strategy
passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:5000/api/auth/google/callback',
      passReqToCallback: true,
    },
    async (req, accessToken, refreshToken, profile, done) => {
      try {
        const { mode, role } = readGoogleAuthFlow(req.query.state);

        // Check if user already exists
        let user = await prisma.user.findUnique({
          where: { googleId: profile.id },
          include: {
            mentorProfile: { select: { id: true, approvalStatus: true, isVerified: true } },
            menteeProfile: { select: { id: true } },
          },
        });

        if (user) {
          if (user.deletedAt || !user.isActive) return done(null, false, { message: 'account_inactive' });
          return done(null, user);
        }

        const googleEmail = profile.emails?.find(({ verified }) => verified === true)?.value?.trim().toLowerCase();
        if (!googleEmail) return done(null, false, { message: 'google_email_unverified' });

        const emailExists = await prisma.user.findUnique({ where: { email: googleEmail } });
        if (emailExists) {
          const message = emailExists.deletedAt || !emailExists.isActive ? 'account_inactive' : 'email_exists';
          return done(null, false, { message });
        }

        // Account creation requires the explicit sign-up flow.
        if (mode !== 'register') {
          return done(null, false, {
            message: 'account_not_found',
          });
        }

        if ((await getMaintenanceStatus()).active) {
          return done(null, false, { message: 'maintenance' });
        }

        // Create new user
        user = await prisma.user.create({
          data: {
            email: googleEmail,
            name: profile.displayName || googleEmail.split('@')[0],
            googleId: profile.id,
            provider: 'GOOGLE',
            profilePicture: toFullSizeGooglePhoto(profile.photos?.[0]?.value),
            isVerified: true, // Google accounts are verified
            role,
            autoApproveMentorProfile: await shouldAutoApproveNewMentor(role),
          },
          include: {
            mentorProfile: { select: { id: true, approvalStatus: true, isVerified: true } },
            menteeProfile: { select: { id: true } },
          },
        });

        if (user.role === 'MENTOR') {
          await recordMentorOnboarding(user.id, 'mentor_signup_completed', { method: 'google' });
        }
        // Fire-and-forget welcome email for new Google signups
        emailService.sendWelcomeEmail({
          name: user.name,
          email: user.email,
          role: user.role,
        });

        return done(null, user);
      } catch (error) {
        return done(error);
      }
    }
  )
);

export default passport;
