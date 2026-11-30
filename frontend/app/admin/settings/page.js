"use client";
import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import styles from "../admin.module.css";

function normalizeSettingsToForm(d = {}) {
  return {
    storeName: d.storeName || d.siteName || "Bamboo & Hemp Everyday Essentials",
    storeEmail: d.storeEmail || "hello@bamboohemp.in",
    contactPhone: d.contactPhone || "+91 98765 43210",
    storeAddress: d.storeAddress || "Eco Hub, Indiranagar, Bengaluru, Karnataka 560038",
    currency: d.currency || "INR",
    storeStatus: d.storeStatus || "open",

    freeShippingThreshold:
      d.freeShippingThreshold ??
      (d.freeShippingThresholdPaise ? d.freeShippingThresholdPaise / 100 : 999),
    standardShippingFee:
      d.standardShippingFee ??
      (d.standardShippingFeePaise ? d.standardShippingFeePaise / 100 : 99),
    expressShippingFee: d.expressShippingFee ?? 149,
    codAvailable: d.codAvailable !== false,
    codFee: d.codFee ?? (d.codFeePaise ? d.codFeePaise / 100 : 49),
    estimatedDeliveryDays: d.estimatedDeliveryDays || "3-5 business days",

    gstPercent: d.gstPercent ?? d.taxRatePercentage ?? 5,
    taxIncluded: d.taxIncluded !== false,
    gstin: d.gstin || "",
    invoicePrefix: d.invoicePrefix || "BH-INV",

    lowStockThreshold: d.lowStockThreshold ?? 5,
    outOfStockMessage: d.outOfStockMessage || "Out of stock",
    allowBackorders: Boolean(d.allowBackorders),
    maxCartQuantityPerLine: d.maxCartQuantityPerLine ?? 10,

    orderCancellationWindow: d.orderCancellationWindow ?? 24,
    autoProcessOrders: Boolean(d.autoProcessOrders),
  };
}

