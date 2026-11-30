"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { StatCard, StatusBadge, CsvExportButton, TableSkeleton } from "@/components/admin";
import styles from "../admin.module.css";

const STATUS_FILTERS = ["all", "Pending", "Created", "Captured", "Failed", "Refunded", "Partially Refunded"];

function fmtInr(val) {
  return `₹${(Number(val) || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({});
  const [gateway, setGateway] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);

  const buildParams = useCallback(() => {
    const p = {};
    if (statusFilter !== "all") p.status = statusFilter;
    if (methodFilter !== "all") p.method = methodFilter;
    if (search.trim()) p.search = search.trim();
    return p;
  }, [statusFilter, methodFilter, search]);

  useEffect(() => {
    let active = true;
    api.getPayments(buildParams()).then((res) => {
      if (!active) return;
      if (res?.success) {
        setPayments(res.data || []);
        setSummary(res.summary || {});
        setGateway(res.gateway || null);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [buildParams]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div style={{ display: "flex", gap: "1.25rem", alignItems: "flex-start" }}>
      <div style={{ flex: 1, minWidth: 0 }} className={styles.pageWrapper}>
        <div className={styles.pageHeader}>
          <div>
            <h1 className={styles.title}>Payments &amp; Transactions</h1>
            <p className={styles.subtitle}>
              Transaction ledger, gateway verification readiness, and refund status tracking.
            </p>
          </div>
          <CsvExportButton
            headers={["Order #", "Customer", "Email", "Method", "Transaction ID", "Amount (INR)", "Refunded (INR)", "Status", "Date"]}
            rows={payments.map((p) => [
              p.orderNumber,
              p.customerName,
              p.customerEmail,
              p.paymentMethod,
              p.gatewayTransactionId || "—",
              p.amount,
              p.refundedAmount || 0,
              p.status,
              new Date(p.createdAt).toLocaleString("en-IN"),
            ])}
            filename={`payments-ledger-${new Date().toISOString().slice(0, 10)}.csv`}
            label="⬇ Export Payments CSV"
          />
        </div>

        {/* Gateway Readiness Banner (Never simulates payments) */}
        {gateway && (
          <div className={gateway.configured ? styles.statusBannerReady : styles.statusBannerWarn}>
            {gateway.configured ? (
              <span>
                Razorpay server verification enabled ({gateway.keyIdPreview}) · Webhook HMAC:{" "}
                {gateway.webhookConfigured ? "Configured" : "Pending RAZORPAY_WEBHOOK_SECRET"}
              </span>
            ) : (
              <span>
                Online gateway credentials (<code>RAZORPAY_KEY_ID</code>,{" "}
                <code>RAZORPAY_KEY_SECRET</code>, <code>RAZORPAY_WEBHOOK_SECRET</code>) are not configured in{" "}
                <code>backend/.env</code> yet. Payments will not be marked paid without verified gateway webhooks or COD fulfillment.
              </span>
            )}
          </div>
        )}

        <div className={styles.kpiGrid}>
          <StatCard label="Captured Revenue" value={fmtInr(summary.totalCaptured)} subtext="Verified paid transactions" tone="success" />
          <StatCard label="Pending / Awaiting COD" value={fmtInr(summary.totalPending)} subtext="Unsettled COD or created intents" tone="alert" />
          <StatCard label="Total Refunded" value={fmtInr(summary.totalRefunded)} subtext="Settled customer refunds" />
          <StatCard label="Failed Attempts" value={summary.failedCount ?? 0} subtext="Requires follow-up" tone={(summary.failedCount ?? 0) > 0 ? "danger" : "default"} />
        </div>

        <div className={styles.filterRow}>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search order #, customer, email, transaction ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className={styles.filterSelect}
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            aria-label="Filter by payment method"
          >
            <option value="all">All Methods</option>
            <option value="cod">Cash on Delivery (COD)</option>
            <option value="upi">UPI / Online</option>
            <option value="card">Card</option>
          </select>
        </div>

        <div className={styles.tabsBar}>
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              className={`${styles.pillTab} ${statusFilter === st ? styles.pillTabActive : ""}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === "all" ? "All Transactions" : st}
            </button>
          ))}
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : payments.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}>💳</div>
            <h3>No payment records match your filters</h3>
            <p>Payment intents and COD settlements appear automatically when customers place orders.</p>
          </div>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Method</th>
                  <th>Transaction ID</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr
                    key={p._id}
                    className={selected?._id === p._id ? styles.rowSelected : styles.rowClickable}
                    onClick={() => setSelected(p)}
                  >
                    <td><span className={styles.orderNum}>#{p.orderNumber}</span></td>
                    <td>
                      <div className={styles.custName}>{p.customerName}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)" }}>{p.customerEmail}</div>
                    </td>
                    <td>{p.paymentMethod}</td>
                    <td>
                      <code className={styles.skuCode}>
                        {p.gatewayTransactionId || (p.provider === "cod" ? "COD-COLLECT" : "AWAITING-GW")}
                      </code>
                    </td>
                    <td>
                      <strong>{fmtInr(p.amount)}</strong>
                      {p.refundedAmount > 0 && (
                        <div style={{ fontSize: "0.72rem", color: "#F04438" }}>
                          Refunded: {fmtInr(p.refundedAmount)}
                        </div>
                      )}
                    </td>
                    <td><StatusBadge status={p.status} /></td>
                    <td style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)" }}>
                      {new Date(p.createdAt).toLocaleDateString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <aside className={styles.drawer} aria-label="Payment Transaction Detail">
          <div className={styles.drawerHeader}>
            <h3>Transaction #{selected.orderNumber}</h3>
            <button type="button" className={styles.drawerClose} onClick={() => setSelected(null)}>✕</button>
          </div>
          <div className={styles.drawerBody}>
            <div className={styles.drawerSection}>
              <h4>Payment Record</h4>
              <p><strong>Status:</strong> <StatusBadge status={selected.status} /></p>
              <p><strong>Amount:</strong> {fmtInr(selected.amount)} INR</p>
              <p><strong>Method:</strong> {selected.paymentMethod}</p>
              <p><strong>Provider:</strong> {selected.provider}</p>
              <p><strong>Transaction ID:</strong> {selected.gatewayTransactionId || "Not captured yet"}</p>
              <p><strong>Created:</strong> {new Date(selected.createdAt).toLocaleString("en-IN")}</p>
              {selected.verifiedAt && (
                <p><strong>Verified At:</strong> {new Date(selected.verifiedAt).toLocaleString("en-IN")}</p>
              )}
              {selected.failureReason && (
                <p className={styles.textDanger}><strong>Failure Reason:</strong> {selected.failureReason}</p>
              )}
            </div>

            {selected.refundedAmount > 0 && (
              <div className={styles.drawerSection}>
                <h4>Refund Details</h4>
                <p><strong>Refunded Amount:</strong> {fmtInr(selected.refundedAmount)}</p>
                <p><strong>Refund Ref:</strong> {selected.refundTransactionId || "—"}</p>
                {selected.refundedAt && (
                  <p><strong>Refunded Date:</strong> {new Date(selected.refundedAt).toLocaleString("en-IN")}</p>
                )}
              </div>
            )}

            <div className={styles.drawerSection}>
              <h4>Customer</h4>
              <p><strong>Name:</strong> {selected.customerName}</p>
              <p><strong>Email:</strong> {selected.customerEmail || "—"}</p>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
