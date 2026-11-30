"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import LoadingSpinner from "@/components/LoadingSpinner";
import {
  AdminNotificationBell,
  AdminThemeProvider,
  ThemeSwitcher,
  GlobalSearchModal,
  QuickActionMenu,
} from "@/components/admin";
import styles from "./AdminLayout.module.css";

const ADMIN_NAV = [
  { section: "OVERVIEW", links: [{ label: "Sales Analytics", href: "/admin", icon: "📊" }] },
  {
    section: "CATALOGUE",
    links: [
      { label: "Products", href: "/admin/products", icon: "👕" },
      { label: "Categories", href: "/admin/categories", icon: "📂" },
      { label: "Inventory", href: "/admin/inventory", icon: "📦" },
    ],
  },
  {
    section: "SALES",
    links: [
      { label: "Orders", href: "/admin/orders", icon: "📑" },
      { label: "Payments", href: "/admin/payments", icon: "💳" },
      { label: "Returns & Refunds", href: "/admin/returns", icon: "↩️" },
      { label: "Coupons", href: "/admin/coupons", icon: "🏷️" },
    ],
  },
  { section: "CUSTOMERS", links: [{ label: "All Customers", href: "/admin/customers", icon: "👥" }] },
  {
    section: "STOREFRONT",
    links: [{ label: "Content & Inquiries", href: "/admin/content", icon: "📝" }],
  },
  {
    section: "SYSTEM",
    links: [
      { label: "Notifications", href: "/admin/notifications", icon: "🔔" },
      { label: "Admin Users", href: "/admin/users", icon: "👤" },
      { label: "Audit Logs", href: "/admin/audit-logs", icon: "🛡️" },
      { label: "Store Settings", href: "/admin/settings", icon: "⚙️" },
    ],
  },
];

function getInitials(name = "") {
  return (
    name
      .replace(/\(.*?\)/g, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join("") || "A"
  );
}

export default function AdminLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isAdmin, loading, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!isAuthenticated) {
      router.replace("/login");
    } else if (!isAdmin) {
      router.replace("/account");
    }
  }, [loading, isAuthenticated, isAdmin, router]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (loading || !isAuthenticated || !isAdmin) {
    return (
      <div className={styles.guardScreen}>
        <LoadingSpinner
          size="lg"
          label={loading ? "Verifying administrator session…" : "Redirecting…"}
        />
        <p className={styles.guardText}>
          {loading
            ? "Verifying administrator access…"
            : !isAuthenticated
            ? "Authentication required. Redirecting to sign in…"
            : "Access restricted. Redirecting to your account…"}
        </p>
      </div>
    );
  }

  const initials = getInitials(user?.fullName || user?.name || user?.email);
  const roleLabel = (user?.role || "admin").toUpperCase();

  return (
    <AdminThemeProvider>
      <div className={styles.wrapper}>
        {/* ── Top Bar ── */}
        <header className={styles.topbar}>
          <div className={styles.brandRow}>
            <button
              type="button"
              className={styles.hamburgerBtn}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? "✕" : "☰"}
            </button>
            <Link href="/admin" className={styles.brandLogo}>
              <span className={styles.logoBadge}>BH</span>
              <span className={styles.brandTitle}>Admin Console</span>
            </Link>
            <span className={styles.roleTag}>{roleLabel}</span>
          </div>

          <div className={styles.topbarSearchWrap}>
            <GlobalSearchModal />
          </div>

          <div className={styles.userControls}>
            <QuickActionMenu />
            <ThemeSwitcher />
            <AdminNotificationBell />
            <Link href="/" className={styles.storefrontLink}>
              &larr; Storefront
            </Link>
            <div className={styles.avatar} title={user?.email || "Administrator"}>
              {initials}
            </div>
            <button type="button" onClick={logout} className={styles.logoutBtn}>
              Sign Out
            </button>
          </div>
        </header>

        <div className={styles.body}>
        {/* Mobile backdrop */}
        {mobileMenuOpen && (
          <div
            className={styles.sidebarBackdrop}
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* ── Sidebar ── */}
        <aside
          className={`${styles.sidebar} ${mobileMenuOpen ? styles.sidebarOpen : ""} ${
            sidebarCollapsed ? styles.sidebarCollapsed : ""
          }`}
        >
          <button
            type="button"
            className={styles.collapseToggleBtn}
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <span>{sidebarCollapsed ? "»" : "«"}</span>
            <span className={styles.collapseLabel}>
              {sidebarCollapsed ? "Expand" : "Collapse Sidebar"}
            </span>
          </button>

          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            className={styles.mobileStorefrontLink}
          >
            &larr; View Storefront
          </Link>
          {ADMIN_NAV.map((group) => (
            <div key={group.section} className={styles.sidebarSection}>
              <span className={styles.sidebarHeading}>{group.section}</span>
              <nav className={styles.nav}>
                {group.links.map((link) => {
                  const isActive = pathname === link.href;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      title={sidebarCollapsed ? link.label : undefined}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`${styles.navItem} ${isActive ? styles.navItemActive : ""}`}
                    >
                      <span className={styles.navIcon}>{link.icon}</span>
                      <span className={styles.navLabel}>{link.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          ))}

          <div className={styles.complianceCard}>
            <h4>MongoDB Production Store</h4>
            <p>Single Source of Truth</p>
            <p>Audit logging: Immutable</p>
          </div>
        </aside>

      {/* ── Main Content Area ── */}
        <main className={styles.mainContent}>{children}</main>
      </div>
    </div>
    </AdminThemeProvider>
  );
}
