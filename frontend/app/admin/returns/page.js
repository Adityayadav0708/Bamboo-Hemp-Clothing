"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { StatCard, StatusBadge, CsvExportButton, TableSkeleton } from "@/components/admin";
import styles from "../admin.module.css";

const RETURN_TABS = [
  "all",
  "Requested",
  "Approved",
  "Pickup Scheduled",
  "Returned",
  "Refund Processing",
  "Refunded",
  "Rejected",
];

function fmtInr(val) {
  return `₹${(Number(val) || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export default function AdminReturnsPage() {
  const [returnsList, setReturnsList] = useState([]);
  const [gateway, setGateway] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);

  const [formState, setFormState] = useState({
    pickupCourier: "",
    pickupDate: "",
    refundAmount: "",
    refundMethod: "manual_bank",
    refundGatewayRef: "",
    adminNotes: "",
    restockOnReturn: true,
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3800);
  };

  const fetchReturns = useCallback(async () => {
    const params = {};
    if (statusFilter !== "all") params.status = statusFilter;
    if (search.trim()) params.search = search.trim();
    const res = await api.getReturns(params);
    if (res?.success) {
      setReturnsList(res.data || []);
      setGateway(res.gateway || null);
    }
    setLoading(false);
  }, [statusFilter, search]);

  useEffect(() => {
    let active = true;
    const params = {};
    if (statusFilter !== "all") params.status = statusFilter;
    if (search.trim()) params.search = search.trim();
    api.getReturns(params).then((res) => {
      if (!active) return;
      if (res?.success) {
        setReturnsList(res.data || []);
        setGateway(res.gateway || null);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [statusFilter, search]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openDrawer = (ret) => {
    setSelected(ret);
    setFormState({
      pickupCourier: ret.pickupCourier || "",
      pickupDate: ret.pickupDate ? ret.pickupDate.slice(0, 10) : "",
      refundAmount: String(ret.refundAmount || 0),
      refundMethod: ret.refundMethod || "manual_bank",
      refundGatewayRef: ret.refundGatewayRef || "",
      adminNotes: ret.adminNotes || "",
      restockOnReturn: ret.restockOnReturn !== false,
    });
  };

  const handleTransition = async (targetStatus) => {
    if (!selected) return;
    setSaving(true);
    const res = await api.updateReturnStatus(selected._id, {
      status: targetStatus,
      pickupCourier: formState.pickupCourier,
      pickupDate: formState.pickupDate || null,
      refundAmount: Number(formState.refundAmount || 0),
      refundMethod: formState.refundMethod,
      refundGatewayRef: formState.refundGatewayRef,
      adminNotes: formState.adminNotes,
      restockOnReturn: formState.restockOnReturn,
    });
    setSaving(false);

    if (!res?.success) {
      showToast(res?.error?.message || "Failed to update return status.");
      return;
    }

    setSelected(res.data);
    await fetchReturns();
    showToast(`Return updated to "${targetStatus}" ✓`);
  };

  const openCount = returnsList.filter((r) => ["Requested", "Approved", "Pickup Scheduled", "Returned", "Refund Processing"].includes(r.status)).length;
  const refundedCount = returnsList.filter((r) => r.status === "Refunded").length;
  const rejectedCount = returnsList.filter((r) => r.status === "Rejected").length;

  return (
    <div style={{ display: "flex", gap: "1.25rem", alignItems: "flex-start" }}>
      {toast && <div className={styles.toastNotice}>{toast}</div>}

      <div style={{ flex: 1, minWidth: 0 }} className={styles.pageWrapper}>
        <div className={styles.pageHeader}>
          <div>
            <h1 className={styles.title}>Returns &amp; Refunds Management</h1>
            <p className={styles.subtitle}>
              Review return requests, schedule reverse pickups, restock verified returns, and track refund settlements.
            </p>
          </div>
          <CsvExportButton
            headers={["Order #", "Customer", "Reason", "Refund Amount", "Status", "Refund Status", "Requested Date"]}
            rows={returnsList.map((r) => [
              r.orderNumber,
              r.customerName,
              r.reason,
              r.refundAmount,
              r.status,
              r.refundStatus,
              new Date(r.createdAt).toLocaleDateString("en-IN"),
            ])}
            filename={`returns-report-${new Date().toISOString().slice(0, 10)}.csv`}
            label="⬇ Export Returns CSV"
          />
        </div>

        <div className={styles.kpiGrid}>
          <StatCard label="Total Requests" value={returnsList.length} subtext="Matching current filter" />
          <StatCard label="Open / Active Returns" value={openCount} subtext="Requires team action" tone={openCount > 0 ? "alert" : "default"} />
          <StatCard label="Refunds Completed" value={refundedCount} subtext="Settled with customer" tone="success" />
          <StatCard label="Rejected" value={rejectedCount} subtext="Closed without refund" />
        </div>

        <div className={styles.filterRow}>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search order #, customer name, email, or return reason…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className={styles.tabsBar}>
          {RETURN_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              className={`${styles.pillTab} ${statusFilter === tab ? styles.pillTabActive : ""}`}
              onClick={() => setStatusFilter(tab)}
            >
              {tab === "all" ? "All Returns" : tab}
            </button>
          ))}
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={7} />
        ) : returnsList.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}>↩️</div>
            <h3>No return requests found</h3>
            <p>Customer return requests submitted on delivered orders will appear here for review.</p>
          </div>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Reason</th>
                  <th>Refund Amount</th>
                  <th>Return Status</th>
                  <th>Refund</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {returnsList.map((r) => (
                  <tr
                    key={r._id}
                    className={selected?._id === r._id ? styles.rowSelected : styles.rowClickable}
                    onClick={() => openDrawer(r)}
                  >
                    <td><span className={styles.orderNum}>#{r.orderNumber}</span></td>
                    <td>
                      <div className={styles.custName}>{r.customerName}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)" }}>{r.customerEmail}</div>
                    </td>
                    <td>{r.reason}</td>
                    <td><strong>{fmtInr(r.refundAmount)}</strong></td>
                    <td><StatusBadge status={r.status} /></td>
                    <td><StatusBadge status={r.refundStatus} /></td>
                    <td style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)" }}>
                      {new Date(r.createdAt).toLocaleDateString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Return & Refund Drawer */}
      {selected && (
        <aside className={styles.drawer} aria-label="Return Request Details">
          <div className={styles.drawerHeader}>
            <h3>Return #{selected.orderNumber}</h3>
            <button type="button" className={styles.drawerClose} onClick={() => setSelected(null)}>✕</button>
          </div>
          <div className={styles.drawerBody}>
            <div className={styles.drawerSection}>
              <h4>Return Status</h4>
              <p><strong>Current Status:</strong> <StatusBadge status={selected.status} /></p>
              <p><strong>Refund Status:</strong> <StatusBadge status={selected.refundStatus} /></p>
              <p><strong>Reason:</strong> {selected.reason}</p>
              {selected.customerNotes && <p><strong>Notes:</strong> {selected.customerNotes}</p>}
              {selected.images?.length > 0 && (
                <div className={styles.evidenceGrid}>
                  {selected.images.map((img, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={img.url} alt={`Return evidence ${i + 1}`} className={styles.evidenceThumb} />
                  ))}
                </div>
              )}
            </div>

            <div className={styles.drawerSection}>
              <h4>Returned Items ({selected.items?.length || 0})</h4>
              {(selected.items || []).map((it, idx) => (
                <div key={idx} className={styles.drawerItem}>
                  <div>
                    <strong>{it.name}</strong>
                    <div style={{ fontSize: "0.75rem", color: "#556" }}>
                      {it.size} · {it.color} · Qty: {it.quantity}
                    </div>
                  </div>
                  <strong>{fmtInr(it.price * it.quantity)}</strong>
                </div>
              ))}
            </div>

            <div className={styles.drawerSection}>
              <h4>Workflow Controls</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Pickup Courier &amp; Date</label>
                  <div className={styles.formGrid2}>
                    <input
                      className={styles.formInput}
                      placeholder="Courier partner"
                      value={formState.pickupCourier}
                      onChange={(e) => setFormState({ ...formState, pickupCourier: e.target.value })}
                    />
                    <input
                      type="date"
                      className={styles.formInput}
                      value={formState.pickupDate}
                      onChange={(e) => setFormState({ ...formState, pickupDate: e.target.value })}
                    />
                  </div>
                </div>

                <label className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={formState.restockOnReturn}
                    onChange={(e) => setFormState({ ...formState, restockOnReturn: e.target.checked })}
                  />
                  Auto-restock items in Inventory when marked Returned
                </label>

                <div className={styles.formGrid2}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Refund Amount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      className={styles.formInput}
                      value={formState.refundAmount}
                      onChange={(e) => setFormState({ ...formState, refundAmount: e.target.value })}
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Settlement Method</label>
                    <select
                      className={styles.formInput}
                      value={formState.refundMethod}
                      onChange={(e) => setFormState({ ...formState, refundMethod: e.target.value })}
                    >
                      <option value="manual_bank">Manual Bank / UPI Transfer</option>
                      <option value="cod_settlement">COD Cash Settlement</option>
                      <option value="store_credit">Store Credit</option>
                      <option value="gateway" disabled={gateway && !gateway.configured}>
                        Online Gateway {gateway && !gateway.configured ? "(Keys Missing)" : ""}
                      </option>
                    </select>
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Refund / Gateway Reference ID</label>
                  <input
                    className={styles.formInput}
                    placeholder="UTR / Razorpay Refund ID"
                    value={formState.refundGatewayRef}
                    onChange={(e) => setFormState({ ...formState, refundGatewayRef: e.target.value })}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Admin Review Notes</label>
                  <textarea
                    rows={2}
                    className={styles.formInput}
                    value={formState.adminNotes}
                    onChange={(e) => setFormState({ ...formState, adminNotes: e.target.value })}
                  />
                </div>

                <div className={styles.actionGroup}>
                  {selected.status === "Requested" && (
                    <>
                      <button type="button" className={styles.btnPrimary} disabled={saving} onClick={() => handleTransition("Approved")}>
                        Approve Return
                      </button>
                      <button type="button" className={`${styles.btnSmall} ${styles.btnDanger}`} disabled={saving} onClick={() => handleTransition("Rejected")}>
                        Reject
                      </button>
                    </>
                  )}
                  {selected.status === "Approved" && (
                    <button type="button" className={styles.btnPrimary} disabled={saving} onClick={() => handleTransition("Pickup Scheduled")}>
                      Schedule Pickup
                    </button>
                  )}
                  {(selected.status === "Approved" || selected.status === "Pickup Scheduled") && (
                    <button type="button" className={styles.btnSecondary} disabled={saving} onClick={() => handleTransition("Returned")}>
                      Mark Goods Returned
                    </button>
                  )}
                  {selected.status === "Returned" && (
                    <button type="button" className={styles.btnPrimary} disabled={saving} onClick={() => handleTransition("Refund Processing")}>
                      Initiate Refund
                    </button>
                  )}
                  {(selected.status === "Returned" || selected.status === "Refund Processing") && (
                    <button type="button" className={`${styles.btnSmall} ${styles.btnSuccess}`} disabled={saving} onClick={() => handleTransition("Refunded")}>
                      Confirm Refund Settled
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
