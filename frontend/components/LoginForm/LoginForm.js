"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import FormInput from "@/components/FormInput";
import Button from "@/components/Button";
import ErrorMessage from "@/components/ErrorMessage";
import { useAuth } from "@/hooks/useAuth";
import { isAdminRole } from "@/services/api/authService";
import { validateEmail, validatePassword } from "@/utils/validators";
import styles from "./LoginForm.module.css";

function subscribeToLocation(callback) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function getLocationSearch() {
  return typeof window === "undefined" ? "" : window.location.search;
}

function getServerLocationSearch() {
  return "";
}

const ACCOUNT_HIGHLIGHTS = [
  {
    id: "orders",
    title: "Live order & dispatch tracking",
    summary: "Follow every stage from packing to doorstep delivery.",
    detail:
      "Review real-time order statuses, courier updates, and GST invoices inside Orders & Returns anytime.",
    icon: "package",
  },
  {
    id: "addresses",
    title: "Saved shipping addresses",
    summary: "Keep home and studio pincodes ready for faster checkout.",
    detail:
      "Your saved addresses auto-populate at Razorpay and Cash on Delivery checkout without re-entry.",
    icon: "map",
  },
  {
    id: "returns",
    title: "15-day doorstep returns",
    summary: "Submit return or size-exchange requests right from your order.",
    detail:
      "Unworn garments with original tags qualify for easy pickup scheduling from your account portal.",
    icon: "refresh",
  },
];

function getSafeRedirectPath(rawRedirect) {
  if (!rawRedirect || typeof rawRedirect !== "string") return null;
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return null;
  }
  if (trimmed === "/login" || trimmed.startsWith("/login?")) {
    return null;
  }
  return trimmed;
}

function getInitials(name, email) {
  const source = (name || email || "B").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function HighlightIcon({ name }) {
  if (name === "package") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M16.5 9.4 7.55 4.24" />
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
        <polyline points="3.29 7 12 12 20.71 7" />
        <line x1="12" y1="22" x2="12" y2="12" />
      </svg>
    );
  }
  if (name === "map") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </svg>
  );
}

