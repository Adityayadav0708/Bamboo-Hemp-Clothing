"use client";
import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import styles from "../admin.module.css";

function toSlug(val = "") {
  return val
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const DEFAULT_CATEGORIES = [
  { slug: "bamboo-tshirts", name: "Bamboo T-Shirts" },
  { slug: "hemp-tshirts", name: "Hemp T-Shirts" },
  { slug: "mens-innerwear", name: "Men's Innerwear" },
  { slug: "womens-innerwear", name: "Women's Innerwear" },
];

const EMPTY_VARIANT = {
  size: "M",
  colorName: "Pitch Black",
  colorHex: "#1A201A",
  sku: "",
  price: "990",
  mrp: "1499",
  inventoryCount: "25",
  isActive: true,
};

export default function ProductModal({ mode = "create", product = null, categories = [], onClose, onSaved }) {
  const isEdit = mode === "edit" && Boolean(product);
  const catOptions = categories.length > 0 ? categories : DEFAULT_CATEGORIES;

  const [tab, setTab] = useState("basic");
  const [slugEdited, setSlugEdited] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState(product?.name || "");
  const [slug, setSlug] = useState(product?.slug || "");
  const [categoryId, setCategoryId] = useState(
    product?.categoryIds?.[0] || product?.category || catOptions[0]?.slug || "bamboo-tshirts"
  );
  const [fabricType, setFabricType] = useState(product?.fabricType || "bamboo");
  const [status, setStatus] = useState(product?.status || "active");
  const [badge, setBadge] = useState(product?.badge || "");
  const [shortDescription, setShortDescription] = useState(product?.shortDescription || "");
  const [description, setDescription] = useState(product?.description || "");
  const [materialDetails, setMaterialDetails] = useState(product?.materialDetails || "");
  const [careText, setCareText] = useState(
    Array.isArray(product?.careInstructions) ? product.careInstructions.join("\n") : ""
  );
  const [imageUrl, setImageUrl] = useState(product?.images?.[0]?.url || product?.image || "");

  const [composition, setComposition] = useState(() => {
    if (Array.isArray(product?.fabricComposition) && product.fabricComposition.length > 0) {
      return product.fabricComposition.map((f) => ({
        fibre: f.fibre || f.material || "Organic Bamboo Viscose",
        percentage: String(f.percentage || 0),
      }));
    }
    return [
      { fibre: "Organic Bamboo Viscose", percentage: "95" },
      { fibre: "Elastane", percentage: "5" },
    ];
  });

  const [variants, setVariants] = useState(() => {
    if (Array.isArray(product?.variants) && product.variants.length > 0) {
      return product.variants.map((v) => ({
        _id: v._id,
        size: v.size || "M",
        colorName: v.color?.name || v.colour?.name || "Natural Sand",
        colorHex: v.color?.hex || v.colour?.hex || "#244B3C",
        sku: v.sku || "",
        price: String(v.price ?? Math.round((product?.pricePaise || 99000) / 100)),
        mrp: String(v.mrp ?? Math.round((product?.compareAtPricePaise || 149900) / 100)),
        inventoryCount: String(v.inventoryCount ?? v.stockQuantity ?? 25),
        isActive: v.isActive !== false,
      }));
    }
    return [
      {
        ...EMPTY_VARIANT,
        price: String(Math.round((product?.pricePaise || 99000) / 100)),
        mrp: String(Math.round((product?.compareAtPricePaise || 149900) / 100)),
        sku: product?.slug ? `BH-${product.slug.slice(0, 6).toUpperCase()}-M` : "BH-NEW-BLK-M",
      },
    ];
  });

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const handleNameChange = (val) => {
    setName(val);
    if (!slugEdited) {
      const nextSlug = toSlug(val);
      setSlug(nextSlug);
      if (!isEdit && variants.length === 1 && !variants[0].sku.startsWith("BH-CUSTOM")) {
        setVariants((prev) =>
          prev.map((v, idx) =>
            idx === 0
              ? { ...v, sku: nextSlug ? `BH-${nextSlug.slice(0, 5).toUpperCase()}-${v.size}` : v.sku }
              : v
          )
        );
      }
    }
  };

  const handleVariantChange = (idx, field, value) => {
    setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, [field]: value } : v)));
  };

  const handleAddVariant = () => {
    const baseSlug = (slug || toSlug(name) || "ITEM").slice(0, 5).toUpperCase();
    setVariants((prev) => [
      ...prev,
      {
        ...EMPTY_VARIANT,
        size: "L",
        sku: `BH-${baseSlug}-L-${prev.length + 1}`,
        price: prev[0]?.price || "990",
        mrp: prev[0]?.mrp || "1499",
      },
    ]);
  };

  const handleRemoveVariant = (idx) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCompChange = (idx, field, val) => {
    setComposition((prev) => prev.map((c, i) => (i === idx ? { ...c, [field]: val } : c)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Product name is required.");
      setTab("basic");
      return;
    }

    const cleanSlug = toSlug(slug || name);
    if (!cleanSlug) {
      setError("Valid product slug is required.");
      setTab("basic");
      return;
    }

    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      if (!v.sku.trim() || !v.size.trim()) {
        setError(`Variant #${i + 1} must have a SKU and Size.`);
        setTab("variants");
        return;
      }
      if (!Number(v.price) || Number(v.price) <= 0) {
        setError(`Variant #${i + 1} must have a selling price greater than ₹0.`);
        setTab("variants");
        return;
      }
    }

    const payload = {
      name: name.trim(),
      slug: cleanSlug,
      categoryIds: [categoryId],
      fabricType,
      status,
      badge: badge.trim(),
      shortDescription: shortDescription.trim(),
      description: description.trim(),
      materialDetails: materialDetails.trim(),
      careInstructions: careText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
      fabricComposition: composition
        .map((c) => ({ fibre: c.fibre.trim(), percentage: Number(c.percentage || 0) }))
        .filter((c) => c.fibre && c.percentage > 0),
      variants: variants.map((v) => ({
        ...(v._id ? { _id: v._id } : {}),
        sku: v.sku.trim().toUpperCase(),
        size: v.size.trim(),
        color: { name: v.colorName.trim() || "Natural", hex: v.colorHex || "#244B3C" },
        price: Number(v.price),
        mrp: Math.max(Number(v.price), Number(v.mrp || v.price)),
        inventoryCount: Math.max(0, parseInt(v.inventoryCount || "0", 10)),
        isActive: v.isActive !== false,
      })),
    };

    if (!isEdit && imageUrl.trim()) {
      payload.images = [{ url: imageUrl.trim(), altText: name.trim(), isPrimary: true, sortOrder: 0 }];
    }

    setSaving(true);
    const res = isEdit
      ? await api.updateProduct(product.id || product._id || product.slug, payload)
      : await api.createProduct(payload);
    setSaving(false);

    if (!res?.success) {
      setError(res?.error?.message || `Failed to ${isEdit ? "update" : "create"} product.`);
      return;
    }

    onSaved(isEdit ? "Product updated successfully ✓" : "New product created successfully ✓");
  };

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className={styles.modalCard} style={{ maxWidth: 820 }}>
        <div className={styles.modalHeader}>
          <div>
            <h2 id="product-modal-title" className={styles.modalTitle}>
              {isEdit ? `Edit Product — ${product.name}` : "Add New Product"}
            </h2>
            <p className={styles.modalSubtitle}>
              Configure details, variants, SKU pricing, stock, fabric blend, and care instructions.
            </p>
          </div>
          <button
            type="button"
            className={styles.modalCloseBtn}
            onClick={onClose}
            disabled={saving}
            aria-label="Close product modal"
          >
            ×
          </button>
        </div>

        {/* Modal Tabs */}
        <div className={styles.modalTabs}>
          <button
            type="button"
            className={`${styles.modalTab} ${tab === "basic" ? styles.modalTabActive : ""}`}
            onClick={() => setTab("basic")}
          >
            1. Basic Info
          </button>
          <button
            type="button"
            className={`${styles.modalTab} ${tab === "variants" ? styles.modalTabActive : ""}`}
            onClick={() => setTab("variants")}
          >
            2. Variants &amp; Pricing ({variants.length})
          </button>
          <button
            type="button"
            className={`${styles.modalTab} ${tab === "specs" ? styles.modalTabActive : ""}`}
            onClick={() => setTab("specs")}
          >
            3. Fabric, Specs &amp; Care
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.modalBody}>
          {error && <div className={styles.modalError}>{error}</div>}

          {tab === "basic" && (
            <>
              <div className={styles.formGrid2}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Product Name *</label>
                  <input
                    className={styles.formInput}
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. Organic Bamboo Relaxed Crew Tee"
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Slug *</label>
                  <input
                    className={styles.formInput}
                    value={slug}
                    onChange={(e) => {
                      setSlugEdited(true);
                      setSlug(e.target.value);
                    }}
                    placeholder="organic-bamboo-relaxed-crew-tee"
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Category *</label>
                  <select
                    className={styles.formInput}
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    {catOptions.map((cat) => (
                      <option key={cat._id || cat.slug} value={cat.slug || cat._id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Fabric Type *</label>
                  <select
                    className={styles.formInput}
                    value={fabricType}
                    onChange={(e) => setFabricType(e.target.value)}
                  >
                    <option value="bamboo">Bamboo</option>
                    <option value="hemp">Hemp</option>
                    <option value="blend">Bamboo + Hemp Blend</option>
                  </select>
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Status</label>
                  <select
                    className={styles.formInput}
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="active">Active (Published)</option>
                    <option value="draft">Draft (Hidden from Storefront)</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Badge (optional)</label>
                  <input
                    className={styles.formInput}
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                    placeholder="e.g. Bestseller, New Arrival"
                  />
                </div>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Short Description</label>
                <input
                  className={styles.formInput}
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="One-line highlight shown in listings"
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Full Product Description</label>
                <textarea
                  className={styles.formInput}
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detailed fit, weave, and sustainability story…"
                />
              </div>

              {!isEdit && (
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Initial Primary Image URL (or upload via Cloudinary Photos button after saving)</label>
                  <input
                    className={styles.formInput}
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://res.cloudinary.com/... or /images/products/..."
                  />
                </div>
              )}
            </>
          )}

          {tab === "variants" && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className={styles.formHint}>
                  Each variant tracks its own SKU, selling price, compare-at MRP, and independent inventory count.
                </span>
                <button type="button" className={styles.btnSmall} onClick={handleAddVariant}>
                  + Add Variant
                </button>
              </div>

              {variants.map((v, idx) => (
                <div key={v._id || idx} className={styles.variantCard}>
                  <div className={styles.variantHeader}>
                    <span>Variant #{idx + 1}</span>
                    {variants.length > 1 && (
                      <button
                        type="button"
                        className={`${styles.btnSmall} ${styles.btnDanger}`}
                        onClick={() => handleRemoveVariant(idx)}
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div className={styles.formGrid3}>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>SKU *</label>
                      <input
                        className={styles.formInput}
                        value={v.sku}
                        onChange={(e) => handleVariantChange(idx, "sku", e.target.value.toUpperCase())}
                        placeholder="BH-TEE-BLK-M"
                        required
                      />
                    </div>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>Size *</label>
                      <input
                        className={styles.formInput}
                        value={v.size}
                        onChange={(e) => handleVariantChange(idx, "size", e.target.value)}
                        placeholder="S, M, L, XL"
                        required
                      />
                    </div>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>Color Name</label>
                      <div style={{ display: "flex", gap: "0.4rem" }}>
                        <input
                          className={styles.formInput}
                          value={v.colorName}
                          onChange={(e) => handleVariantChange(idx, "colorName", e.target.value)}
                          placeholder="Pitch Black"
                        />
                        <input
                          type="color"
                          value={v.colorHex}
                          onChange={(e) => handleVariantChange(idx, "colorHex", e.target.value)}
                          title="Color swatch"
                          style={{ width: 38, height: 36, border: "1px solid #D1E0D1", borderRadius: 6, padding: 2 }}
                        />
                      </div>
                    </div>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>Price (₹) *</label>
                      <input
                        type="number"
                        min="1"
                        className={styles.formInput}
                        value={v.price}
                        onChange={(e) => handleVariantChange(idx, "price", e.target.value)}
                        required
                      />
                    </div>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>Compare-at MRP (₹)</label>
                      <input
                        type="number"
                        min="1"
                        className={styles.formInput}
                        value={v.mrp}
                        onChange={(e) => handleVariantChange(idx, "mrp", e.target.value)}
                      />
                    </div>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>Stock Qty</label>
                      <input
                        type="number"
                        min="0"
                        className={styles.formInput}
                        value={v.inventoryCount}
                        onChange={(e) => handleVariantChange(idx, "inventoryCount", e.target.value)}
                      />
                    </div>
                  </div>

                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={v.isActive}
                      onChange={(e) => handleVariantChange(idx, "isActive", e.target.checked)}
                    />
                    Variant available for purchase
                  </label>
                </div>
              ))}
            </>
          )}

          {tab === "specs" && (
            <>
              <div className={styles.formGroup}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label className={styles.formLabel}>Fabric Composition</label>
                  <button
                    type="button"
                    className={styles.btnSmall}
                    onClick={() => setComposition((p) => [...p, { fibre: "", percentage: "" }])}
                  >
                    + Add Fibre
                  </button>
                </div>
                {composition.map((c, idx) => (
                  <div key={idx} style={{ display: "flex", gap: "0.5rem", marginTop: "0.35rem" }}>
                    <input
                      className={styles.formInput}
                      placeholder="Fibre name (e.g. Organic Bamboo)"
                      value={c.fibre}
                      onChange={(e) => handleCompChange(idx, "fibre", e.target.value)}
                    />
                    <input
                      type="number"
                      min="1"
                      max="100"
                      style={{ width: 95 }}
                      className={styles.formInput}
                      placeholder="%"
                      value={c.percentage}
                      onChange={(e) => handleCompChange(idx, "percentage", e.target.value)}
                    />
                    {composition.length > 1 && (
                      <button
                        type="button"
                        className={`${styles.btnSmall} ${styles.btnDanger}`}
                        onClick={() => setComposition((p) => p.filter((_, i) => i !== idx))}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Specifications / Material Details</label>
                <textarea
                  className={styles.formInput}
                  rows={3}
                  value={materialDetails}
                  onChange={(e) => setMaterialDetails(e.target.value)}
                  placeholder="GSM weight, weave finish, breathability, certifications…"
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Care Instructions (one per line)</label>
                <textarea
                  className={styles.formInput}
                  rows={3}
                  value={careText}
                  onChange={(e) => setCareText(e.target.value)}
                  placeholder={"Machine wash cold on gentle cycle\nLine dry in shade\nDo not bleach"}
                />
              </div>
            </>
          )}

          <div className={`${styles.modalFooter} ${styles.modalBodyFooter}`}>
            <span className={styles.footerHint}>
              {isEdit ? "Updates persist directly to MongoDB" : "Creates product + variants in MongoDB"}
            </span>
            <div className={styles.actionGroup}>
              <button type="button" className={styles.btnSecondary} onClick={onClose} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className={styles.btnPrimary} disabled={saving}>
                {saving ? "Saving…" : isEdit ? "Save Changes" : "Create Product"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
