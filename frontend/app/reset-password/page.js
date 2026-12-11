import { Suspense } from "react";
import ResetPasswordForm from "@/components/ResetPasswordForm";
import Breadcrumb from "@/components/Breadcrumb";
import LoadingSpinner from "@/components/LoadingSpinner";

export const metadata = {
  title: "Set New Password – Bamboo & Hemp Everyday Essentials",
  description: "Set a new password for your Bamboo & Hemp account using your secure reset link.",
};

export default function ResetPasswordPage() {
  return (
    <div style={{ backgroundColor: "var(--color-bg-light)", minHeight: "80vh", padding: "var(--space-7) var(--container-pad)" }}>
      <div style={{ maxWidth: "var(--container-max)", margin: "0 auto", marginBottom: "var(--space-6)" }}>
        <Breadcrumb
          items={[
            { label: "Sign In", href: "/login" },
            { label: "Forgot Password", href: "/forgot-password" },
            { label: "Set New Password" },
          ]}
        />
      </div>
      <Suspense fallback={<div style={{ display: "flex", justifyContent: "center", padding: "3rem" }}><LoadingSpinner size="md" /></div>}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
