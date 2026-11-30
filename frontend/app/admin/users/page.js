"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { StatCard, StatusBadge, TableSkeleton } from "@/components/admin";
import styles from "../admin.module.css";

const ROLE_OPTIONS = ["customer", "staff", "admin"];

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [roleCounts, setRoleCounts] = useState({ total: 0, admin: 0, staff: 0, customer: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [pendingDraft, setPendingDraft] = useState({});
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [toast, setToast] = useState("");

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const params = {};
    if (roleFilter !== "all") params.role = roleFilter;
    if (search.trim()) params.search = search.trim();

    const res = await api.getAdminUsers(params);
    if (res?.success) {
      setUsers(res.data || []);
      if (res.roleCounts) setRoleCounts(res.roleCounts);
    } else {
      showToast(res?.error?.message || "Failed to load user directory.");
    }
    setLoading(false);
  }, [roleFilter, search]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadUsers();
    }, 150);
    return () => clearTimeout(t);
  }, [loadUsers]);

  const handleConfirmRoleChange = async () => {
    if (!confirmTarget) return;
    const { user, nextRole } = confirmTarget;
    setSavingId(user._id);
    const res = await api.updateAdminUserRole(user._id, nextRole);
    setSavingId(null);
    setConfirmTarget(null);

    if (res?.success) {
      showToast(`Updated ${user.email} to role "${nextRole}" ✓`);
      setPendingDraft((prev) => {
        const copy = { ...prev };
        delete copy[user._id];
        return copy;
      });
      loadUsers();
    } else {
      showToast(res?.error?.message || "Role update rejected.");
    }
  };

  return (
    <div className={styles.pageWrapper}>
      {toast && <div className={styles.toastNotice}>{toast}</div>}

      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.title}>Admin Users &amp; Roles</h1>
          <p className={styles.subtitle}>
            Assign administrator and staff roles safely. Self-demotion and removing the last admin are blocked.
          </p>
        </div>
      </div>

      <div className={styles.kpiGrid}>
        <StatCard label="Total Accounts" value={roleCounts.total ?? users.length} tone="primary" />
        <StatCard label="Administrators" value={roleCounts.admin ?? 0} tone="success" />
        <StatCard label="Staff Members" value={roleCounts.staff ?? 0} tone="alert" />
        <StatCard label="Customers" value={roleCounts.customer ?? 0} />
      </div>

      <div className={styles.tabsBar}>
        {["all", "admin", "staff", "customer"].map((roleTab) => (
          <button
            key={roleTab}
            type="button"
            className={`${styles.pillTab} ${roleFilter === roleTab ? styles.pillTabActive : ""}`}
            onClick={() => setRoleFilter(roleTab)}
          >
            {roleTab === "all" ? "All Roles" : roleTab.charAt(0).toUpperCase() + roleTab.slice(1)} (
            {roleTab === "all" ? roleCounts.total : roleCounts[roleTab] ?? 0})
          </button>
        ))}
      </div>

      <div className={styles.filterRow}>
        <input
          type="text"
          className={styles.searchInput}
          placeholder="Search name, email, or phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : users.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}>🛡️</div>
          <h3>No matching accounts</h3>
          <p>No user accounts match your current search or role filter.</p>
        </div>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>User</th>
                <th>Current Role</th>
                <th>Phone</th>
                <th>Joined</th>
                <th style={{ textAlign: "right" }}>Assign Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const selectedRole = pendingDraft[u._id] ?? u.role;
                const changed = selectedRole !== u.role;
                return (
                  <tr key={u._id}>
                    <td>
                      <div className={styles.custName}>{u.fullName || "User"}</div>
                      <div className={styles.custCity}>{u.email}</div>
                    </td>
                    <td>
                      <StatusBadge status={u.role} />
                    </td>
                    <td>{u.phone || "—"}</td>
                    <td className={styles.custCity}>
                      {u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN") : "—"}
                    </td>
                    <td>
                      <div className={styles.actionGroup} style={{ justifyContent: "flex-end" }}>
                        <select
                          className={styles.filterSelect}
                          aria-label={`Select role for ${u.email}`}
                          value={selectedRole}
                          onChange={(e) =>
                            setPendingDraft((prev) => ({ ...prev, [u._id]: e.target.value }))
                          }
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className={styles.btnSmall}
                          disabled={!changed || savingId === u._id}
                          onClick={() => setConfirmTarget({ user: u, nextRole: selectedRole })}
                        >
                          {savingId === u._id ? "Updating…" : "Apply"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {confirmTarget && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true" onClick={() => setConfirmTarget(null)}>
          <div className={styles.modalBox} style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Confirm Role Change</h2>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setConfirmTarget(null)}
                aria-label="Close role confirmation"
              >
                ×
              </button>
            </div>
            <div className={styles.modalBody}>
              <p style={{ margin: 0, fontSize: "0.92rem", color: "var(--admin-text)", lineHeight: 1.55 }}>
                Change role for <strong>{confirmTarget.user.email}</strong> from{" "}
                <code>{confirmTarget.user.role}</code> to <code>{confirmTarget.nextRole}</code>?
              </p>
              <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--admin-text-muted)" }}>
                This action is logged in the immutable Audit Log and immediately updates access permissions.
              </p>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className={styles.actionGroup}>
                <button type="button" className={styles.btnSecondary} onClick={() => setConfirmTarget(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={Boolean(savingId)}
                  onClick={handleConfirmRoleChange}
                >
                  Confirm Update
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
