import LoginForm from "@/components/LoginForm";
import Breadcrumb from "@/components/Breadcrumb";

export const metadata = {
  title: "Sign In – Bamboo & Hemp Everyday Essentials",
  description: "Sign in to track your orders, manage saved delivery addresses, and request 15-day doorstep returns.",
};

export default function LoginPage() {
  return (
    <section
      style={{
        backgroundColor: "var(--color-bg-page)",
        minHeight: "calc(100vh - 140px)",
        padding: "var(--space-7) var(--container-pad) var(--space-12)",
      }}
    >
      <div style={{ maxWidth: "var(--container-max)", margin: "0 auto", marginBottom: "var(--space-6)" }}>
        <Breadcrumb items={[{ label: "Sign In" }]} />
      </div>
      <LoginForm />
    </section>
  );
}
