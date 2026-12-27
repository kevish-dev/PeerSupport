import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import bcrypt from 'bcryptjs';
import { recordOnboardingSignup } from '../observability/posthogOnboarding.js';
import { prisma } from './database.js';
import { createRegisteredUser } from '../services/AuthService.js';
import { toFullSizeGooglePhoto } from '../utils/avatarUrl.js';
import { getMaintenanceStatus } from '../services/MaintenanceService.js';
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

        if (user?.isActive && !user.deletedAt) return done(null, user);
        const mayFinishDeletion = (account) => mode === 'register' && account?.deletedAt && !account.isActive;
        if (user && !mayFinishDeletion(user)) return done(null, false, { message: 'account_inactive' });

        const googleEmail = profile.emails?.find(({ verified }) => verified === true)?.value?.trim().toLowerCase();
        if (!googleEmail) return done(null, false, { message: 'google_email_unverified' });

        const emailExists = await prisma.user.findUnique({ where: { email: googleEmail } });
        if (emailExists && !mayFinishDeletion(emailExists)) {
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

        const previousAccount = emailExists || user;
        user = await createRegisteredUser({
          email: googleEmail,
          name: profile.displayName || googleEmail.split('@')[0],
          googleId: profile.id,
          provider: 'GOOGLE',
          profilePicture: toFullSizeGooglePhoto(profile.photos?.[0]?.value),
          isVerified: true,
          role,
        }, previousAccount);

        await recordOnboardingSignup(user.id, user.role, 'google');
        return done(null, user);
      } catch (error) {
        return done(error);
      }
    }
  )
);

export default passport;
