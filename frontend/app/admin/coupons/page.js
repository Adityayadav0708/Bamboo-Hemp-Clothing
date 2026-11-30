"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import { api } from "@/lib/api";
import { TableSkeleton, AdminUrlSync } from "@/components/admin";
import styles from "../admin.module.css";

const EMPTY_COUPON = {
  code: "",
  type: "percent",
  value: "",
  description: "",
  minCartValue: "",
  maxDiscount: "",
  startDate: "",
  endDate: "",
  usageLimit: "",
  perCustomerLimit: "1",
  isActive: true,
};

export default function CouponsPage() {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [toast, setToast] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [form, setForm] = useState(EMPTY_COUPON);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirmDeactivate, setConfirmDeactivate] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const fetchCoupons = useCallback(async () => {
    const res = await api.getCoupons();
    setCoupons(res?.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    api.getCoupons().then((res) => {
      if (!active) return;
      setCoupons(res?.data || []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !saving) {
        setShowModal(false);
        setConfirmDeactivate(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saving]);

  const isExpired = (c) => Boolean(c.endDate && new Date(c.endDate) < new Date());

  const filteredCoupons = useMemo(() => {
    return coupons.filter((c) => {
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matchCode = c.code?.toLowerCase().includes(q);
        const matchDesc = c.description?.toLowerCase().includes(q);
        if (!matchCode && !matchDesc) return false;
      }
      const expired = isExpired(c);
      if (statusFilter === "active") return c.isActive && !expired;
      if (statusFilter === "inactive") return !c.isActive;
      if (statusFilter === "expired") return expired;
      return true;
    });
  }, [coupons, search, statusFilter]);

  const stats = useMemo(() => {
    const total = coupons.length;
    const activeCount = coupons.filter((c) => c.isActive && !isExpired(c)).length;
    const totalUsed = coupons.reduce((sum, c) => sum + (c.usedCount || 0), 0);
    return { total, activeCount, totalUsed };
  }, [coupons]);

  const openCreate = () => {
    setEditingCoupon(null);
    setForm(EMPTY_COUPON);
    setFormError("");
    setShowModal(true);
  };

  const openEdit = (coupon) => {
    setEditingCoupon(coupon);
    setFormError("");
    setForm({
      code: coupon.code,
      type: coupon.type,
      value: String(coupon.value),
      description: coupon.description || "",
      minCartValue: coupon.minCartValue ? String(coupon.minCartValue) : "",
      maxDiscount: coupon.maxDiscount ? String(coupon.maxDiscount) : "",
      startDate: coupon.startDate ? coupon.startDate.slice(0, 10) : "",
      endDate: coupon.endDate ? coupon.endDate.slice(0, 10) : "",
      usageLimit: coupon.usageLimit ? String(coupon.usageLimit) : "",
      perCustomerLimit: String(coupon.perCustomerLimit ?? 1),
      isActive: coupon.isActive,
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError("");
    const valNum = Number(form.value);
    if (!valNum || valNum <= 0) {
      setFormError("Discount value must be greater than 0.");
      return;
    }
    if (form.type === "percent" && valNum > 100) {
      setFormError("Percentage discount cannot exceed 100%.");
      return;
    }

    setSaving(true);
    const payload = {
      ...form,
      value: valNum,
      minCartValue: form.minCartValue ? Number(form.minCartValue) : 0,
      maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : 0,
      usageLimit: form.usageLimit ? Number(form.usageLimit) : 0,
      perCustomerLimit: Number(form.perCustomerLimit || 1),
      startDate: form.startDate || null,
      endDate: form.endDate || null,
    };

    const res = editingCoupon
      ? await api.updateCoupon(editingCoupon._id, payload)
      : await api.createCoupon(payload);
    setSaving(false);

    if (res?.success) {
      showToast(editingCoupon ? "Coupon updated in MongoDB ✓" : "Coupon created in MongoDB ✓");
      setShowModal(false);
      await fetchCoupons();
    } else {
      setFormError(res?.error?.message || "Failed to save coupon.");
    }
  };

  const handleDeactivate = async () => {
    if (!confirmDeactivate) return;
    const res = await api.deleteCoupon(confirmDeactivate._id);
    setConfirmDeactivate(null);
    if (res?.success) {
      showToast("Coupon deactivated ✓");
      await fetchCoupons();
    } else {
      showToast("Failed to deactivate coupon.");
    }
  };

  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN") : "—");

  return (
    <div className={styles.pageWrapper}>
      <AdminUrlSync onSearch={setSearch} onActionNew={openCreate} />
      {toast && <div className={styles.toastNotice}>{toast}</div>}

      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.title}>Coupons &amp; Discounts</h1>
          <p className={styles.subtitle}>
            Database-driven promotional codes, cart rules, and redemption tracking.
          </p>
        </div>
        <button type="button" className={styles.btnPrimary} onClick={openCreate}>
          + New Coupon
        </button>
      </div>

      {/* Summary Stats */}
      <div className={styles.kpiRow3}>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Total Coupons</span>
          <span className={styles.kpiValue}>{stats.total}</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Active Campaigns</span>
          <span className={styles.kpiValue}>{stats.activeCount}</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Total Redemptions</span>
          <span className={styles.kpiValue}>{stats.totalUsed}</span>
        </div>
      </div>

      {/* Filters */}
      <div className={styles.filterRow}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search by coupon code or description…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={styles.filterSelect}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter coupons by status"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={8} />
      ) : filteredCoupons.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}>🏷️</div>
          <h3>{coupons.length === 0 ? "No coupons created yet" : "No coupons match your filters"}</h3>
          <p>Create promotional coupons (e.g. WELCOME10, FIRST200, FESTIVE20) to boost conversions.</p>
          <button type="button" className={styles.btnPrimary} onClick={openCreate}>
            Create Coupon
          </button>
        </div>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Type</th>
                <th>Value</th>
                <th>Min Cart / Cap</th>
                <th>Validity</th>
                <th>Usage</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCoupons.map((c) => {
                const expired = isExpired(c);
                return (
                  <tr key={c._id}>
                    <td>
                      <code className={styles.couponCode}>{c.code}</code>
                      {c.description && (
                        <div style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)", marginTop: 3 }}>
                          {c.description}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`${styles.badge} ${c.type === "percent" ? styles.badgeBlue : styles.badgeGold}`}>
                        {c.type === "percent" ? "PERCENT %" : "FIXED ₹"}
                      </span>
                    </td>
                    <td>
                      <strong>{c.type === "percent" ? `${c.value}%` : `₹${c.value}`}</strong>
                    </td>
                    <td>
                      <div>{c.minCartValue ? `Min ₹${c.minCartValue}` : "No min"}</div>
                      {c.maxDiscount > 0 && (
                        <div style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)" }}>Cap ₹{c.maxDiscount}</div>
                      )}
                    </td>
                    <td className={expired ? styles.textDanger : ""}>
                      {c.startDate || c.endDate ? (
                        <span style={{ fontSize: "0.8rem" }}>
                          {c.startDate ? fmtDate(c.startDate) : "Any"} → {fmtDate(c.endDate)}
                        </span>
                      ) : (
                        "Always valid"
                      )}
                    </td>
                    <td>
                      {c.usedCount || 0} / {c.usageLimit || "∞"}
                      <div style={{ fontSize: "0.72rem", color: "var(--admin-text-muted)" }}>
                        {c.perCustomerLimit || 1}/customer
                      </div>
                    </td>
                    <td>
                      <span
                        className={`${styles.statusBadge} ${
                          c.isActive && !expired ? styles.statusActive : styles.statusArchived
                        }`}
                      >
                        {c.isActive && !expired ? "Active" : expired ? "Expired" : "Inactive"}
                      </span>
                    </td>
                    <td className={styles.actionCell}>
                      <button type="button" className={styles.btnSmall} onClick={() => openEdit(c)}>
                        Edit
                      </button>
                      {c.isActive && (
                        <button
                          type="button"
                          className={`${styles.btnSmall} ${styles.btnDanger}`}
                          onClick={() => setConfirmDeactivate(c)}
                        >
                          Deactivate
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Modal */}
      {showModal && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setShowModal(false);
          }}
        >
          <div className={styles.modalBox} style={{ maxWidth: 600 }}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>{editingCoupon ? `Edit Coupon — ${editingCoupon.code}` : "Create Coupon"}</h2>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowModal(false)}
                aria-label="Close coupon modal"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSave} className={styles.modalBody}>
              {formError && <div className={styles.modalError}>{formError}</div>}
              <div className={styles.formGrid2}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Coupon Code *</label>
                  <input
                    className={styles.formInput}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. WELCOME10"
                    required
                    disabled={!!editingCoupon}
                    style={{ fontFamily: "monospace", letterSpacing: "0.08em" }}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Discount Type *</label>
                  <select
                    className={styles.formInput}
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (₹)</option>
                  </select>
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Value * {form.type === "percent" ? "(%)" : "(₹)"}</label>
                  <input
                    className={styles.formInput}
                    type="number"
                    min="1"
                    value={form.value}
                    onChange={(e) => setForm({ ...form, value: e.target.value })}
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Min Cart Value (₹)</label>
                  <input
                    className={styles.formInput}
                    type="number"
                    min="0"
                    value={form.minCartValue}
                    onChange={(e) => setForm({ ...form, minCartValue: e.target.value })}
                    placeholder="0 = no minimum"
                  />
                </div>
                {form.type === "percent" && (
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Max Discount Cap (₹)</label>
                    <input
                      className={styles.formInput}
                      type="number"
                      min="0"
                      value={form.maxDiscount}
                      onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
                      placeholder="0 = no cap"
                    />
                  </div>
                )}
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Total Usage Limit</label>
                  <input
                    className={styles.formInput}
                    type="number"
                    min="0"
                    value={form.usageLimit}
                    onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
                    placeholder="0 = unlimited"
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Per Customer Limit</label>
                  <input
                    className={styles.formInput}
                    type="number"
                    min="0"
                    value={form.perCustomerLimit}
                    onChange={(e) => setForm({ ...form, perCustomerLimit: e.target.value })}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Start Date</label>
                  <input
                    className={styles.formInput}
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Expiry Date</label>
                  <input
                    className={styles.formInput}
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  />
                </div>
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Description</label>
                <input
                  className={styles.formInput}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="e.g. 10% off for new customers"
                />
              </div>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                Active (customers can apply this coupon at checkout)
              </label>

              <div className={`${styles.modalFooter} ${styles.modalBodyFooter}`}>
                <span className={styles.footerHint}>Changes save to MongoDB immediately</span>
                <div className={styles.actionGroup}>
                  <button type="button" className={styles.btnSecondary} onClick={() => setShowModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className={styles.btnPrimary} disabled={saving}>
                    {saving ? "Saving…" : editingCoupon ? "Update Coupon" : "Create Coupon"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deactivate Confirm */}
      {confirmDeactivate && (
        <div className={styles.modalBackdrop} onClick={() => setConfirmDeactivate(null)}>
          <div className={styles.modalBox} style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Deactivate Coupon</h2>
              <button type="button" className={styles.modalCloseBtn} onClick={() => setConfirmDeactivate(null)}>
                ×
              </button>
            </div>
            <div className={styles.modalBody}>
              <p style={{ margin: 0 }}>
                Deactivate coupon <strong>{confirmDeactivate.code}</strong>? Customers will no longer be able to apply it.
              </p>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className={styles.actionGroup}>
                <button type="button" className={styles.btnSecondary} onClick={() => setConfirmDeactivate(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={`${styles.btnPrimary} ${styles.btnDangerFull}`}
                  onClick={handleDeactivate}
                >
                  Deactivate
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
