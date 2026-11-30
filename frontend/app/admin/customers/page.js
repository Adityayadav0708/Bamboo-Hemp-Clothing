"use client";
import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { CsvExportButton, TableSkeleton, AdminUrlSync } from "@/components/admin";
import styles from "../admin.module.css";

const SEGMENT_TABS = ["all", "High-Value", "Returning", "New", "Inactive"];

function getSegmentBadgeClass(segment) {
  if (segment === "High-Value") return styles.badgeGold;
  if (segment === "Returning") return styles.statusActive;
  if (segment === "New") return styles.badgeBlue;
  return styles.statusDraft;
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState("all");
  const [segmentCounts, setSegmentCounts] = useState({
    All: 0,
    "High-Value": 0,
    Returning: 0,
    New: 0,
    Inactive: 0,
  });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerDetail, setCustomerDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const LIMIT = 20;

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const params = { page, limit: LIMIT };
      if (search.trim()) params.search = search.trim();
      if (segment !== "all") params.segment = segment;
      api.getCustomers(params).then((res) => {
        if (!active) return;
        setCustomers(res?.data || []);
        setTotal(res?.total || 0);
        if (res?.segmentCounts) setSegmentCounts(res.segmentCounts);
        setLoading(false);
      });
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [page, search, segment]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        setSelectedCustomer(null);
        setCustomerDetail(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openDetail = (customer) => {
    setSelectedCustomer(customer);
    setDetailLoading(true);
    api.getCustomerById(customer._id).then((res) => {
      setCustomerDetail(res?.data || null);
      setDetailLoading(false);
    });
  };

  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN") : "—");
  const fmtMoney = (v) =>
    `₹${(Number(v) || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

  return (
    <div style={{ display: "flex", gap: "1.25rem", alignItems: "flex-start" }}>
      <AdminUrlSync
        onSearch={(val) => {
          setSearch(val);
          setPage(1);
        }}
      />
      <div style={{ flex: 1, minWidth: 0 }} className={styles.pageWrapper}>
        <div className={styles.pageHeader}>
          <div>
            <h1 className={styles.title}>Customers &amp; CRM</h1>
            <p className={styles.subtitle}>
              {total} customer{total !== 1 ? "s" : ""} · Automatic LTV segmentation &amp; order history
            </p>
          </div>
          <CsvExportButton
            headers={["Name", "Email", "Phone", "Segment", "Orders", "Lifetime Spend (INR)", "Last Order", "Joined"]}
            rows={customers.map((c) => [
              c.fullName || "Customer",
              c.email,
              c.phone || "",
              c.segment || "New",
              c.orderCount ?? 0,
              Math.round(Number(c.lifetimeSpend || 0)),
              fmtDate(c.lastOrderDate),
              fmtDate(c.createdAt),
            ])}
            filename={`bamboo-hemp-customers-${segment.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`}
            label="⬇ Export Customers CSV"
          />
        </div>

        <div className={styles.tabsBar}>
          {SEGMENT_TABS.map((tab) => {
            const countVal = tab === "all" ? segmentCounts.All : segmentCounts[tab] ?? 0;
            return (
              <button
                key={tab}
                type="button"
                className={`${styles.pillTab} ${segment === tab ? styles.pillTabActive : ""}`}
                onClick={() => {
                  setSegment(tab);
                  setPage(1);
                }}
              >
                {tab === "all" ? "All Customers" : tab} ({countVal})
              </button>
            );
          })}
        </div>

        <div className={styles.filterRow}>
          <input
            className={styles.searchInput}
            type="search"
            placeholder="Search by customer name, email, or phone…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : customers.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}>👥</div>
            <h3>No customers found</h3>
            <p>No customer accounts match this segment or search filter.</p>
          </div>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email &amp; Phone</th>
                  <th>Joined</th>
                  <th>Orders</th>
                  <th>Lifetime Spend</th>
                  <th>Segment</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => {
                  const segLabel = c.segment || (c.orderCount > 1 ? "Returning" : "New");
                  return (
                    <tr
                      key={c._id}
                      className={
                        selectedCustomer?._id === c._id ? styles.rowSelected : styles.rowClickable
                      }
                      onClick={() => openDetail(c)}
                    >
                      <td>
                        <strong>{c.fullName || "—"}</strong>
                      </td>
                      <td>
                        <div>{c.email}</div>
                        {c.phone && (
                          <div style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)" }}>{c.phone}</div>
                        )}
                      </td>
                      <td>{fmtDate(c.createdAt)}</td>
                      <td>{c.orderCount ?? 0}</td>
                      <td>
                        <strong>{fmtMoney(c.lifetimeSpend)}</strong>
                      </td>
                      <td>
                        <span className={`${styles.statusBadge} ${getSegmentBadgeClass(segLabel)}`}>
                          {segLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {total > LIMIT && (
              <div className={styles.pagination}>
                <button
                  type="button"
                  className={styles.btnSmall}
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  ← Prev
                </button>
                <span>
                  Page {page} of {Math.ceil(total / LIMIT)}
                </span>
                <button
                  type="button"
                  className={styles.btnSmall}
                  disabled={page >= Math.ceil(total / LIMIT)}
                  onClick={() => setPage(page + 1)}
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Customer Detail Drawer */}
      {selectedCustomer && (
        <aside className={styles.drawer} aria-label="Customer Detail">
          <div className={styles.drawerHeader}>
            <h3>Customer Profile</h3>
            <button
              type="button"
              className={styles.drawerClose}
              onClick={() => {
                setSelectedCustomer(null);
                setCustomerDetail(null);
              }}
              aria-label="Close customer drawer"
            >
              ✕
            </button>
          </div>
          {detailLoading ? (
            <div style={{ padding: "1rem" }}>
              <TableSkeleton rows={4} cols={2} compact />
            </div>
          ) : customerDetail ? (
            <div className={styles.drawerBody}>
              <div className={styles.drawerSection}>
                <h4>Account Information</h4>
                <p><strong>Name:</strong> {customerDetail.fullName || "—"}</p>
                <p><strong>Email:</strong> {customerDetail.email}</p>
                <p><strong>Phone:</strong> {customerDetail.phone || "—"}</p>
                <p><strong>Joined:</strong> {fmtDate(customerDetail.createdAt)}</p>
              </div>
              <div className={styles.drawerSection}>
                <h4>Lifetime Summary</h4>
                <p><strong>Segment:</strong> {selectedCustomer.segment || "New"}</p>
                <p><strong>Total Orders:</strong> {customerDetail.orderCount}</p>
                <p><strong>Lifetime Spend:</strong> {fmtMoney(customerDetail.lifetimeSpend)}</p>
              </div>
              {customerDetail.addresses?.length > 0 && (
                <div className={styles.drawerSection}>
                  <h4>Saved Addresses ({customerDetail.addresses.length})</h4>
                  {customerDetail.addresses.map((a, idx) => (
                    <p key={a._id || idx} style={{ marginBottom: 6 }}>
                      {a.addressLine1}, {a.city}, {a.state} – {a.postalCode}
                    </p>
                  ))}
                </div>
              )}
              <div className={styles.drawerSection}>
                <h4>Order History ({customerDetail.orders?.length || 0})</h4>
                {customerDetail.orders?.length > 0 ? (
                  <div className={styles.orderList}>
                    {customerDetail.orders.map((o) => (
                      <div key={o._id} className={styles.orderListItem}>
                        <div>
                          <span className={styles.orderNum}>#{o.orderNumber}</span>
                          <span
                            className={`${styles.statusBadge} ${
                              o.orderStatus === "Delivered"
                                ? styles.statusActive
                                : o.orderStatus === "Cancelled"
                                ? styles.statusArchived
                                : styles.badgeBlue
                            }`}
                          >
                            {o.orderStatus}
                          </span>
                        </div>
                        <div className={styles.orderMeta}>
                          {fmtDate(o.createdAt)} · {fmtMoney(o.totalAmount)} · {o.paymentMethod || "COD"}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>No orders placed yet.</p>
                )}
              </div>
            </div>
          ) : (
            <div className={styles.loadingText}>No customer data available.</div>
          )}
        </aside>
      )}
    </div>
  );
}
