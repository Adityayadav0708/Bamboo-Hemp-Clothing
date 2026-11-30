"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { TaxReportButton, TableSkeleton, AdminUrlSync } from "@/components/admin";
import styles from "../admin.module.css";

const ALL_STATUSES = ["all", "Placed", "Processing", "Shipped", "Delivered", "Cancelled"];
const PAYMENT_STATUSES = ["all", "Pending", "Paid", "Failed", "Refunded"];

function fmtMoney(v) {
  if (v === undefined || v === null) return "—";
  return `₹${Number(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

function fmtDate(d) {
  return d
    ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "—";
}

function normalizeOrderAmount(order) {
  if (order.totalAmount !== undefined) return Number(order.totalAmount);
  if (order.totalPaise !== undefined) return Math.round(order.totalPaise / 100);
  return 0;
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [notice, setNotice] = useState("");

  // Order detail drawer + tracking form
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderDetail, setOrderDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showTrackingForm, setShowTrackingForm] = useState(false);
  const [tracking, setTracking] = useState({ courierName: "", trackingNumber: "", trackingUrl: "" });
  const [savingTracking, setSavingTracking] = useState(false);

  const showNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setToastOrNotice(msg), 0);
  };
  const setToastOrNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3500);
  };

  const buildQueryParams = useCallback(() => {
    const params = {};
    if (filter !== "all") params.status = filter;
    if (paymentFilter !== "all") params.paymentStatus = paymentFilter;
    if (search.trim()) params.search = search.trim();
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    return params;
  }, [filter, paymentFilter, search, dateFrom, dateTo]);

  const refreshOrders = useCallback(async () => {
    const res = await api.getOrders(buildQueryParams());
    if (res?.success && Array.isArray(res.data)) {
      setOrders(res.data);
    } else {
      const local = api.getAdminData()?.orders || [];
      setOrders(local);
    }
    setLoading(false);
  }, [buildQueryParams]);

  useEffect(() => {
    let active = true;
    const params = buildQueryParams();
    api.getOrders(params).then((res) => {
      if (!active) return;
      if (res?.success && Array.isArray(res.data)) {
        setOrders(res.data);
      } else {
        setOrders(api.getAdminData()?.orders || []);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [buildQueryParams]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        setSelectedOrder(null);
        setOrderDetail(null);
        setShowTrackingForm(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openDetail = async (order) => {
    setSelectedOrder(order);
    setShowTrackingForm(false);
    setDetailLoading(true);
    const res = await api.getOrderDetail(order._id || order.id || order.orderNumber);
    const resolved = res?.data || order;
    setOrderDetail(resolved);
    if (resolved?.trackingInfo) {
      setTracking({
        courierName: resolved.trackingInfo.courierName || "",
        trackingNumber: resolved.trackingInfo.trackingNumber || "",
        trackingUrl: resolved.trackingInfo.trackingUrl || "",
      });
    } else {
      setTracking({ courierName: "", trackingNumber: "", trackingUrl: "" });
    }
    setDetailLoading(false);
  };

  const handleTransition = async (orderId, newStatus) => {
    const res = await api.updateOrderStatus(orderId, newStatus);
    if (res?.success === false) {
      showNotice(res?.error?.message || `Could not transition order to ${newStatus}`);
      return;
    }
    showNotice(`Order marked as ${newStatus} ✓`);
    await refreshOrders();
    if (selectedOrder && (selectedOrder._id === orderId || selectedOrder.id === orderId)) {
      await openDetail({ ...selectedOrder, orderStatus: newStatus });
    }
    if (newStatus === "Shipped") {
      setShowTrackingForm(true);
    }
  };

  const handleBulkProcess = async () => {
    const eligible = orders.filter(
      (o) =>
        selectedIds.includes(o._id || o.id) &&
        ["Placed", "confirmed"].includes(o.orderStatus || "Placed")
    );
    if (eligible.length === 0) {
      showNotice("Select Placed orders to mark as Processing.");
      return;
    }
    for (const o of eligible) {
      await api.updateOrderStatus(o._id || o.id, "Processing");
    }
    setSelectedIds([]);
    await refreshOrders();
    showNotice(`Moved ${eligible.length} order(s) to Processing ✓`);
  };

  const handleSaveTracking = async (e) => {
    e.preventDefault();
    if (!tracking.courierName.trim() || !tracking.trackingNumber.trim()) {
      showNotice("Courier name and tracking number are required.");
      return;
    }
    setSavingTracking(true);
    const id = orderDetail?._id || orderDetail?.id || selectedOrder?._id;
    const res = await api.saveOrderTracking(id, tracking);
    setSavingTracking(false);
    if (res?.success) {
      showNotice("Shipment tracking saved to MongoDB ✓");
      setShowTrackingForm(false);
      setOrderDetail(res.data);
      await refreshOrders();
    } else {
      showNotice(res?.error?.message || "Failed to save tracking info.");
    }
  };

  const handleExportCsv = () => {
    const headers = ["Order #", "Date", "Customer", "Email", "City", "Amount (INR)", "Payment", "Status", "Courier", "Tracking #"];
    const rows = orders.map((o) => [
      o.orderNumber || o.id,
      fmtDate(o.createdAt),
      o.shippingAddress?.recipientName || o.customerName || "Guest",
      o.guestEmail || o.customerEmail || "",
      o.shippingAddress?.city || o.shippingCity || "",
      normalizeOrderAmount(o),
      o.paymentStatus || "",
      o.orderStatus || "",
      o.trackingInfo?.courierName || "",
      o.trackingInfo?.trackingNumber || "",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bamboo-hemp-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintOrder = () => {
    if (!orderDetail) return;
    const w = window.open("", "_blank", "width=760,height=900");
    if (!w) return;
    const totalAmt = normalizeOrderAmount(orderDetail);
    const itemsHtml = (orderDetail.items || [])
      .map(
        (it) =>
          `<tr><td>${it.name} (${it.size} / ${it.color || "Standard"})</td><td>${it.quantity}</td><td>₹${it.price}</td><td>₹${it.subtotal ?? it.price * it.quantity}</td></tr>`
      )
      .join("");
    w.document.write(`
      <html><head><title>Invoice #${orderDetail.orderNumber}</title>
      <style>body{font-family:Arial,sans-serif;padding:32px;color:#1A201A}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f0f5f0}</style>
      </head><body>
      <h2>Bamboo &amp; Hemp Everyday Essentials — Order Invoice</h2>
      <p><strong>Order #:</strong> ${orderDetail.orderNumber} &nbsp; | &nbsp; <strong>Date:</strong> ${fmtDate(orderDetail.createdAt)}</p>
      <p><strong>Customer:</strong> ${orderDetail.shippingAddress?.recipientName || orderDetail.customerName || "Guest"} (${orderDetail.guestEmail || ""})</p>
      <p><strong>Ship To:</strong> ${orderDetail.shippingAddress?.addressLine1 || ""}, ${orderDetail.shippingAddress?.city || ""}, ${orderDetail.shippingAddress?.state || ""} - ${orderDetail.shippingAddress?.postalCode || ""}</p>
      <table><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Subtotal</th></tr></thead><tbody>${itemsHtml}</tbody></table>
      <p><strong>Subtotal:</strong> ₹${orderDetail.subtotal ?? totalAmt} &nbsp; | &nbsp; <strong>Discount:</strong> -₹${orderDetail.discount || 0} &nbsp; | &nbsp; <strong>Shipping:</strong> ₹${orderDetail.shippingFee || 0} &nbsp; | &nbsp; <strong>Total:</strong> ₹${totalAmt}</p>
      <p><strong>Payment:</strong> ${orderDetail.paymentMethod || "COD"} (${orderDetail.paymentStatus || "Pending"})</p>
      </body></html>
    `);
    w.document.close();
    w.print();
  };

  const getStatusColor = (status) => {
    const s = (status || "").toLowerCase();
    if (s === "delivered") return styles.statusActive;
    if (s === "cancelled") return styles.statusArchived;
    if (s === "shipped") return styles.badgeBlue;
    if (s === "processing") return styles.badgeGold;
    return styles.statusDraft;
  };

  const allSelected =
    orders.length > 0 && orders.every((o) => selectedIds.includes(o._id || o.id));

  const toggleAll = () => {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(orders.map((o) => o._id || o.id));
  };

  return (
    <div style={{ display: "flex", gap: "1.25rem", alignItems: "flex-start" }}>
      <AdminUrlSync onSearch={setSearch} />
      {notice && <div className={styles.toastNotice}>{notice}</div>}

      <div style={{ flex: 1, minWidth: 0 }} className={styles.pageWrapper}>
        <div className={styles.pageHeader}>
          <div>
            <h1 className={styles.title}>Orders &amp; Fulfillment</h1>
            <p className={styles.subtitle}>
              {orders.length} order{orders.length !== 1 ? "s" : ""} · Click any order to view details &amp; manage shipment tracking
            </p>
          </div>
          <div className={styles.actionGroup}>
            <TaxReportButton
              range={dateFrom || dateTo ? "custom" : "all"}
              dateFrom={dateFrom}
              dateTo={dateTo}
              label="⬇ GST Tax CSV"
              onComplete={(count) => showNotice(`Exported GST Tax Report (${count} invoices) ✓`)}
              onError={(msg) => showNotice(msg)}
            />
            <button type="button" className={styles.btnSecondary} onClick={handleExportCsv} disabled={orders.length === 0}>
              ⬇ Export Orders CSV
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className={styles.filterRow}>
          <input
            className={styles.searchInput}
            type="search"
            placeholder="Search order #, customer name, email, or phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <input
            className={styles.filterSelect}
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Filter from date"
          />
          <input
            className={styles.filterSelect}
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Filter to date"
          />
          <select
            className={styles.filterSelect}
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            aria-label="Filter by payment status"
          >
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? "All Payments" : s}
              </option>
            ))}
          </select>
        </div>

        {/* Status Tabs */}
        <div className={styles.tabsBar}>
          {ALL_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`${styles.pillTab} ${filter === st ? styles.pillTabActive : ""}`}
            >
              {st === "all" ? "All Orders" : st}
            </button>
          ))}
        </div>

        {/* Bulk Bar */}
        {selectedIds.length > 0 && (
          <div className={styles.bulkBar}>
            <span>{selectedIds.length} order(s) selected</span>
            <div className={styles.actionGroup}>
              <button type="button" className={styles.btnSmall} onClick={handleBulkProcess}>
                Mark Placed → Processing
              </button>
              <button type="button" className={styles.btnSmall} onClick={() => setSelectedIds([])}>
                Clear
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <TableSkeleton rows={6} cols={8} />
        ) : orders.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}>📑</div>
            <h3>No orders found</h3>
            <p>Try clearing filters or placing an order from the storefront.</p>
          </div>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th style={{ width: 34 }}>
                    <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all orders" />
                  </th>
                  <th>Order #</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((ord) => {
                  const id = ord._id || ord.id;
                  const name =
                    ord.shippingAddress?.recipientName || ord.customerName || ord.guestEmail || "Guest";
                  const email = ord.guestEmail || ord.customerEmail || "";
                  const total = normalizeOrderAmount(ord);
                  const ordStatus = ord.orderStatus || "Placed";
                  const isRowSelected = selectedOrder?._id === id || selectedOrder?.id === id;

                  return (
                    <tr
                      key={id}
                      className={isRowSelected ? styles.rowSelected : styles.rowClickable}
                      onClick={() => openDetail(ord)}
                    >
                      <td onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(id)}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                            )
                          }
                          aria-label={`Select order ${ord.orderNumber}`}
                        />
                      </td>
                      <td>
                        <span className={styles.orderNum}>{ord.orderNumber}</span>
                        {ord.trackingInfo?.trackingNumber && (
                          <div style={{ fontSize: "0.7rem", color: "#175CD3" }}>
                            🚚 {ord.trackingInfo.courierName}
                          </div>
                        )}
                      </td>
                      <td>
                        <span style={{ fontSize: "0.75rem", color: "#6C7A6C" }}>
                          {fmtDate(ord.createdAt)}
                        </span>
                      </td>
                      <td>
                        <div className={styles.custName}>{name}</div>
                        <div style={{ fontSize: "0.75rem", color: "#556255" }}>{email}</div>
                      </td>
                      <td>
                        <strong>{fmtMoney(total)}</strong>
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: "0.6875rem",
                            fontWeight: 600,
                            background: "#ECFDF3",
                            color: "#027A48",
                            padding: "2px 6px",
                            borderRadius: 4,
                          }}
                        >
                          {ord.paymentStatus || "Pending"}
                        </span>
                      </td>
                      <td>
                        <span className={`${styles.statusBadge} ${getStatusColor(ordStatus)}`}>
                          {ordStatus}
                        </span>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className={styles.actionGroup}>
                          {(ordStatus === "Placed" || ordStatus === "confirmed") && (
                            <button
                              type="button"
                              className={styles.btnSmall}
                              onClick={() => handleTransition(id, "Processing")}
                            >
                              Process
                            </button>
                          )}
                          {(ordStatus === "Processing" || ordStatus === "processing") && (
                            <button
                              type="button"
                              className={styles.btnSmall}
                              onClick={() => handleTransition(id, "Shipped")}
                            >
                              Ship
                            </button>
                          )}
                          {(ordStatus === "Shipped" || ordStatus === "shipped") && (
                            <button
                              type="button"
                              className={`${styles.btnSmall} ${styles.btnSuccess}`}
                              onClick={() => handleTransition(id, "Delivered")}
                            >
                              Deliver
                            </button>
                          )}
                          {!["Delivered", "Cancelled", "delivered", "cancelled"].includes(ordStatus) && (
                            <button
                              type="button"
                              className={`${styles.btnSmall} ${styles.btnDanger}`}
                              onClick={() => handleTransition(id, "Cancelled")}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Detail Slide-out Drawer */}
      {selectedOrder && (
        <aside className={styles.drawer} aria-label="Order Details">
          <div className={styles.drawerHeader}>
            <div>
              <h3>Order #{orderDetail?.orderNumber || selectedOrder.orderNumber}</h3>
            </div>
            <div className={styles.actionGroup}>
              {orderDetail && (
                <button type="button" className={styles.btnSmall} onClick={handlePrintOrder}>
                  🖨 Print
                </button>
              )}
              <button
                type="button"
                className={styles.drawerClose}
                onClick={() => {
                  setSelectedOrder(null);
                  setOrderDetail(null);
                  setShowTrackingForm(false);
                }}
                aria-label="Close order drawer"
              >
                ✕
              </button>
            </div>
          </div>

          {detailLoading ? (
            <div className={styles.loadingText}>Loading order details…</div>
          ) : orderDetail ? (
            <div className={styles.drawerBody}>
              <div className={styles.drawerSection}>
                <h4>Order Summary</h4>
                <p><strong>Date:</strong> {fmtDate(orderDetail.createdAt)}</p>
                <p>
                  <strong>Status:</strong>{" "}
                  <span className={`${styles.statusBadge} ${getStatusColor(orderDetail.orderStatus)}`}>
                    {orderDetail.orderStatus}
                  </span>
                </p>
                <p><strong>Delivery Method:</strong> {orderDetail.deliveryMethod || "standard"}</p>
                {orderDetail.couponCode && (
                  <p><strong>Coupon Applied:</strong> <code>{orderDetail.couponCode}</code></p>
                )}
              </div>

              <div className={styles.drawerSection}>
                <h4>Customer &amp; Shipping Address</h4>
                <p>
                  <strong>{orderDetail.shippingAddress?.recipientName || orderDetail.customerName || "Guest"}</strong>
                </p>
                <p>{orderDetail.guestEmail || orderDetail.customerEmail || "—"}</p>
                {orderDetail.shippingAddress?.phone && (
                  <p>Phone: {orderDetail.shippingAddress.phone}</p>
                )}
                {orderDetail.shippingAddress && (
                  <p style={{ lineHeight: 1.5, marginTop: 6 }}>
                    {orderDetail.shippingAddress.addressLine1}
                    {orderDetail.shippingAddress.addressLine2 ? `, ${orderDetail.shippingAddress.addressLine2}` : ""}
                    <br />
                    {orderDetail.shippingAddress.city}, {orderDetail.shippingAddress.state} –{" "}
                    {orderDetail.shippingAddress.postalCode}
                    <br />
                    {orderDetail.shippingAddress.country || "India"}
                  </p>
                )}
              </div>

              <div className={styles.drawerSection}>
                <h4>Payment Information</h4>
                <p><strong>Method:</strong> {orderDetail.paymentMethod || "Cash on Delivery"}</p>
                <p><strong>Status:</strong> {orderDetail.paymentStatus || "Pending"}</p>
                <p><strong>Date:</strong> {fmtDate(orderDetail.updatedAt || orderDetail.createdAt)}</p>
              </div>

              {orderDetail.items?.length > 0 && (
                <div className={styles.drawerSection}>
                  <h4>Items ({orderDetail.items.length})</h4>
                  {orderDetail.items.map((item, i) => (
                    <div key={i} className={styles.drawerItem}>
                      <div>
                        <strong>{item.name}</strong>
                        <div style={{ fontSize: "0.75rem", color: "#556" }}>
                          Size: {item.size} · Color: {item.color || "Standard"} · Qty: {item.quantity}
                        </div>
                      </div>
                      <strong>{fmtMoney(item.subtotal ?? item.price * item.quantity)}</strong>
                    </div>
                  ))}
                  <div className={styles.drawerTotals}>
                    <div>
                      <span>Subtotal</span>
                      <span>{fmtMoney(orderDetail.subtotal ?? normalizeOrderAmount(orderDetail))}</span>
                    </div>
                    {orderDetail.discount > 0 && (
                      <div>
                        <span>Discount</span>
                        <span>-{fmtMoney(orderDetail.discount)}</span>
                      </div>
                    )}
                    <div>
                      <span>Shipping</span>
                      <span>{orderDetail.shippingFee > 0 ? fmtMoney(orderDetail.shippingFee) : "Free"}</span>
                    </div>
                    {orderDetail.codFee > 0 && (
                      <div>
                        <span>COD Fee</span>
                        <span>{fmtMoney(orderDetail.codFee)}</span>
                      </div>
                    )}
                    <div className={styles.drawerTotal}>
                      <span>Total Amount (incl. GST)</span>
                      <span>{fmtMoney(normalizeOrderAmount(orderDetail))}</span>
                    </div>
                  </div>
                </div>
              )}

              {orderDetail.trackingInfo?.trackingNumber && (
                <div className={styles.drawerSection}>
                  <h4>Shipment Tracking</h4>
                  <p><strong>Courier:</strong> {orderDetail.trackingInfo.courierName}</p>
                  <p><strong>Tracking #:</strong> <code>{orderDetail.trackingInfo.trackingNumber}</code></p>
                  {orderDetail.trackingInfo.shippedAt && (
                    <p><strong>Dispatched:</strong> {fmtDate(orderDetail.trackingInfo.shippedAt)}</p>
                  )}
                  {orderDetail.trackingInfo.trackingUrl && (
                    <p>
                      <a
                        href={orderDetail.trackingInfo.trackingUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "#1E412D", fontWeight: 600 }}
                      >
                        Track Package ↗
                      </a>
                    </p>
                  )}
                </div>
              )}

              {showTrackingForm && (
                <div className={styles.drawerSection}>
                  <h4>Enter Shipment Tracking</h4>
                  <form onSubmit={handleSaveTracking} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>Courier Partner *</label>
                      <input
                        className={styles.formInput}
                        value={tracking.courierName}
                        onChange={(e) => setTracking({ ...tracking, courierName: e.target.value })}
                        placeholder="e.g. Delhivery, BlueDart, DTDC"
                        required
                      />
                    </div>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>Tracking Number *</label>
                      <input
                        className={styles.formInput}
                        value={tracking.trackingNumber}
                        onChange={(e) => setTracking({ ...tracking, trackingNumber: e.target.value })}
                        placeholder="AWB / Consignment ID"
                        required
                      />
                    </div>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>Tracking URL (optional)</label>
                      <input
                        className={styles.formInput}
                        type="url"
                        value={tracking.trackingUrl}
                        onChange={(e) => setTracking({ ...tracking, trackingUrl: e.target.value })}
                        placeholder="https://track.delhivery.com/..."
                      />
                    </div>
                    <div className={styles.actionGroup}>
                      <button type="submit" className={styles.btnPrimary} disabled={savingTracking}>
                        {savingTracking ? "Saving…" : "Save Shipment Tracking"}
                      </button>
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        onClick={() => setShowTrackingForm(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {!showTrackingForm && ["Processing", "Shipped"].includes(orderDetail.orderStatus) && (
                <button
                  type="button"
                  className={styles.btnSecondary}
                  style={{ marginTop: "0.75rem", width: "100%" }}
                  onClick={() => setShowTrackingForm(true)}
                >
                  {orderDetail.trackingInfo?.trackingNumber ? "Update Shipment Tracking" : "+ Add Shipment Tracking"}
                </button>
              )}
            </div>
          ) : (
            <div className={styles.loadingText}>Order details unavailable.</div>
          )}
        </aside>
      )}
    </div>
  );
}
