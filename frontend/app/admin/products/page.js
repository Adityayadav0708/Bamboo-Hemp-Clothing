"use client";
import { useState, useEffect, useRef, useMemo } from "react";
import Image from "next/image";
import { api, formatRupees, sortAdminImages } from "@/lib/api";
import { TableSkeleton, AdminUrlSync } from "@/components/admin";
import ProductModal from "./ProductModal";
import styles from "../admin.module.css";

const PAGE_SIZE = 10;

function resequenceImages(list) {
  return (Array.isArray(list) ? list : [])
    .filter((img) => Boolean(img?.url))
    .map((img, idx) => ({
      url: img.url,
      publicId: img.publicId || "",
      altText: img.altText || "",
      isPrimary: idx === 0,
      sortOrder: idx,
    }));
}

export default function AdminProductsPage() {
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editPrice, setEditPrice] = useState("");
  const [notice, setNotice] = useState("");

  // Filters, search, sort & pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterFabric, setFilterFabric] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterStock, setFilterStock] = useState("all");
  const [filterPrice, setFilterPrice] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [currentPage, setCurrentPage] = useState(1);

  // Selection & confirmations
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkCategorySlug, setBulkCategorySlug] = useState("");
  const [confirmAction, setConfirmAction] = useState(null); // { title, message, onConfirm }

  // Product Create/Edit Modal
  const [productModalState, setProductModalState] = useState(null); // { mode: 'create'|'edit', product }

  // Photo Manager Modal State
  const [editingPhotosProd, setEditingPhotosProd] = useState(null);
  const [draftImages, setDraftImages] = useState([]);
  const [cloudinaryStatus, setCloudinaryStatus] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [savingPhotos, setSavingPhotos] = useState(false);
  const [manualUrl, setManualUrl] = useState("");
  const [modalError, setModalError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const refreshData = async () => {
    const fresh = await api.syncWithBackend();
    if (fresh) setData(fresh);
    else setData(api.getAdminData());
  };

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setData(api.getAdminData());
    });
    api.syncWithBackend().then((fresh) => {
      if (active && fresh) setData(fresh);
    });
    api.getCategories().then((res) => {
      if (active && res?.success && Array.isArray(res.data)) {
        setCategories(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const showToast = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3500);
  };

  const handleStartEdit = (p) => {
    setEditingId(p.id);
    setEditPrice((p.pricePaise / 100).toString());
  };

  const handleSavePrice = async (productId) => {
    const val = parseFloat(editPrice);
    if (Number.isNaN(val) || val <= 0) return;
    const res = await api.updateProductPrice(productId, val);
    setEditingId(null);
    if (res?.success) {
      await refreshData();
      showToast(`Price updated to ₹${val} and saved to MongoDB ✓`);
    } else {
      setData(api.getAdminData());
      showToast(res?.error?.message || "Price saved locally (backend offline).");
    }
  };

  const handlePublishRestore = async (p) => {
    const res = await api.publishProduct(p.id || p.slug);
    if (res?.success) {
      await refreshData();
      showToast(`"${p.name}" is now active ✓`);
    } else {
      showToast("Failed to publish product.");
    }
  };

  const handleArchiveConfirm = (p) => {
    setConfirmAction({
      title: "Archive Product",
      message: `Are you sure you want to archive "${p.name}"? It will be hidden from customers on the storefront.`,
      confirmLabel: "Archive Product",
      onConfirm: async () => {
        const res = await api.archiveProduct(p.id || p.slug);
        setConfirmAction(null);
        if (res?.success) {
          await refreshData();
          showToast(`"${p.name}" archived ✓`);
        } else {
          showToast("Failed to archive product.");
        }
      },
    });
  };

  const handleBulkStatus = (status) => {
    if (selectedIds.length === 0) return;
    const execute = async () => {
      const res = await api.bulkUpdateProductStatus(selectedIds, status);
      setConfirmAction(null);
      if (res?.success) {
        setSelectedIds([]);
        await refreshData();
        showToast(`Updated ${selectedIds.length} product(s) to "${status}" ✓`);
      } else {
        showToast("Bulk update failed.");
      }
    };

    if (status === "archived") {
      setConfirmAction({
        title: "Archive Selected Products",
        message: `Archive ${selectedIds.length} selected product(s)? Customers will no longer see them in the storefront.`,
        confirmLabel: `Archive (${selectedIds.length})`,
        onConfirm: execute,
      });
    } else {
      execute();
    }
  };

  const handleBulkCategory = async () => {
    if (selectedIds.length === 0 || !bulkCategorySlug) return;
    const res = await api.bulkUpdateProductCategory({
      ids: selectedIds,
      categorySlug: bulkCategorySlug,
    });
    if (res?.success) {
      const updated = selectedIds.length;
      setSelectedIds([]);
      setBulkCategorySlug("");
      await refreshData();
      showToast(`Reassigned ${updated} product(s) to selected category ✓`);
    } else {
      showToast(res?.error?.message || "Bulk category reassignment failed.");
    }
  };

  // Filtered & sorted products
  const filteredProducts = useMemo(() => {
    if (!data?.products) return [];
    let list = [...data.products];

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name?.toLowerCase().includes(q) ||
          p.slug?.toLowerCase().includes(q) ||
          (p.variants || []).some((v) => v.sku?.toLowerCase().includes(q))
      );
    }

    if (filterCategory !== "all") {
      list = list.filter(
        (p) => p.category === filterCategory || (p.categoryIds || []).includes(filterCategory)
      );
    }

    if (filterFabric !== "all") {
      list = list.filter((p) => (p.fabricType || "").toLowerCase() === filterFabric);
    }

    if (filterStatus !== "all") {
      list = list.filter((p) => (p.status || "active") === filterStatus);
    }

    if (filterStock === "in_stock") {
      list = list.filter((p) => (p.totalStock ?? 0) > 5);
    } else if (filterStock === "low_stock") {
      list = list.filter((p) => (p.totalStock ?? 0) > 0 && (p.totalStock ?? 0) <= 5);
    } else if (filterStock === "out_of_stock") {
      list = list.filter((p) => (p.totalStock ?? 0) <= 0);
    }

    if (filterPrice === "under_1000") {
      list = list.filter((p) => (p.pricePaise || 0) < 100000);
    } else if (filterPrice === "1000_2000") {
      list = list.filter((p) => (p.pricePaise || 0) >= 100000 && (p.pricePaise || 0) <= 200000);
    } else if (filterPrice === "above_2000") {
      list = list.filter((p) => (p.pricePaise || 0) > 200000);
    }

    if (sortBy === "name_asc") list.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === "price_asc") list.sort((a, b) => (a.pricePaise || 0) - (b.pricePaise || 0));
    else if (sortBy === "price_desc") list.sort((a, b) => (b.pricePaise || 0) - (a.pricePaise || 0));
    else if (sortBy === "stock_asc") list.sort((a, b) => (a.totalStock || 0) - (b.totalStock || 0));
    else if (sortBy === "newest") {
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }

    return list;
  }, [data, searchQuery, filterCategory, filterFabric, filterStatus, filterStock, filterPrice, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = filteredProducts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const pageIds = paginatedProducts.map((p) => p.id);
  const allOnPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

  const toggleSelectAllOnPage = () => {
    if (allOnPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectRow = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Photo Manager Handlers
  const handleOpenPhotosModal = (product) => {
    const initial =
      Array.isArray(product.images) && product.images.length > 0
        ? sortAdminImages(product.images)
        : product.image
        ? [{ url: product.image, publicId: "", altText: product.name, isPrimary: true, sortOrder: 0 }]
        : [];
    setEditingPhotosProd(product);
    setDraftImages(resequenceImages(initial));
    setModalError("");
    setManualUrl("");
    setCloudinaryStatus(null);
    api.getCloudinaryStatus().then((res) => {
      if (res?.data) setCloudinaryStatus(res.data);
      else setCloudinaryStatus({ configured: false });
    });
  };

  const handleClosePhotosModal = () => {
    if (uploading || savingPhotos) return;
    setEditingPhotosProd(null);
    setDraftImages([]);
    setModalError("");
    setManualUrl("");
  };

  const handleUploadFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type?.startsWith("image/"));
    if (files.length === 0) {
      setModalError("Please select valid image files (JPG, PNG, WEBP, etc.).");
      return;
    }

    setUploading(true);
    setModalError("");
    const res = await api.uploadProductImages(files, editingPhotosProd?.name || "Bamboo & Hemp");
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";

    if (!res?.success || !Array.isArray(res.data?.images)) {
      setModalError(res?.error?.message || "Cloudinary upload failed.");
      return;
    }

    setDraftImages((prev) => resequenceImages([...prev, ...res.data.images]));
  };

  const handleDropFiles = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (!uploading) handleUploadFiles(e.dataTransfer?.files);
  };

  const handleAddManualUrl = () => {
    const trimmed = manualUrl.trim();
    if (!trimmed) return;
    if (!/^https?:\/\/.+/i.test(trimmed) && !trimmed.startsWith("/")) {
      setModalError("Enter a valid https:// URL or /images/... path.");
      return;
    }
    setModalError("");
    setDraftImages((prev) =>
      resequenceImages([
        ...prev,
        { url: trimmed, publicId: "", altText: editingPhotosProd?.name || "" },
      ])
    );
    setManualUrl("");
  };

  const handleMoveImage = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= draftImages.length) return;
    setDraftImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return resequenceImages(next);
    });
  };

  const handleMakeFirst = (index) => {
    if (index <= 0 || index >= draftImages.length) return;
    setDraftImages((prev) => {
      const next = [...prev];
      const [chosen] = next.splice(index, 1);
      next.unshift(chosen);
      return resequenceImages(next);
    });
  };

  const handleRemoveImage = (index) => {
    setDraftImages((prev) => resequenceImages(prev.filter((_, i) => i !== index)));
  };

  const handleUpdateAltText = (index, value) => {
    setDraftImages((prev) => prev.map((img, i) => (i === index ? { ...img, altText: value } : img)));
  };

  const handleSavePhotos = async () => {
    if (!editingPhotosProd) return;
    if (draftImages.length === 0) {
      setModalError("Keep at least one product photo before saving.");
      return;
    }

    setSavingPhotos(true);
    setModalError("");
    const res = await api.updateProductImages(editingPhotosProd.id, draftImages);
    setSavingPhotos(false);

    if (!res?.success) {
      setModalError(res?.error?.message || "Failed to save photo order.");
      return;
    }

    await refreshData();
    const prodName = editingPhotosProd.name;
    setEditingPhotosProd(null);
    setDraftImages([]);
    showToast(`Saved ${res.images?.length || draftImages.length} photos & slide order for ${prodName}`);
  };

  if (!data) {
    return (
      <div className={styles.container}>
        <TableSkeleton rows={7} cols={6} />
      </div>
    );
  }

  const uniqueCategoryOptions =
    categories.length > 0
      ? categories
      : Array.from(new Set((data.products || []).map((p) => p.category))).map((slug) => ({
          slug,
          name: slug,
        }));

  const statusPillClass = (status) => {
    if (status === "active") return styles.statusActive;
    if (status === "archived") return styles.statusArchived;
    return styles.statusDraft;
  };

  return (
    <div className={styles.container}>
      <AdminUrlSync
        onSearch={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
        }}
        onActionNew={() => setProductModalState({ mode: "create", product: null })}
      />
      {notice && <div className={styles.toastNotice}>{notice}</div>}

      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Products &amp; Variants Management</h1>
          <p className={styles.subtitle}>
            Manage catalogue, variants, Cloudinary photos, pricing, and publish lifecycle.
          </p>
        </div>
        <button
          type="button"
          className={styles.btnPrimary}
          onClick={() => setProductModalState({ mode: "create", product: null })}
        >
          + New Product
        </button>
      </div>

      {/* Filters & Search Toolbar */}
      <div className={styles.filterRow}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search by name, slug, or SKU…"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setCurrentPage(1);
          }}
        />
        <select
          className={styles.filterSelect}
          value={filterCategory}
          onChange={(e) => {
            setFilterCategory(e.target.value);
            setCurrentPage(1);
          }}
          aria-label="Filter by category"
        >
          <option value="all">All Categories</option>
          {uniqueCategoryOptions.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className={styles.filterSelect}
          value={filterFabric}
          onChange={(e) => {
            setFilterFabric(e.target.value);
            setCurrentPage(1);
          }}
          aria-label="Filter by fabric"
        >
          <option value="all">All Fabrics</option>
          <option value="bamboo">Bamboo</option>
          <option value="hemp">Hemp</option>
          <option value="blend">Blend</option>
        </select>
        <select
          className={styles.filterSelect}
          value={filterStatus}
          onChange={(e) => {
            setFilterStatus(e.target.value);
            setCurrentPage(1);
          }}
          aria-label="Filter by status"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <select
          className={styles.filterSelect}
          value={filterStock}
          onChange={(e) => {
            setFilterStock(e.target.value);
            setCurrentPage(1);
          }}
          aria-label="Filter by stock"
        >
          <option value="all">All Stock</option>
          <option value="in_stock">In Stock (&gt;5)</option>
          <option value="low_stock">Low Stock (1–5)</option>
          <option value="out_of_stock">Out of Stock (0)</option>
        </select>
        <select
          className={styles.filterSelect}
          value={filterPrice}
          onChange={(e) => {
            setFilterPrice(e.target.value);
            setCurrentPage(1);
          }}
          aria-label="Filter by price"
        >
          <option value="all">All Prices</option>
          <option value="under_1000">Under ₹1,000</option>
          <option value="1000_2000">₹1,000 – ₹2,000</option>
          <option value="above_2000">Above ₹2,000</option>
        </select>
        <select
          className={styles.filterSelect}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort products"
        >
          <option value="newest">Sort: Newest</option>
          <option value="name_asc">Name: A → Z</option>
          <option value="price_asc">Price: Low → High</option>
          <option value="price_desc">Price: High → Low</option>
          <option value="stock_asc">Stock: Low → High</option>
        </select>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className={styles.bulkBar}>
          <span>{selectedIds.length} product(s) selected</span>
          <div className={styles.actionGroup}>
            <select
              className={styles.filterSelect}
              value={bulkCategorySlug}
              onChange={(e) => setBulkCategorySlug(e.target.value)}
              aria-label="Bulk reassign category"
            >
              <option value="">Reassign category…</option>
              {uniqueCategoryOptions.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={styles.btnSmall}
              disabled={!bulkCategorySlug}
              onClick={handleBulkCategory}
            >
              Set Category
            </button>
            <button type="button" className={styles.btnSmall} onClick={() => handleBulkStatus("active")}>
              Publish Selected
            </button>
            <button type="button" className={styles.btnSmall} onClick={() => handleBulkStatus("draft")}>
              Move to Draft
            </button>
            <button
              type="button"
              className={`${styles.btnSmall} ${styles.btnDanger}`}
              onClick={() => handleBulkStatus("archived")}
            >
              Archive Selected
            </button>
            <button type="button" className={styles.btnSmall} onClick={() => setSelectedIds([])}>
              Clear
            </button>
          </div>
        </div>
      )}

      <div className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>
            Product Catalogue ({filteredProducts.length} of {data.products.length} Items)
          </h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th style={{ width: 36 }}>
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={toggleSelectAllOnPage}
                    aria-label="Select all products on page"
                  />
                </th>
                <th>Product</th>
                <th>Category</th>
                <th>Fabric Composition</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "2rem", color: "#5C6B5C" }}>
                    No products match your search/filters.
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((p) => {
                  const photoCount =
                    Array.isArray(p.images) && p.images.length > 0 ? p.images.length : 1;
                  const thumbSrc = p.image || "/images/products/heelium-men-tee-black.png";
                  const isCustomRemote =
                    thumbSrc.startsWith("http") && !thumbSrc.includes("res.cloudinary.com");
                  const isSelected = selectedIds.includes(p.id);

                  return (
                    <tr key={p.id} className={isSelected ? styles.rowSelected : ""}>
                      <td>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRow(p.id)}
                          aria-label={`Select ${p.name}`}
                        />
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                          <div
                            style={{
                              position: "relative",
                              width: 44,
                              height: 44,
                              borderRadius: 6,
                              overflow: "hidden",
                              background: "#f0ede6",
                              flexShrink: 0,
                            }}
                          >
                            <Image
                              src={thumbSrc}
                              alt={p.name}
                              fill
                              sizes="44px"
                              unoptimized={isCustomRemote}
                              style={{ objectFit: "cover" }}
                            />
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, color: "var(--admin-text)" }}>{p.name}</div>
                            <div style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)" }}>
                              {p.slug} · {p.variantsCount || 1} var · {photoCount} {photoCount === 1 ? "photo" : "photos"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span style={{ fontSize: "0.8125rem", color: "var(--admin-text)" }}>
                          {p.categoryName || p.category}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)" }}>
                          {(p.fabricComposition || [])
                            .map((f) => `${f.percentage}% ${f.material || f.fibre || "Natural"}`)
                            .join(" + ")}
                        </span>
                      </td>
                      <td>
                        {editingId === p.id ? (
                          <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                            <input
                              type="number"
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                              style={{
                                width: "80px",
                                padding: "4px 8px",
                                border: "1px solid #234938",
                                borderRadius: 4,
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => handleSavePrice(p.id)}
                              className={styles.actionBtn}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className={styles.btnSmall}
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <div>
                            <strong>{formatRupees(p.pricePaise)}</strong>
                            {p.compareAtPricePaise > p.pricePaise && (
                              <div
                                style={{
                                  fontSize: "0.75rem",
                                  color: "#8C998C",
                                  textDecoration: "line-through",
                                }}
                              >
                                {formatRupees(p.compareAtPricePaise)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={(p.totalStock ?? 0) <= 5 ? styles.textDanger : ""}
                          style={{ fontWeight: 500 }}
                        >
                          {p.totalStock ?? 0} units
                        </span>
                      </td>
                      <td>
                        <span className={`${styles.statusBadge} ${statusPillClass(p.status)}`}>
                          {p.status}
                        </span>
                      </td>
                      <td>
                        <div className={styles.actionGroup}>
                          <button
                            type="button"
                            className={styles.btnSmall}
                            onClick={() => setProductModalState({ mode: "edit", product: p })}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className={styles.actionBtn}
                            onClick={() => handleOpenPhotosModal(p)}
                          >
                            Photos ({photoCount})
                          </button>
                          <button
                            type="button"
                            className={styles.restockBtn}
                            onClick={() => handleStartEdit(p)}
                          >
                            Edit Price
                          </button>
                          {p.status !== "active" ? (
                            <button
                              type="button"
                              className={`${styles.btnSmall} ${styles.btnSuccess}`}
                              onClick={() => handlePublishRestore(p)}
                            >
                              {p.status === "archived" ? "Restore" : "Publish"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={`${styles.btnSmall} ${styles.btnDanger}`}
                              onClick={() => handleArchiveConfirm(p)}
                            >
                              Archive
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredProducts.length > 0 && (
          <div className={styles.pagination}>
            <span>
              Showing {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredProducts.length)} of {filteredProducts.length} products
            </span>
            <div className={styles.actionGroup}>
              <button
                type="button"
                className={styles.btnSmall}
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(safePage - 1)}
              >
                ← Prev
              </button>
              <span>
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                className={styles.btnSmall}
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(safePage + 1)}
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Full Product Modal */}
      {productModalState && (
        <ProductModal
          mode={productModalState.mode}
          product={productModalState.product}
          categories={categories}
          onClose={() => setProductModalState(null)}
          onSaved={async (msg) => {
            setProductModalState(null);
            await refreshData();
            showToast(msg);
          }}
        />
      )}

      {/* Confirmation Dialog for Destructive Actions */}
      {confirmAction && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmAction(null)}
        >
          <div className={styles.modalBox} style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>{confirmAction.title}</h2>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setConfirmAction(null)}
                aria-label="Close confirmation"
              >
                ×
              </button>
            </div>
            <div className={styles.modalBody}>
              <p style={{ margin: 0, color: "#3A4A3A", fontSize: "0.9rem" }}>{confirmAction.message}</p>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className={styles.actionGroup}>
                <button type="button" className={styles.btnSecondary} onClick={() => setConfirmAction(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={`${styles.btnPrimary} ${styles.btnDangerFull}`}
                  onClick={confirmAction.onConfirm}
                >
                  {confirmAction.confirmLabel || "Confirm"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cloudinary Photo Manager Modal */}
      {editingPhotosProd && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="photo-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClosePhotosModal();
          }}
        >
          <div className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <div>
                <h2 id="photo-modal-title" className={styles.modalTitle}>
                  Manage Photos — {editingPhotosProd.name}
                </h2>
                <p className={styles.modalSubtitle}>
                  Upload multiple photos via Cloudinary and choose which image shows first when customers slide.
                </p>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={handleClosePhotosModal}
                aria-label="Close photo manager"
              >
                ×
              </button>
            </div>

            <div className={styles.modalBody}>
              {cloudinaryStatus && (
                <div
                  className={
                    cloudinaryStatus.configured ? styles.statusBannerReady : styles.statusBannerWarn
                  }
                >
                  {cloudinaryStatus.configured ? (
                    <span>
                      Cloudinary connected ({cloudinaryStatus.cloudName} / {cloudinaryStatus.folder})
                    </span>
                  ) : (
                    <span>
                      Cloudinary env vars are not set yet in <code>backend/.env</code> (
                      <code>CLOUDINARY_CLOUD_NAME</code>, <code>CLOUDINARY_API_KEY</code>,{" "}
                      <code>CLOUDINARY_API_SECRET</code>). Uploads need these set; you can still reorder
                      existing photos or add URLs below.
                    </span>
                  )}
                </div>
              )}

              <div
                className={`${styles.uploadZone} ${isDragging ? styles.uploadZoneDragging : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDropFiles}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className={styles.hiddenInput}
                  onChange={(e) => handleUploadFiles(e.target.files)}
                />
                <div className={styles.uploadZoneText}>
                  <strong>
                    {uploading ? "Uploading images to Cloudinary..." : "Drop product photos here or browse"}
                  </strong>
                  <span>Select up to 10 images at once (JPG, PNG, WEBP, AVIF, max 8 MB each)</span>
                </div>
                <button
                  type="button"
                  className={styles.actionBtn}
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploading ? "Uploading..." : "Upload Photos"}
                </button>
              </div>

              <div className={styles.urlAddRow}>
                <input
                  type="text"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  placeholder="Or paste image URL (https://... or /images/...)"
                  className={styles.urlInput}
                />
                <button
                  type="button"
                  className={styles.restockBtn}
                  onClick={handleAddManualUrl}
                  disabled={!manualUrl.trim()}
                >
                  Add URL
                </button>
              </div>

              {modalError && <div className={styles.modalError}>{modalError}</div>}

              <div className={styles.photoGrid}>
                {draftImages.map((img, idx) => (
                  <div
                    key={`${img.url}-${idx}`}
                    className={`${styles.photoCard} ${idx === 0 ? styles.photoCardPrimary : ""}`}
                  >
                    <div className={styles.photoPreviewWrap}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt={img.altText || `${editingPhotosProd.name} photo ${idx + 1}`}
                        className={styles.photoPreviewImg}
                      />
                      <span
                        className={
                          idx === 0 ? styles.photoBadgePrimary : styles.photoBadgeOrder
                        }
                      >
                        {idx === 0 ? "#1 Shows First" : `#${idx + 1}`}
                      </span>
                    </div>

                    <input
                      type="text"
                      value={img.altText}
                      onChange={(e) => handleUpdateAltText(idx, e.target.value)}
                      placeholder="Alt text (optional)"
                      className={styles.altInput}
                      aria-label={`Alt text for photo ${idx + 1}`}
                    />

                    <div className={styles.photoCardActions}>
                      <div className={styles.moveBtns}>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => handleMoveImage(idx, -1)}
                          disabled={idx === 0}
                          title="Move earlier"
                          aria-label={`Move photo ${idx + 1} earlier`}
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => handleMoveImage(idx, 1)}
                          disabled={idx === draftImages.length - 1}
                          title="Move later"
                          aria-label={`Move photo ${idx + 1} later`}
                        >
                          →
                        </button>
                      </div>

                      {idx > 0 && (
                        <button
                          type="button"
                          className={styles.firstBtn}
                          onClick={() => handleMakeFirst(idx)}
                        >
                          Show First
                        </button>
                      )}

                      <button
                        type="button"
                        className={styles.removeBtn}
                        onClick={() => handleRemoveImage(idx)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.modalFooter}>
              <span className={styles.footerHint}>
                {draftImages.length} {draftImages.length === 1 ? "photo" : "photos"} in slide gallery
              </span>
              <div className={styles.actionGroup}>
                <button
                  type="button"
                  className={styles.restockBtn}
                  onClick={handleClosePhotosModal}
                  disabled={uploading || savingPhotos}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.actionBtnSuccess}
                  onClick={handleSavePhotos}
                  disabled={uploading || savingPhotos || draftImages.length === 0}
                >
                  {savingPhotos ? "Saving..." : "Save Photos & Order"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
