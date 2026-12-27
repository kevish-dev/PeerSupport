"use client";

import LoadingSkeleton from "../shared/LoadingSkeleton";
import { isStaff, staffHome } from "../../lib/staffRoles";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import useAuthStore from "../../store/useAuthStore";
import { authApi } from "../../lib/api";
import { resourcePath } from "../../lib/seo";
import { ArrowRight, ArrowUpRight, Eye, EyeOff, GraduationCap, LockKeyhole, Mail, MessagesSquare, UserRound } from "lucide-react";
import HeadingReveal from "../home/HeadingReveal";
import AuthPortraitWall from "./AuthPortraitWall";
import styles from "./Auth.module.css";

const defaultForm = {
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  role: "MENTEE",
};

const googleAuthErrors = {
  account_not_found: "No PeerSupport account is linked to this Google account. Please sign up first.",
  account_inactive: "Your PeerSupport account is inactive. Contact support if you need access.",
  email_exists: "This email already has a PeerSupport account. Sign in with your original method.",
  google_email_unverified: "Google did not provide a verified email. Verify your Google email and try again.",
  google_cancelled: "Google sign-in was cancelled. You can try again whenever you're ready.",
  maintenance: "New accounts are temporarily paused for maintenance. Please try again later.",
  authentication_failed: "Google sign-in could not be completed. Please try again.",
  server_error: "Google sign-in is temporarily unavailable. Please try again.",
};

const getPostAuthRoute = (user, fallbackRoute, blog) => {
  if (!user) return fallbackRoute;
  if (!isStaff(user.role) && !user.onboardingCompleted) return "/onboarding";
  if (blog && /^[a-z0-9-]+$/i.test(blog)) return resourcePath(blog);
  if (user.role === "MENTOR") return "/mentor/dashboard";
  if (user.role === "MENTEE") return "/mentee/dashboard";
  if (isStaff(user.role)) return staffHome(user.role);
  return fallbackRoute;
};

const roles = [
  { value: "MENTEE", label: "Mentee", Icon: GraduationCap },
  { value: "MENTOR", label: "Mentor", Icon: MessagesSquare },
];

const GoogleIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
);

function AuthField({ label, Icon, visible, onToggle, hidden, ...input }) {
  const id = "auth-" + input.name;
  return (
    <div className={styles.field} hidden={hidden}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.inputRow}>
        <Icon size={18} className={styles.fieldIcon} aria-hidden="true" />
        <input id={id} {...input} />
        {onToggle && (
          <button
            type="button"
            className={styles.passwordToggle}
            aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
            onClick={onToggle}
          >
            {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        )}
      </div>
    </div>
  );
}