export default function SettingsPage() {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  useEffect(() => {
    let active = true;
    api.getSettings().then((res) => {
      if (!active) return;
      if (res?.success && res.data) {
        setForm(normalizeSettingsToForm(res.data));
      } else {
        setForm(normalizeSettingsToForm({}));
        setError(res?.error?.message || "Loaded defaults (backend unavailable).");
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError("");
    const payload = {
      ...form,
      freeShippingThreshold: Number(form.freeShippingThreshold),
      standardShippingFee: Number(form.standardShippingFee),
      expressShippingFee: Number(form.expressShippingFee),
      codFee: Number(form.codFee),
      gstPercent: Number(form.gstPercent),
      lowStockThreshold: Math.max(1, Number(form.lowStockThreshold)),
      maxCartQuantityPerLine: Math.max(1, Number(form.maxCartQuantityPerLine)),
      orderCancellationWindow: Math.max(0, Number(form.orderCancellationWindow)),
    };
    const res = await api.updateSettings(payload);
    setSaving(false);
    if (res?.success) {
      if (res.data) setForm(normalizeSettingsToForm(res.data));
      showToast("Store settings saved to MongoDB ✓");
    } else {
      setError(res?.error?.message || "Failed to save settings.");
      showToast("Failed to save settings.");
    }
  };

  const set = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  if (loading || !form) return <div className={styles.loadingText}>Loading store settings…</div>;

  return (
    <div className={styles.pageWrapper}>
      {toast && <div className={styles.toastNotice}>{toast}</div>}

      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.title}>Store Settings</h1>
          <p className={styles.subtitle}>
            Configure general details, dynamic shipping rates, GST rules, inventory alerts, and order policies.
          </p>
        </div>
      </div>

      {error && <div className={styles.modalError}>{error}</div>}

      <form onSubmit={handleSave}>
        {/* General */}
        <div className={styles.settingsCard}>
          <h2 className={styles.settingsSection}>General Settings</h2>
          <div className={styles.formGrid2}>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Store Name</label>
              <input
                className={styles.formInput}
                value={form.storeName}
                onChange={(e) => set("storeName", e.target.value)}
                required
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Store Support Email</label>
              <input
                className={styles.formInput}
                type="email"
                value={form.storeEmail}
                onChange={(e) => set("storeEmail", e.target.value)}
                required
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Contact Number</label>
              <input
                className={styles.formInput}
                value={form.contactPhone}
                onChange={(e) => set("contactPhone", e.target.value)}
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Store Address</label>
              <input
                className={styles.formInput}
                value={form.storeAddress}
                onChange={(e) => set("storeAddress", e.target.value)}
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Currency</label>
              <select
                className={styles.formInput}
                value={form.currency}
                onChange={(e) => set("currency", e.target.value)}
              >
                <option value="INR">INR (₹ Indian Rupee)</option>
              </select>
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Store Status</label>
              <select
                className={styles.formInput}
                value={form.storeStatus}
                onChange={(e) => set("storeStatus", e.target.value)}
              >
                <option value="open">Open (Accepting Orders)</option>
                <option value="maintenance">Maintenance Mode</option>
                <option value="closed">Temporarily Closed</option>
              </select>
            </div>
          </div>
        </div>

        {/* Shipping */}
        <div className={styles.settingsCard}>
          <h2 className={styles.settingsSection}>Shipping Settings</h2>
          <div className={styles.formGrid2}>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Free Shipping Threshold (₹)</label>
              <input
                className={styles.formInput}
                type="number"
                min="0"
                value={form.freeShippingThreshold}
                onChange={(e) => set("freeShippingThreshold", e.target.value)}
              />
              <small className={styles.formHint}>Carts above this subtotal unlock free standard shipping.</small>
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Standard Shipping Fee (₹)</label>
              <input
                className={styles.formInput}
                type="number"
                min="0"
                value={form.standardShippingFee}
                onChange={(e) => set("standardShippingFee", e.target.value)}
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Express Shipping Fee (₹)</label>
              <input
                className={styles.formInput}
                type="number"
                min="0"
                value={form.expressShippingFee}
                onChange={(e) => set("expressShippingFee", e.target.value)}
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>COD Handling Fee (₹)</label>
              <input
                className={styles.formInput}
                type="number"
                min="0"
                value={form.codFee}
                onChange={(e) => set("codFee", e.target.value)}
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Estimated Delivery Window</label>
              <input
                className={styles.formInput}
                value={form.estimatedDeliveryDays}
                onChange={(e) => set("estimatedDeliveryDays", e.target.value)}
                placeholder="3-5 business days"
              />
            </div>
            <div className={styles.formGroup} style={{ justifyContent: "center" }}>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={!!form.codAvailable}
                  onChange={(e) => set("codAvailable", e.target.checked)}
                />
                Enable Cash on Delivery (COD) at Checkout
              </label>
            </div>
          </div>
        </div>

        {/* Tax */}
        <div className={styles.settingsCard}>
          <h2 className={styles.settingsSection}>Tax &amp; Invoice Settings</h2>
          <div className={styles.formGrid2}>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>GST Rate (%)</label>
              <input
                className={styles.formInput}
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={form.gstPercent}
                onChange={(e) => set("gstPercent", e.target.value)}
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Invoice Number Prefix</label>
              <input
                className={styles.formInput}
                value={form.invoicePrefix}
                onChange={(e) => set("invoicePrefix", e.target.value)}
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Store GSTIN (optional)</label>
              <input
                className={styles.formInput}
                value={form.gstin}
                onChange={(e) => set("gstin", e.target.value.toUpperCase())}
                placeholder="29ABCDE1234F1Z5"
              />
            </div>
            <div className={styles.formGroup} style={{ justifyContent: "center" }}>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={!!form.taxIncluded}
                  onChange={(e) => set("taxIncluded", e.target.checked)}
                />
                Product prices are GST inclusive
              </label>
            </div>
          </div>
        </div>

        {/* Inventory */}
        <div className={styles.settingsCard}>
          <h2 className={styles.settingsSection}>Inventory Settings</h2>
          <div className={styles.formGrid2}>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Low Stock Alert Threshold (units)</label>
              <input
                className={styles.formInput}
                type="number"
                min="1"
                value={form.lowStockThreshold}
                onChange={(e) => set("lowStockThreshold", e.target.value)}
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Max Cart Quantity Per Line Item</label>
              <input
                className={styles.formInput}
                type="number"
                min="1"
                value={form.maxCartQuantityPerLine}
                onChange={(e) => set("maxCartQuantityPerLine", e.target.value)}
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Out-of-Stock Message</label>
              <input
                className={styles.formInput}
                value={form.outOfStockMessage}
                onChange={(e) => set("outOfStockMessage", e.target.value)}
              />
            </div>
            <div className={styles.formGroup} style={{ justifyContent: "center" }}>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={!!form.allowBackorders}
                  onChange={(e) => set("allowBackorders", e.target.checked)}
                />
                Allow backorders when stock reaches 0
              </label>
            </div>
          </div>
        </div>

        {/* Orders */}
        <div className={styles.settingsCard}>
          <h2 className={styles.settingsSection}>Order Settings</h2>
          <div className={styles.formGrid2}>
            <div className={styles.formGroup}>
              <label className={styles.formLabel}>Customer Cancellation Window (hours)</label>
              <input
                className={styles.formInput}
                type="number"
                min="0"
                value={form.orderCancellationWindow}
                onChange={(e) => set("orderCancellationWindow", e.target.value)}
              />
              <small className={styles.formHint}>
                Customers can cancel orders within this many hours before dispatch.
              </small>
            </div>
            <div className={styles.formGroup} style={{ justifyContent: "center" }}>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={!!form.autoProcessOrders}
                  onChange={(e) => set("autoProcessOrders", e.target.checked)}
                />
                Automatically mark verified paid orders as Processing
              </label>
            </div>
          </div>
        </div>

        <div className={styles.settingsSaveRow}>
          <button type="submit" className={styles.btnPrimary} disabled={saving}>
            {saving ? "Saving Settings…" : "Save All Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
