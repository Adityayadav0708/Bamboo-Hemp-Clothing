"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { StatCard, StatusBadge, CsvExportButton, TableSkeleton, AdminUrlSync } from "@/components/admin";
import styles from "../admin.module.css";

function toSlug(val = "") {
  return String(val)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const EMPTY_FORM = {
  name: "",
  slug: "",
  description: "",
  bannerImage: "",
  cardImage: "",
  displayOrder: 0,
  isActive: true,
};

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [toast, setToast] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const loadCategories = useCallback(async () => {
    setLoading(true);
    const res = await api.getAdminCategories();
    if (res?.success) {
      setCategories(res.data || []);
    } else {
      showToast(res?.error?.message || "Failed to load categories.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => loadCategories());
  }, [loadCategories]);

  const openCreateModal = () => {
    setEditingId(null);
    setSlugTouched(false);
    setForm({ ...EMPTY_FORM, displayOrder: categories.length + 1 });
    setModalOpen(true);
  };

  const openEditModal = (cat) => {
    setEditingId(cat._id);
    setSlugTouched(true);
    setForm({
      name: cat.name || "",
      slug: cat.slug || "",
      description: cat.description || "",
      bannerImage: cat.bannerImage || "",
      cardImage: cat.cardImage || "",
      displayOrder: Number(cat.displayOrder || 0),
      isActive: cat.isActive !== false,
    });
    setModalOpen(true);
  };

  const handleNameChange = (val) => {
    setForm((prev) => ({
      ...prev,
      name: val,
      slug: !slugTouched ? toSlug(val) : prev.slug,
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast("Category name is required.");
      return;
    }
    setSaving(true);
    const payload = {
      ...form,
      name: form.name.trim(),
      slug: toSlug(form.slug || form.name),
      displayOrder: Number(form.displayOrder) || 0,
    };
    const res = editingId
      ? await api.updateCategory(editingId, payload)
      : await api.createCategory(payload);
    setSaving(false);

    if (res?.success) {
      showToast(editingId ? "Category updated ✓" : "Category created ✓");
      setModalOpen(false);
      loadCategories();
    } else {
      showToast(res?.error?.message || "Could not save category.");
    }
  };

  const handleToggleActive = async (cat) => {
    const res = await api.updateCategory(cat._id, { isActive: cat.isActive === false });
    if (res?.success) {
      showToast(`Category "${cat.name}" ${cat.isActive === false ? "activated" : "deactivated"} ✓`);
      loadCategories();
    } else {
      showToast(res?.error?.message || "Failed to toggle category status.");
    }
  };

  const filtered = categories.filter((c) => {
    const matchStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && c.isActive !== false) ||
      (statusFilter === "inactive" && c.isActive === false);
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      (c.name || "").toLowerCase().includes(q) ||
      (c.slug || "").toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const activeCount = categories.filter((c) => c.isActive !== false).length;
  const totalMappedProducts = categories.reduce((acc, c) => acc + Number(c.productCount || 0), 0);

  return (
    <div className={styles.pageWrapper}>
      <AdminUrlSync onSearch={setSearch} onActionNew={openCreateModal} />
      {toast && <div className={styles.toastNotice}>{toast}</div>}

      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.title}>Categories</h1>
          <p className={styles.subtitle}>
            Manage storefront navigation collections, sort order, imagery, and visibility.
          </p>
        </div>
        <div className={styles.actionGroup}>
          <CsvExportButton
            headers={["Category Name", "Slug", "Display Order", "Products", "Active"]}
            rows={filtered.map((c) => [
              c.name,
              c.slug,
              c.displayOrder ?? 0,
              c.productCount ?? 0,
              c.isActive !== false ? "Yes" : "No",
            ])}
            filename={`bamboo-hemp-categories-${new Date().toISOString().slice(0, 10)}.csv`}
            label="⬇ Export CSV"
          />
          <button type="button" className={styles.btnPrimary} onClick={openCreateModal}>
            + New Category
          </button>
        </div>
      </div>

      <div className={styles.kpiGrid}>
        <StatCard label="Total Categories" value={categories.length} tone="primary" />
        <StatCard label="Active Collections" value={activeCount} tone="success" />
        <StatCard label="Inactive Collections" value={categories.length - activeCount} tone="alert" />
        <StatCard label="Category Product Links" value={totalMappedProducts} />
      </div>

      <div className={styles.filterRow}>
        <input
          type="text"
          className={styles.searchInput}
          placeholder="Search category name or slug..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={styles.filterSelect}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter category status"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : filtered.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}>📂</div>
          <h3>No categories found</h3>
          <p>Create a category or adjust your active filters.</p>
        </div>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Category</th>
                <th>Slug</th>
                <th>Order</th>
                <th>Products</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c._id}>
                  <td>
                    <div className={styles.custName}>{c.name}</div>
                    {c.description && (
                      <div className={styles.custCity} style={{ maxWidth: 320 }}>
                        {c.description.slice(0, 75)}
                        {c.description.length > 75 ? "…" : ""}
                      </div>
                    )}
                  </td>
                  <td>
                    <code className={styles.skuCode}>/{c.slug}</code>
                  </td>
                  <td>{c.displayOrder ?? 0}</td>
                  <td>{c.productCount ?? 0}</td>
                  <td>
                    <StatusBadge status={c.isActive !== false ? "active" : "archived"} />
                  </td>
                  <td>
                    <div className={styles.actionGroup} style={{ justifyContent: "flex-end" }}>
                      <button type="button" className={styles.btnSmall} onClick={() => openEditModal(c)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className={`${styles.btnSmall} ${c.isActive !== false ? styles.btnDanger : ""}`}
                        onClick={() => handleToggleActive(c)}
                      >
                        {c.isActive !== false ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true" onClick={() => setModalOpen(false)}>
          <div className={styles.modalBox} style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>{editingId ? "Edit Category" : "Create Category"}</h2>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setModalOpen(false)}
                aria-label="Close category modal"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSave}>
              <div className={styles.modalBody}>
                <div className={styles.formGrid2}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Category Name *</label>
                    <input
                      type="text"
                      required
                      className={styles.formInput}
                      value={form.name}
                      onChange={(e) => handleNameChange(e.target.value)}
                      placeholder="e.g. Loungewear & Pajamas"
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>URL Slug *</label>
                    <input
                      type="text"
                      required
                      className={styles.formInput}
                      value={form.slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setForm((prev) => ({ ...prev, slug: toSlug(e.target.value) }));
                      }}
                      placeholder="loungewear-pajamas"
                    />
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Description</label>
                  <textarea
                    rows={3}
                    className={styles.formInput}
                    value={form.description}
                    onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="Breathable organic bamboo-hemp essentials crafted for daily comfort..."
                  />
                </div>

                <div className={styles.formGrid2}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Banner Image URL</label>
                    <input
                      type="text"
                      className={styles.formInput}
                      value={form.bannerImage}
                      onChange={(e) => setForm((prev) => ({ ...prev, bannerImage: e.target.value }))}
                      placeholder="https://... or /images/..."
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Card Image URL</label>
                    <input
                      type="text"
                      className={styles.formInput}
                      value={form.cardImage}
                      onChange={(e) => setForm((prev) => ({ ...prev, cardImage: e.target.value }))}
                      placeholder="https://... or /images/..."
                    />
                  </div>
                </div>

                <div className={styles.formGrid2}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Display Order</label>
                    <input
                      type="number"
                      min={0}
                      className={styles.formInput}
                      value={form.displayOrder}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, displayOrder: Number(e.target.value) || 0 }))
                      }
                    />
                  </div>
                  <div className={styles.formGroup} style={{ justifyContent: "flex-end" }}>
                    <label className={styles.checkboxLabel}>
                      <input
                        type="checkbox"
                        checked={form.isActive}
                        onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                      />
                      Visible on Storefront (Active)
                    </label>
                  </div>
                </div>
              </div>

              <div className={styles.modalFooter}>
                <span />
                <div className={styles.actionGroup}>
                  <button type="button" className={styles.btnSecondary} onClick={() => setModalOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className={styles.btnPrimary} disabled={saving}>
                    {saving ? "Saving…" : editingId ? "Save Changes" : "Create Category"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
