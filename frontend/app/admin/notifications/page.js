"use client";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { StatusBadge, TableSkeleton } from "@/components/admin";
import styles from "../admin.module.css";

const TYPE_FILTERS = [
  { key: "all", label: "All Types" },
  { key: "new_order", label: "New Orders" },
  { key: "order_status", label: "Order Updates" },
  { key: "low_stock", label: "Low Stock" },
  { key: "out_of_stock", label: "Out of Stock" },
  { key: "new_customer", label: "New Customers" },
  { key: "return_request", label: "Returns" },
  { key: "payment_failure", label: "Payment Failures" },
  { key: "customer_inquiry", label: "Inquiries" },
  { key: "system", label: "System" },
];

export default function AdminNotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [typeFilter, setTypeFilter] = useState("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadList = useCallback(async () => {
    const params = { limit: 100 };
    if (typeFilter !== "all") params.type = typeFilter;
    if (unreadOnly) params.unreadOnly = "true";
    const res = await api.getNotifications(params);
    if (res?.success && res.data) {
      setNotifications(res.data.notifications || []);
      setUnreadCount(res.data.unreadCount || 0);
    }
    setLoading(false);
  }, [typeFilter, unreadOnly]);

  useEffect(() => {
    let active = true;
    const params = { limit: 100 };
    if (typeFilter !== "all") params.type = typeFilter;
    if (unreadOnly) params.unreadOnly = "true";
    api.getNotifications(params).then((res) => {
      if (!active) return;
      if (res?.success && res.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [typeFilter, unreadOnly]);

  const handleMarkOne = async (id) => {
    await api.markNotificationRead(id);
    await loadList();
  };

  const handleMarkAll = async () => {
    await api.markAllNotificationsRead();
    await loadList();
  };

  return (
    <div className={styles.pageWrapper}>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.title}>Notification Center</h1>
          <p className={styles.subtitle}>
            Real-time store event history ({unreadCount} unread alert{unreadCount === 1 ? "" : "s"}).
          </p>
        </div>
        {unreadCount > 0 && (
          <button type="button" className={styles.btnPrimary} onClick={handleMarkAll}>
            ✓ Mark All as Read
          </button>
        )}
      </div>

      <div className={styles.filterRow}>
        <div className={styles.tabsBar}>
          {TYPE_FILTERS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`${styles.pillTab} ${typeFilter === t.key ? styles.pillTabActive : ""}`}
              onClick={() => setTypeFilter(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className={styles.checkboxLabel}>
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
          />
          Unread only
        </label>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : notifications.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}>🔔</div>
          <h3>No notifications found</h3>
          <p>Real store events (orders, stock alerts, signups, returns, inquiries) appear here automatically.</p>
        </div>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Event</th>
                <th>Details</th>
                <th>Severity</th>
                <th>Time</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {notifications.map((n) => (
                <tr key={n._id} style={!n.isRead ? { backgroundColor: "var(--admin-row-unread)" } : undefined}>
                  <td>
                    <Link href={n.link || "/admin"} style={{ fontWeight: 600, color: "var(--admin-primary)", textDecoration: "none" }}>
                      {n.title}
                    </Link>
                    <div style={{ fontSize: "0.72rem", color: "var(--admin-text-muted)" }}>{n.type}</div>
                  </td>
                  <td style={{ fontSize: "0.84rem", color: "var(--admin-text)" }}>{n.message}</td>
                  <td><StatusBadge status={n.severity === "urgent" ? "failed" : n.severity === "warning" ? "pending" : "active"} /></td>
                  <td style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)" }}>
                    {new Date(n.createdAt).toLocaleString("en-IN")}
                  </td>
                  <td><StatusBadge status={n.isRead ? "Read" : "Unread"} /></td>
                  <td>
                    {!n.isRead ? (
                      <button type="button" className={styles.btnSmall} onClick={() => handleMarkOne(n._id)}>
                        Mark Read
                      </button>
                    ) : (
                      <Link href={n.link || "/admin"} className={styles.btnSmall} style={{ textDecoration: "none" }}>
                        Open →
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
