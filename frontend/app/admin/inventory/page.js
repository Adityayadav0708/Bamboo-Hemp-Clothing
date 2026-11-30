"use client";
import { useState, useEffect, useMemo } from "react";
import { api, formatRupees } from "@/lib/api";
import { StatCard, StatusBadge, CsvExportButton, TableSkeleton, AdminUrlSync } from "@/components/admin";
import styles from "../admin.module.css";

export default function AdminInventoryPage() {
  const [data, setData] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [activeTab, setActiveTab] = useState("skus"); // skus | velocity | movements
  const [search, setSearch] = useState("");
  const [sizeFilter, setSizeFilter] = useState("all");
  const [colorFilter, setColorFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all"); // all | healthy | low | out

  // Existing Stock Adjustment Modal + Bulk Selection
  const [adjustingVar, setAdjustingVar] = useState(null);
  const [deltaQty, setDeltaQty] = useState(10);
  const [reason, setReason] = useState("purchase_receipt");
  const [selectedVarIds, setSelectedVarIds] = useState([]);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkDelta, setBulkDelta] = useState(10);
  const [bulkReason, setBulkReason] = useState("purchase_receipt");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const showToast = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3500);
  };

  const refreshAll = async () => {
    const [fresh, invAna] = await Promise.all([api.syncWithBackend(), api.getInventoryAnalytics()]);
    setData(fresh || api.getAdminData());
    if (invAna?.success && invAna.data) setAnalytics(invAna.data);
  };

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setData(api.getAdminData());
    });
    api.syncWithBackend().then((fresh) => {
      if (active && fresh) setData(fresh);
    });
    api.getInventoryAnalytics().then((res) => {
      if (active && res?.success && res.data) setAnalytics(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleApplyAdjustment = async () => {
    if (!adjustingVar) return;
    await api.adjustStock(adjustingVar.id, parseInt(deltaQty, 10), reason);
    setAdjustingVar(null);
    await refreshAll();
    showToast(`Stock adjusted for SKU ${adjustingVar.sku} & logged to InventoryMovement ✓`);
  };

  const handleBulkAdjust = async () => {
    if (selectedVarIds.length === 0) return;
    const parsedDelta = parseInt(bulkDelta, 10);
    if (Number.isNaN(parsedDelta)) {
      showToast("Enter a valid integer stock adjustment.");
      return;
    }
    setBulkSaving(true);
    const items = selectedVarIds.map((vid) => ({
      variantId: vid,
      changeAmount: parsedDelta,
      reason: bulkReason,
    }));
    const res = await api.bulkAdjustStock({ items, reason: bulkReason });
    setBulkSaving(false);
    if (res?.success) {
      setBulkModalOpen(false);
      setSelectedVarIds([]);
      await refreshAll();
      showToast(`Bulk adjusted ${res.data?.adjustedCount || items.length} SKU(s) ✓`);
    } else {
      showToast(res?.error?.message || "Bulk stock adjustment failed.");
    }
  };

  const inventory = useMemo(() => data?.inventory || [], [data]);
  const sizes = useMemo(() => Array.from(new Set(inventory.map((v) => v.size).filter(Boolean))), [inventory]);
  const colors = useMemo(() => Array.from(new Set(inventory.map((v) => v.colour).filter(Boolean))), [inventory]);

  const filteredSkus = useMemo(() => {
    return inventory.filter((v) => {
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !v.sku?.toLowerCase().includes(q) &&
          !v.productName?.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      if (sizeFilter !== "all" && v.size !== sizeFilter) return false;
      if (colorFilter !== "all" && v.colour !== colorFilter) return false;
      if (stockFilter === "healthy" && v.stockQuantity <= v.threshold) return false;
      if (stockFilter === "low" && (v.stockQuantity <= 0 || v.stockQuantity > v.threshold)) return false;
      if (stockFilter === "out" && v.stockQuantity > 0) return false;
      return true;
    });
  }, [inventory, search, sizeFilter, colorFilter, stockFilter]);

  if (!data) {
    return (
      <div className={styles.container}>
        <TableSkeleton rows={6} cols={8} />
      </div>
    );
  }

  const summary = analytics?.summary || {};
  const movements = analytics?.movements || [];
  const fastMoving = analytics?.fastMoving || [];
  const slowMoving = analytics?.slowMoving || [];
  const visibleVarIds = filteredSkus.map((v) => v.id);
  const allVisibleSelected =
    visibleVarIds.length > 0 && visibleVarIds.every((id) => selectedVarIds.includes(id));

  const toggleAllVisibleSkus = () => {
    if (allVisibleSelected) {
      setSelectedVarIds((prev) => prev.filter((id) => !visibleVarIds.includes(id)));
    } else {
      setSelectedVarIds((prev) => Array.from(new Set([...prev, ...visibleVarIds])));
    }
  };

  return (
    <div className={styles.container}>
      <AdminUrlSync onSearch={setSearch} />
      {notice && <div className={styles.toastNotice}>{notice}</div>}

      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Inventory &amp; Stock Movement Analytics</h1>
          <p className={styles.subtitle}>
            SKU-level inventory valuation, turnover velocity, atomic adjustments, and immutable movement ledger.
          </p>
        </div>
        <div className={styles.actionGroup}>
          <CsvExportButton
            headers={["SKU", "Product", "Size", "Color", "Stock", "Price (INR)", "Valuation (INR)", "Status"]}
            rows={filteredSkus.map((v) => [
              v.sku,
              v.productName,
              v.size,
              v.colour,
              v.stockQuantity,
              Math.round((v.pricePaise || 0) / 100),
              Math.round(((v.pricePaise || 0) / 100) * v.stockQuantity),
              v.stockQuantity <= 0 ? "Out of Stock" : v.stockQuantity <= v.threshold ? "Low Stock" : "Healthy",
            ])}
            filename={`inventory-report-${new Date().toISOString().slice(0, 10)}.csv`}
            label="⬇ Export Stock CSV"
          />
          {movements.length > 0 && (
            <CsvExportButton
              headers={["Date", "SKU", "Product", "Change", "Type", "Reference", "Notes"]}
              rows={movements.map((m) => [
                new Date(m.createdAt).toLocaleString("en-IN"),
                m.sku,
                m.productName,
                m.changeQuantity,
                m.type,
                m.referenceId,
                m.notes,
              ])}
              filename={`stock-movements-${new Date().toISOString().slice(0, 10)}.csv`}
              label="⬇ Export Movements"
            />
          )}
        </div>
      </div>

      {/* Inventory KPI Strip */}
      <div className={styles.kpiGrid}>
        <StatCard
          label="Tracked SKUs"
          value={summary.totalSkus ?? inventory.length}
          subtext={`${summary.totalUnits ?? inventory.reduce((s, x) => s + x.stockQuantity, 0)} total units on hand`}
        />
        <StatCard
          label="Inventory Valuation"
          value={`₹${(summary.totalValuation ?? 0).toLocaleString("en-IN")}`}
          subtext="Retail value of stock on hand"
          tone="success"
        />
        <StatCard
          label="Low Stock SKUs"
          value={summary.lowStockCount ?? inventory.filter((v) => v.stockQuantity > 0 && v.stockQuantity <= v.threshold).length}
          subtext={`Threshold ≤ ${summary.lowStockThreshold ?? 5} units`}
          tone="alert"
        />
        <StatCard
          label="Out of Stock SKUs"
          value={summary.outOfStockCount ?? inventory.filter((v) => v.stockQuantity <= 0).length}
          subtext="Immediate restock recommended"
          tone={(summary.outOfStockCount ?? 0) > 0 ? "danger" : "default"}
        />
      </div>

      {/* Tabs */}
      <div className={styles.tabsBar}>
        <button
          type="button"
          className={`${styles.pillTab} ${activeTab === "skus" ? styles.pillTabActive : ""}`}
          onClick={() => setActiveTab("skus")}
        >
          SKU Stock Levels ({filteredSkus.length})
        </button>
        <button
          type="button"
          className={`${styles.pillTab} ${activeTab === "velocity" ? styles.pillTabActive : ""}`}
          onClick={() => setActiveTab("velocity")}
        >
          Fast vs Slow Moving (30d)
        </button>
        <button
          type="button"
          className={`${styles.pillTab} ${activeTab === "movements" ? styles.pillTabActive : ""}`}
          onClick={() => setActiveTab("movements")}
        >
          Stock Movement History ({movements.length})
        </button>
      </div>

      {/* Stock Adjustment Modal */}
      {adjustingVar && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={() => setAdjustingVar(null)}
        >
          <div className={styles.modalBox} style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Stock Adjustment</h2>
              <button type="button" className={styles.modalCloseBtn} onClick={() => setAdjustingVar(null)}>
                ×
              </button>
            </div>
            <div className={styles.modalBody}>
              <p style={{ margin: 0, fontSize: "0.875rem", color: "#5C6B5C" }}>
                SKU: <strong>{adjustingVar.sku}</strong> ({adjustingVar.productName} · {adjustingVar.size})
              </p>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Adjustment Quantity (+/-)</label>
                <input
                  type="number"
                  className={styles.formInput}
                  value={deltaQty}
                  onChange={(e) => setDeltaQty(e.target.value)}
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Reason Code</label>
                <select
                  className={styles.formInput}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                >
                  <option value="purchase_receipt">Purchase Receipt (Supplier delivery)</option>
                  <option value="manual_correction">Manual Correction (Cycle count)</option>
                  <option value="damage">Damage / Write-off</option>
                  <option value="return">Customer Return to Stock</option>
                </select>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className={styles.actionGroup}>
                <button type="button" className={styles.btnSecondary} onClick={() => setAdjustingVar(null)}>
                  Cancel
                </button>
                <button type="button" className={styles.btnPrimary} onClick={handleApplyAdjustment}>
                  Confirm Adjustment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Stock Adjustment Modal */}
      {bulkModalOpen && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          onClick={() => setBulkModalOpen(false)}
        >
          <div className={styles.modalBox} style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Bulk Stock Adjustment ({selectedVarIds.length} SKUs)</h2>
              <button type="button" className={styles.modalCloseBtn} onClick={() => setBulkModalOpen(false)}>
                ×
              </button>
            </div>
            <div className={styles.modalBody}>
              <p style={{ margin: 0, fontSize: "0.85rem", color: "#5C6B5C" }}>
                Applies uniform delta to {selectedVarIds.length} selected variant(s) and logs an individual{" "}
                <code>InventoryMovement</code> + <code>AuditLog</code> entry per SKU.
              </p>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Adjustment Delta (+/-)</label>
                <input
                  type="number"
                  className={styles.formInput}
                  value={bulkDelta}
                  onChange={(e) => setBulkDelta(e.target.value)}
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Reason Code</label>
                <select
                  className={styles.formInput}
                  value={bulkReason}
                  onChange={(e) => setBulkReason(e.target.value)}
                >
                  <option value="purchase_receipt">Purchase Receipt (Supplier delivery)</option>
                  <option value="manual_correction">Manual Correction (Cycle count)</option>
                  <option value="damage">Damage / Write-off</option>
                  <option value="return">Customer Return to Stock</option>
                </select>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className={styles.actionGroup}>
                <button type="button" className={styles.btnSecondary} onClick={() => setBulkModalOpen(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={bulkSaving}
                  onClick={handleBulkAdjust}
                >
                  {bulkSaving ? "Applying…" : `Apply to ${selectedVarIds.length} SKU(s)`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: SKU Table + Filters */}
      {activeTab === "skus" && (
        <>
          <div className={styles.filterRow}>
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Search by SKU or product name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className={styles.filterSelect}
              value={sizeFilter}
              onChange={(e) => setSizeFilter(e.target.value)}
              aria-label="Filter by size"
            >
              <option value="all">All Sizes</option>
              {sizes.map((s) => (
                <option key={s} value={s}>Size {s}</option>
              ))}
            </select>
            <select
              className={styles.filterSelect}
              value={colorFilter}
              onChange={(e) => setColorFilter(e.target.value)}
              aria-label="Filter by color"
            >
              <option value="all">All Colors</option>
              {colors.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              className={styles.filterSelect}
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              aria-label="Filter by stock health"
            >
              <option value="all">All Stock Levels</option>
              <option value="healthy">Healthy Stock</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
            </select>
          </div>

          {selectedVarIds.length > 0 && (
            <div className={styles.bulkBar}>
              <span>{selectedVarIds.length} SKU(s) selected</span>
              <div className={styles.actionGroup}>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() => {
                    setBulkDelta(10);
                    setBulkReason("purchase_receipt");
                    setBulkModalOpen(true);
                  }}
                >
                  Bulk Adjust Stock
                </button>
                <button
                  type="button"
                  className={styles.btnSmall}
                  onClick={() => setSelectedVarIds([])}
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Variant Stock Levels ({filteredSkus.length} SKUs)</h2>
            </div>

            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th style={{ width: 34 }}>
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleAllVisibleSkus}
                        aria-label="Select all visible SKUs"
                      />
                    </th>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>Size / Color</th>
                    <th>Available</th>
                    <th>Reserved</th>
                    <th>Price</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSkus.map((v) => {
                    const statusLabel =
                      v.stockQuantity <= 0
                        ? "Out of Stock"
                        : v.stockQuantity <= v.threshold
                        ? "Low Stock"
                        : "Healthy";
                    const isChecked = selectedVarIds.includes(v.id);
                    return (
                      <tr key={v.id} className={isChecked ? styles.rowSelected : undefined}>
                        <td>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() =>
                              setSelectedVarIds((prev) =>
                                prev.includes(v.id) ? prev.filter((x) => x !== v.id) : [...prev, v.id]
                              )
                            }
                            aria-label={`Select SKU ${v.sku}`}
                          />
                        </td>
                        <td><code className={styles.skuCode}>{v.sku}</code></td>
                        <td><span style={{ fontWeight: 600, color: "var(--admin-text)" }}>{v.productName}</span></td>
                        <td><span style={{ fontSize: "0.8125rem" }}>{v.colour} · {v.size}</span></td>
                        <td>
                          <strong style={{ fontSize: "1rem", color: v.stockQuantity <= v.threshold ? "#F04438" : "var(--admin-text)" }}>
                            {v.stockQuantity}
                          </strong>
                        </td>
                        <td><span style={{ color: "var(--admin-text-muted)" }}>{v.reservedQuantity}</span></td>
                        <td>{formatRupees(v.pricePaise)}</td>
                        <td><StatusBadge status={statusLabel} /></td>
                        <td>
                          <button
                            type="button"
                            className={styles.restockBtn}
                            onClick={() => {
                              setAdjustingVar(v);
                              setDeltaQty(10);
                            }}
                          >
                            Adjust Stock
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: Fast vs Slow Moving */}
      {activeTab === "velocity" && (
        <div className={styles.twoCol}>
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Fast-Moving SKUs (Last 30 Days)</h2>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>Units Sold</th>
                    <th>Stock Left</th>
                  </tr>
                </thead>
                <tbody>
                  {fastMoving.length === 0 ? (
                    <tr><td colSpan={4} style={{ textAlign: "center", color: "#5C6B5C" }}>No recent sales movements in the last 30 days.</td></tr>
                  ) : (
                    fastMoving.map((s) => (
                      <tr key={s.variantId}>
                        <td><code className={styles.skuCode}>{s.sku}</code></td>
                        <td>{s.productName} ({s.size})</td>
                        <td><strong>{s.unitsSold30d}</strong></td>
                        <td>{s.stockQuantity}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Slow-Moving Inventory</h2>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>30d Sold</th>
                    <th>Capital Tied Up</th>
                  </tr>
                </thead>
                <tbody>
                  {slowMoving.length === 0 ? (
                    <tr><td colSpan={4} style={{ textAlign: "center", color: "#5C6B5C" }}>No stock data available.</td></tr>
                  ) : (
                    slowMoving.map((s) => (
                      <tr key={s.variantId}>
                        <td><code className={styles.skuCode}>{s.sku}</code></td>
                        <td>{s.productName} ({s.size})</td>
                        <td>{s.unitsSold30d}</td>
                        <td><strong>₹{s.valuation.toLocaleString("en-IN")}</strong></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: Stock Movement History */}
      {activeTab === "movements" && (
        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Inventory Movement Ledger ({movements.length})</h2>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Type</th>
                  <th>Change</th>
                  <th>Reference / Notes</th>
                </tr>
              </thead>
              <tbody>
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", color: "#5C6B5C", padding: "2rem" }}>
                      No stock movements logged yet. Adjust stock or place an order to see movements.
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => (
                    <tr key={m._id}>
                      <td style={{ fontSize: "0.75rem", fontFamily: "monospace", color: "#5C6B5C" }}>
                        {new Date(m.createdAt).toLocaleString("en-IN")}
                      </td>
                      <td><code className={styles.skuCode}>{m.sku}</code></td>
                      <td>{m.productName} {m.size ? `(${m.size})` : ""}</td>
                      <td><StatusBadge status={m.type} /></td>
                      <td>
                        <strong style={{ color: m.changeQuantity >= 0 ? "#027A48" : "#B42318" }}>
                          {m.changeQuantity > 0 ? `+${m.changeQuantity}` : m.changeQuantity}
                        </strong>
                      </td>
                      <td style={{ fontSize: "0.8rem", color: "#4A5A4A" }}>
                        {m.referenceId ? <strong>[{m.referenceId}] </strong> : ""}
                        {m.notes}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