export default function AuthPanel({ initialMode = "login", initialRole = "MENTEE", redirectTo = "/onboarding", guestOnly = false }) {
  const [form, setForm] = useState({ ...defaultForm, role: initialRole });
  const [pwdError, setPwdError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedMode = searchParams ? searchParams.get("mode") : initialMode;
  const mode = requestedMode === "register" ? "register" : "login";
  const authError = searchParams?.get("error");
  const blog = searchParams?.get("blog");

  useEffect(() => {
    if (!authError) return;

    // Wait until the global toaster has subscribed after the OAuth page load.
    const frame = window.requestAnimationFrame(() => {
      const message = Object.hasOwn(googleAuthErrors, authError)
        ? googleAuthErrors[authError]
        : googleAuthErrors.authentication_failed;
      toast.error(message, { id: "google-auth-error" });

      const url = new URL(window.location.href);
      url.searchParams.delete("error");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [authError]);

  const {
    user,
    isLoading,
    hasCheckedSession,
    checkBackendHealth,
    fetchCurrentUser,
    login,
    register,
    clearError,
  } = useAuthStore();

  useEffect(() => {
    checkBackendHealth().catch(() => {});
    fetchCurrentUser();
    // Always re-verify session on mount — don't trust stale store state
    // (e.g. after navigating back from Google OAuth without completing login)
  }, []);

  useEffect(() => {
    setForm((prev) => ({ ...prev, role: initialRole }));
  }, [initialRole]);

  useEffect(() => {
    if (guestOnly && hasCheckedSession && user) {
      router.replace(getPostAuthRoute(user, redirectTo, blog));
    }
  }, [guestOnly, hasCheckedSession, user, redirectTo, blog, router]);

  const onChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    clearError();
    setPwdError("");

    if (mode === "register" && form.password !== form.confirmPassword) {
      setPwdError("Passwords do not match");
      return;
    }

    setIsSubmitting(true);
    try {
      let result;
      if (mode === "login") {
        result = await login({ email: form.email, password: form.password });
      } else {
        result = await register({ 
          name: form.name, 
          email: form.email, 
          password: form.password,
          role: form.role 
        });
      }
      setForm(defaultForm);
      const signedInUser = result?.data?.user;
      router.replace(getPostAuthRoute(signedInUser, redirectTo, blog));
    } catch (_error) {
      // Handled by store.
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLogin = mode === "login";

  function switchMode() {
    const url = new URL(window.location.href);
    url.searchParams.set("mode", isLogin ? "register" : "login");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    setPwdError("");
    setShowPassword(false);
    setShowConfirmPassword(false);
  }

  const panel = guestOnly && (!hasCheckedSession || user) ? (
    <LoadingSkeleton kind={isLogin ? "signin" : "signup"} className="max-w-[35rem]"
      label={hasCheckedSession ? "Redirecting to your workspace" : "Checking your session"} />
  ) : (
    <section className={styles.panel} data-mode={mode} aria-labelledby="auth-heading">
      <header className={styles.formHeading}>
        <h1 id="auth-heading">
          <HeadingReveal immediate>{isLogin ? "Sign in" : "Create your account"}</HeadingReveal>
        </h1>
        <button type="button" className={styles.modeSwitch} onClick={switchMode} disabled={isSubmitting}>
          {isLogin ? "Create an account" : "Sign in"}
          <ArrowUpRight size={15} aria-hidden="true" />
        </button>
      </header>
      <form className={styles.form} onSubmit={onSubmit}>
        <fieldset className={styles.roles} hidden={isLogin} disabled={isLogin}>
          <legend>I’m joining as a</legend>
          <div className={styles.roleOptions}>
            {roles.map(({ value, label, Icon }) => (
              <label key={value} className={styles.roleOption}>
                <input type="radio" name="role" value={value} checked={form.role === value} onChange={onChange} />
                <Icon size={19} aria-hidden="true" />
                <strong>{label}</strong>
              </label>
            ))}
          </div>
        </fieldset>

        <a href={authApi.googleAuthUrl(mode, form.role)} className={styles.google}>
          <GoogleIcon />
          {isLogin ? "Sign in with Google" : "Sign up with Google"}
        </a>

        <p className={styles.divider}>Or use your email</p>

        <div className={styles.credentials}>
          <AuthField
            label="Full name"
            Icon={UserRound}
            name="name"
            autoComplete="name"
            value={form.name}
            onChange={onChange}
            hidden={isLogin}
            disabled={isLogin}
            required
          />
          <AuthField
            label="Email address"
            Icon={Mail}
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={onChange}
            required
          />
          <AuthField
            label="Password"
            Icon={LockKeyhole}
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={isLogin ? "current-password" : "new-password"}
            value={form.password}
            onChange={onChange}
            minLength={6}
            visible={showPassword}
            onToggle={() => setShowPassword(!showPassword)}
            required
          />
          <AuthField
            label="Confirm password"
            Icon={LockKeyhole}
            name="confirmPassword"
            type={showConfirmPassword ? "text" : "password"}
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={onChange}
            minLength={6}
            visible={showConfirmPassword}
            onToggle={() => setShowConfirmPassword(!showConfirmPassword)}
            aria-invalid={Boolean(pwdError)}
            aria-describedby={pwdError ? "auth-password-error" : undefined}
            hidden={isLogin}
            disabled={isLogin}
            required
          />
        </div>

        {pwdError && <p id="auth-password-error" className={styles.error} role="alert">{pwdError}</p>}
        {isLogin && <Link className={styles.forgotLink} href="/auth/forgot-password">Forgot password?</Link>}
        <button
          type="submit"
          className={styles.submit}
          disabled={isLoading || isSubmitting}
          data-submitting={isSubmitting ? "" : undefined}
        >
          {isLoading || isSubmitting ? "Please wait…" : isLogin ? "Sign in" : "Create account"}
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </form>
    </section>
  );

  return (
    <main className={styles.layout} data-mode={mode}>
      <div className={styles.formSide}>{panel}</div>
      <AuthPortraitWall />
    </main>
  );
}