export default function LoginForm() {
  const router = useRouter();
  const searchString = useSyncExternalStore(
    subscribeToLocation,
    getLocationSearch,
    getServerLocationSearch
  );
  const searchParams = new URLSearchParams(searchString);
  const { user, isAuthenticated, isAdmin, loading: authLoading, login, logout, error, clearError } = useAuth();

  const safeRedirect = getSafeRedirectPath(searchParams.get("redirect"));
  const resetSuccess = searchParams.get("reset") === "success";
  const registerHref = safeRedirect
    ? `/register?redirect=${encodeURIComponent(safeRedirect)}`
    : "/register";

  const [formData, setFormData] = useState({ email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [activeHighlight, setActiveHighlight] = useState(ACCOUNT_HIGHLIGHTS[0].id);

  const emailIsValid = Boolean(formData.email.trim()) && !validateEmail(formData.email.trim());

  function validateField(name, value) {
    if (name === "email") {
      return validateEmail(value.trim());
    }
    if (name === "password") {
      return validatePassword(value);
    }
    return null;
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (fieldErrors[name]) {
      const nextErr = validateField(name, value);
      setFieldErrors((prev) => ({ ...prev, [name]: nextErr }));
    }
    if (error) {
      clearError();
    }
  }

  function handleBlur(e) {
    const { name, value } = e.target;
    if (!value.trim()) return;
    const err = validateField(name, value);
    if (err) {
      setFieldErrors((prev) => ({ ...prev, [name]: err }));
    }
  }

  function handlePasswordKeyState(e) {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    clearError();

    const trimmedEmail = formData.email.trim();
    const emailErr = validateEmail(trimmedEmail);
    const passwordErr = validatePassword(formData.password);

    if (emailErr || passwordErr) {
      setFieldErrors({ email: emailErr, password: passwordErr });
      const firstInvalidId = emailErr ? "login-email" : "login-password";
      document.getElementById(firstInvalidId)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await login(trimmedEmail, formData.password);
      if (res.success) {
        if (safeRedirect) {
          router.push(safeRedirect);
        } else if (isAdminRole(res.user?.role)) {
          router.push("/admin");
        } else {
          router.push("/account");
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSwitchAccount() {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  }

  const destinationPath = safeRedirect || (isAdmin ? "/admin" : "/account");
  const destinationLabel = safeRedirect
    ? safeRedirect.startsWith("/checkout")
      ? "Continue to checkout"
      : "Continue to requested page"
    : isAdmin
      ? "Open admin console"
      : "Go to my account";

  return (
    <div className={styles.shell}>
      <div className={styles.card}>
        <nav className={styles.modeTabs} aria-label="Authentication mode">
          <span className={`${styles.modeTab} ${styles.modeTabActive}`} aria-current="page">
            Sign in
          </span>
          <Link href={registerHref} className={styles.modeTab}>
            Create account
          </Link>
        </nav>

        {!authLoading && isAuthenticated && user ? (
          <div className={styles.sessionBox}>
            <div className={styles.sessionIdentity}>
              <div className={styles.avatar} aria-hidden="true">
                {getInitials(user.name, user.email)}
              </div>
              <div className={styles.sessionMeta}>
                <span className={styles.sessionKicker}>Signed in</span>
                <h1 className={styles.sessionName}>{user.name || "Customer Account"}</h1>
                <p className={styles.sessionEmail}>{user.email}</p>
              </div>
              {isAdmin && <span className={styles.roleTag}>Admin</span>}
            </div>

            <div className={styles.sessionActions}>
              <Button
                type="button"
                variant="primary"
                size="lg"
                fullWidth
                onClick={() => router.push(destinationPath)}
              >
                {destinationLabel}
              </Button>
              <div className={styles.sessionSecondaryRow}>
                <Link href="/shop" className={styles.secondaryAction}>
                  Browse collection
                </Link>
                <button
                  type="button"
                  className={styles.switchBtn}
                  onClick={handleSwitchAccount}
                  disabled={signingOut}
                >
                  {signingOut ? "Signing out..." : "Use another account"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.header}>
              <h1 className={styles.title}>Welcome back</h1>
              <p className={styles.subtitle}>
                Sign in with your email and password to manage orders, saved addresses, and returns.
              </p>
            </div>

            {resetSuccess && (
              <div className={styles.successBanner} role="status">
                Your password has been updated. Sign in below with your new password.
              </div>
            )}

            {!resetSuccess && safeRedirect && (
              <div className={styles.contextBanner} role="status">
                {safeRedirect.startsWith("/checkout")
                  ? "Sign in to load your saved shipping addresses for faster checkout."
                  : "Sign in to continue to your requested page."}
              </div>
            )}

            {error && (
              <div className={styles.errorWrap}>
                <ErrorMessage message={error} />
                <div className={styles.errorRecovery}>
                  <span>Need help?</span>
                  <Link href="/forgot-password" className={styles.inlineLink}>
                    Reset password
                  </Link>
                  <span aria-hidden="true">·</span>
                  <Link href={registerHref} className={styles.inlineLink}>
                    Create account
                  </Link>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className={styles.form} noValidate>
              <div className={styles.fieldGroup}>
                <div className={styles.labelRow}>
                  <label htmlFor="login-email" className={styles.fieldLabel}>
                    Email address <span className={styles.required} aria-hidden="true">*</span>
                  </label>
                  {emailIsValid && !fieldErrors.email && (
                    <span className={styles.validBadge}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      Valid format
                    </span>
                  )}
                </div>
                <FormInput
                  id="login-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  placeholder="name@example.com"
                  value={formData.email}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  error={fieldErrors.email}
                  autoComplete="email"
                  required
                />
              </div>

              <div className={styles.fieldGroup}>
                <div className={styles.labelRow}>
                  <label htmlFor="login-password" className={styles.fieldLabel}>
                    Password <span className={styles.required} aria-hidden="true">*</span>
                  </label>
                  <Link href="/forgot-password" className={styles.forgotLink}>
                    Forgot password?
                  </Link>
                </div>
                <FormInput
                  id="login-password"
                  name="password"
                  type="password"
                  placeholder="Enter your password"
                  value={formData.password}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  onKeyDown={handlePasswordKeyState}
                  onKeyUp={handlePasswordKeyState}
                  error={fieldErrors.password}
                  autoComplete="current-password"
                  required
                />
                {capsLockOn && (
                  <p className={styles.capsNotice} role="status">
                    Caps Lock is turned on
                  </p>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={submitting}
              >
                {submitting ? "Signing in..." : "Sign in"}
              </Button>
            </form>

            <div className={styles.cardFooter}>
              <span>New to Bamboo &amp; Hemp?</span>
              <Link href={registerHref} className={styles.inlineLink}>
                Create an account
              </Link>
            </div>
          </>
        )}
      </div>

      <aside className={styles.companion} aria-label="Account benefits and guest options">
        <div className={styles.companionHeader}>
          <span className={styles.companionEyebrow}>Customer account</span>
          <h2 className={styles.companionTitle}>Built for everyday reorders and easy returns</h2>
          <p className={styles.companionSubtitle}>
            Select a feature below to see what unlocks when you sign in.
          </p>
        </div>

        <div className={styles.highlightList}>
          {ACCOUNT_HIGHLIGHTS.map((item) => {
            const isSelected = activeHighlight === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-expanded={isSelected}
                onClick={() => setActiveHighlight(item.id)}
                className={`${styles.highlightItem} ${isSelected ? styles.highlightItemActive : ""}`}
              >
                <div className={styles.highlightTop}>
                  <span className={styles.highlightIcon}>
                    <HighlightIcon name={item.icon} />
                  </span>
                  <div className={styles.highlightText}>
                    <span className={styles.highlightTitle}>{item.title}</span>
                    <span className={styles.highlightSummary}>{item.summary}</span>
                  </div>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`${styles.chevron} ${isSelected ? styles.chevronOpen : ""}`}
                    aria-hidden="true"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
                {isSelected && (
                  <p className={styles.highlightDetail}>{item.detail}</p>
                )}
              </button>
            );
          })}
        </div>

        <div className={styles.guestFooter}>
          <p className={styles.guestText}>Shopping without signing in? You can browse and check out as a guest anytime.</p>
          <div className={styles.guestLinks}>
            <Link href="/shop" className={styles.guestLinkPrimary}>
              Continue shopping
            </Link>
            <Link href="/cart" className={styles.guestLinkSecondary}>
              View cart
            </Link>
          </div>
        </div>
      </aside>
    </div>
  );
}
