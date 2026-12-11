"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import FormInput from "@/components/FormInput";
import Button from "@/components/Button";
import LoadingSpinner from "@/components/LoadingSpinner";
import { verifyResetToken, resetPassword } from "@/services/api/authService";
import { validatePassword, validateConfirmPassword } from "@/utils/validators";
import styles from "@/components/ForgotPasswordForm/ForgotPasswordForm.module.css";

export default function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();

  const [checkingToken, setCheckingToken] = useState(Boolean(token));
  const [tokenValid, setTokenValid] = useState(false);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    verifyResetToken(token)
      .then((res) => {
        if (active) setTokenValid(Boolean(res?.valid));
      })
      .finally(() => {
        if (active) setCheckingToken(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmit(e) {
    e.preventDefault();
    const errs = {};
    const pwErr = validatePassword(password);
    const cpwErr = validateConfirmPassword(password, confirmPassword);
    if (pwErr) errs.password = pwErr;
    if (cpwErr) errs.confirmPassword = cpwErr;

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setSubmitError(null);
    setLoading(true);

    try {
      await resetPassword({ token, password });
      setSuccess(true);
    } catch (err) {
      setSubmitError(err?.message || "Failed to update password. Please request a new link.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <span className={styles.badge}>Account Security</span>
        <h1 className={styles.title}>Set New Password</h1>
        <p className={styles.subtitle}>
          Choose a strong password of at least 8 characters for your Bamboo &amp; Hemp account.
        </p>
      </div>

      {checkingToken ? (
        <div className={styles.loadingState}>
          <LoadingSpinner size="md" label="Verifying reset link…" />
        </div>
      ) : success ? (
        <div className={styles.successState}>
          <span className={styles.successIcon} aria-hidden="true">✅</span>
          <h2 className={styles.successHeading}>Password Updated</h2>
          <p className={styles.successMsg}>
            Your password has been reset successfully. You can now sign in with your new credentials.
          </p>
          <div className={styles.successActions}>
            <Button href="/login" variant="primary" size="lg" fullWidth>
              Sign In Now
            </Button>
          </div>
        </div>
      ) : !token || !tokenValid ? (
        <div className={styles.successState}>
          <span className={styles.successIcon} aria-hidden="true">⏱️</span>
          <h2 className={styles.successHeading}>Reset Link Invalid or Expired</h2>
          <p className={styles.successMsg}>
            For your security, password reset links expire after 15 minutes and can only be used once.
          </p>
          <div className={styles.successActions}>
            <Button href="/forgot-password" variant="primary" size="md" fullWidth>
              Request New Reset Link
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          {submitError && <div className={styles.errorBanner} role="alert">{submitError}</div>}

          <FormInput
            id="new-password"
            label="New Password"
            type="password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setFieldErrors((p) => ({ ...p, password: null }));
              setSubmitError(null);
            }}
            error={fieldErrors.password}
            required
            autoComplete="new-password"
          />

          <FormInput
            id="confirm-password"
            label="Confirm New Password"
            type="password"
            placeholder="Re-enter your new password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              setFieldErrors((p) => ({ ...p, confirmPassword: null }));
              setSubmitError(null);
            }}
            error={fieldErrors.confirmPassword}
            required
            autoComplete="new-password"
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={loading}
            disabled={loading}
          >
            Update Password
          </Button>
        </form>
      )}

      <div className={styles.footer}>
        <Link href="/login" className={styles.backLink}>
          ← Back to Sign In
        </Link>
      </div>
    </div>
  );
}
