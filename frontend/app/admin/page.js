"use client";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { api, formatRupees } from "@/lib/api";
import {
  StatCard,
  StatusBadge,
  CsvExportButton,
  KpiSkeletonGrid,
  TaxReportButton,
  useAdminTheme,
} from "@/components/admin";
import styles from "./admin.module.css";

const RANGE_OPTIONS = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7 Days" },
  { key: "30d", label: "30 Days" },
  { key: "3m", label: "3 Months" },
  { key: "1y", label: "This Year" },
  { key: "all", label: "All Time" },
  { key: "custom", label: "Custom" },
];

const CHART_COLORS = ["#244B3C", "#4F795B", "#8FA888", "#C8B89A", "#B42318"];

function formatInr(val) {
  return `₹${(Number(val) || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export default function AdminOverviewPage() {
  const { resolvedTheme } = useAdminTheme();
  const isDark = resolvedTheme === "dark";
  const gridStroke = isDark ? "#2D3831" : "#E5EAE4";
  const tickColor = isDark ? "#9EAE9F" : "#5C6B5C";
  const primaryChartColor = isDark ? "#5CB48D" : "#244B3C";
  const secondaryChartColor = isDark ? "#7AC7A2" : "#4F795B";
  const tooltipStyle = {
    backgroundColor: isDark ? "#1A201C" : "#FFFFFF",
    borderColor: isDark ? "#2D3831" : "#E2E8E2",
    color: isDark ? "#EDF2EE" : "#292D2A",
    borderRadius: "8px",
  };
  const [data, setData] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [range, setRange] = useState("all");
  const [granularity, setGranularity] = useState("daily");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [notice, setNotice] = useState("");

  const showNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3500);
  };

  const fetchAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    const params = { range, granularity };
    if (range === "custom") {
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;
    }
    const res = await api.getSalesAnalytics(params);
    if (res?.success && res.data) {
      setAnalytics(res.data);
    }
    setAnalyticsLoading(false);
  }, [range, granularity, dateFrom, dateTo]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setData(api.getAdminData());
    });
    api.syncWithBackend().then((fresh) => {
      if (active && fresh) setData(fresh);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const params = { range, granularity };
    if (range === "custom") {
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;
    }
    api.getSalesAnalytics(params).then((res) => {
      if (!active) return;
      if (res?.success && res.data) setAnalytics(res.data);
      setAnalyticsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [range, granularity, dateFrom, dateTo]);

  const handleStatusChange = async (orderId, newStatus) => {
    await api.updateOrderStatus(orderId, newStatus);
    const fresh = await api.syncWithBackend();
    setData(fresh || api.getAdminData());
    await fetchAnalytics();
    showNotice(`Order status updated to ${newStatus} ✓`);
  };

  const handleQuickRestock = async (variantId) => {
    await api.adjustStock(variantId, 10, "purchase_receipt");
    const fresh = await api.syncWithBackend();
    setData(fresh || api.getAdminData());
    await fetchAnalytics();
    showNotice("Restocked +10 units in MongoDB ✓");
  };

  if (!data) {
    return (
      <div className={styles.container}>
        <KpiSkeletonGrid count={4} />
      </div>
    );
  }

  const kpis = analytics?.kpis;
  const lowStockItems = data.inventory.filter((v) => v.stockQuantity <= v.threshold);
  const revenueSeries = analytics?.revenueSeries || [];
  const statusDist = analytics?.statusDistribution || [];
  const paymentDist = analytics?.paymentMethodDistribution || [];
  const topProducts = analytics?.topProducts || [];
  const leastProducts = analytics?.leastProducts || [];
  const categoryBreakdown = analytics?.categoryBreakdown || [];
  const fabricPerformance = analytics?.fabricPerformance || [];
  const custStats = analytics?.customerAnalytics || {};

  return (
    <div className={styles.container}>
      {notice && <div className={styles.toastNotice}>{notice}</div>}

      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Sales Analytics &amp; Operations Overview</h1>
          <p className={styles.subtitle}>
            Live MongoDB revenue aggregations, product performance, customer retention, and quick fulfillment.
          </p>
        </div>
        <div className={styles.actionGroup}>
          <CsvExportButton
            headers={["Period", "Revenue (INR)", "Orders"]}
            rows={revenueSeries.map((r) => [r.period, r.revenue, r.orders])}
            filename={`bamboo-hemp-sales-${range}-${granularity}.csv`}
            label="⬇ Sales Report CSV"
          />
          <TaxReportButton
            range={range}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onComplete={(count) => showNotice(`Exported GST Tax Report (${count} invoices) ✓`)}
            onError={(msg) => showNotice(msg)}
          />
          <span className={styles.livePulse}>● Live MongoDB Sync</span>
        </div>
      </div>

      {/* Date Range & Granularity Controls */}
      <div className={styles.chartCard} style={{ padding: "0.9rem 1.15rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          <div className={styles.tabsBar}>
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                className={`${styles.pillTab} ${range === opt.key ? styles.pillTabActive : ""}`}
                onClick={() => setRange(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className={styles.actionGroup}>
            {range === "custom" && (
              <>
                <input
                  type="date"
                  className={styles.filterSelect}
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  aria-label="Analytics start date"
                />
                <input
                  type="date"
                  className={styles.filterSelect}
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  aria-label="Analytics end date"
                />
              </>
            )}
            <select
              className={styles.filterSelect}
              value={granularity}
              onChange={(e) => setGranularity(e.target.value)}
              aria-label="Chart time granularity"
            >
              <option value="daily">Daily Breakdown</option>
              <option value="weekly">Weekly Breakdown</option>
              <option value="monthly">Monthly Breakdown</option>
              <option value="yearly">Yearly Breakdown</option>
            </select>
          </div>
        </div>
      </div>

      {/* 8 Real MongoDB KPI Cards */}
      <div className={styles.kpiGrid}>
        <StatCard
          label="Total Revenue"
          value={kpis ? formatInr(kpis.totalRevenue) : formatRupees(data.kpi.grossSalesPaise)}
          subtext="Excludes cancelled orders"
          tone="success"
        />
        <StatCard
          label="Total Orders"
          value={kpis ? kpis.totalOrders : data.orders.length}
          subtext={kpis ? `Avg Order Value: ${formatInr(kpis.averageOrderValue)}` : "All recorded orders"}
        />
        <StatCard
          label="Pending Fulfillment"
          value={kpis ? kpis.pendingOrders : data.orders.filter((o) => !["delivered", "cancelled"].includes(o.orderStatus)).length}
          subtext={kpis ? `Delivered: ${kpis.deliveredOrders} · Cancelled: ${kpis.cancelledOrders}` : "Action needed"}
          tone="alert"
        />
        <StatCard
          label="Low / Out of Stock"
          value={kpis ? `${kpis.lowStockCount + kpis.outOfStockCount}` : lowStockItems.length}
          subtext={kpis ? `${kpis.outOfStockCount} out of stock (≤${kpis.lowStockThreshold} alert)` : "Threshold ≤ 5"}
          tone={(kpis ? kpis.lowStockCount + kpis.outOfStockCount : lowStockItems.length) > 0 ? "danger" : "default"}
        />
        <StatCard
          label="Total Customers"
          value={kpis?.totalCustomers ?? "—"}
          subtext={`New in period: ${custStats.newCustomersInPeriod ?? 0}`}
        />
        <StatCard
          label="Average Order Value"
          value={kpis ? formatInr(kpis.averageOrderValue) : "—"}
          subtext="Per active non-cancelled order"
        />
        <StatCard
          label="Returning Buyers"
          value={custStats.returningBuyers ?? 0}
          subtext={`${custStats.repeatRatePercent ?? 0}% repeat buyer rate`}
        />
        <StatCard
          label="Avg Customer Spend"
          value={formatInr(custStats.averageCustomerSpend ?? 0)}
          subtext={`Across ${custStats.activeBuyers ?? 0} buying accounts`}
        />
      </div>

      {/* Revenue + Status Charts */}
      <div className={styles.analyticsGrid2}>
        <section className={styles.chartCard}>
          <div className={styles.chartHeader}>
            <h2 className={styles.chartTitle}>Revenue Trend ({granularity})</h2>
            <span className={styles.kpiSub}>
              {analyticsLoading ? "Updating…" : `${revenueSeries.length} period(s)`}
            </span>
          </div>
          {revenueSeries.length === 0 ? (
            <div className={styles.emptyState}>
              <p style={{ margin: 0 }}>No revenue recorded in the selected date window.</p>
            </div>
          ) : (
            <div className={styles.chartWrap}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={primaryChartColor} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={primaryChartColor} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: tickColor }} />
                  <YAxis tick={{ fontSize: 11, fill: tickColor }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val, key) => [key === "revenue" ? formatInr(val) : val, key === "revenue" ? "Revenue" : "Orders"]}
                  />
                  <Area type="monotone" dataKey="revenue" stroke={primaryChartColor} strokeWidth={2} fillOpacity={1} fill="url(#revGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className={styles.chartCard}>
          <div className={styles.chartHeader}>
            <h2 className={styles.chartTitle}>Order Status &amp; Payment Split</h2>
          </div>
          {statusDist.length === 0 ? (
            <div className={styles.emptyState}>
              <p style={{ margin: 0 }}>No orders in selected period.</p>
            </div>
          ) : (
            <div className={styles.chartWrap}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusDist}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {statusDist.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} formatter={(val, name) => [`${val} order(s)`, name]} />
                  <Legend wrapperStyle={{ fontSize: 12, color: tickColor }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Category & Fabric + Customer Signups Charts */}
      <div className={styles.analyticsGrid2}>
        <section className={styles.chartCard}>
          <div className={styles.chartHeader}>
            <h2 className={styles.chartTitle}>Revenue by Category &amp; Fabric</h2>
          </div>
          {categoryBreakdown.length === 0 ? (
            <div className={styles.emptyState}>
              <p style={{ margin: 0 }}>Category revenue breakdown will appear once orders accumulate.</p>
            </div>
          ) : (
            <div className={styles.chartWrap}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryBreakdown} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="category" tick={{ fontSize: 11, fill: tickColor }} />
                  <YAxis tick={{ fontSize: 11, fill: tickColor }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val, key) => [key === "revenue" ? formatInr(val) : val, key === "revenue" ? "Revenue" : "Units Sold"]}
                  />
                  <Bar dataKey="revenue" fill={primaryChartColor} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          {fabricPerformance.length > 0 && (
            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", fontSize: "0.8rem" }}>
              {fabricPerformance.map((f) => (
                <span key={f.fabric} className={styles.skuCode}>
                  {f.fabric.toUpperCase()}: {f.units} units ({formatInr(f.revenue)})
                </span>
              ))}
            </div>
          )}
        </section>

        <section className={styles.chartCard}>
          <div className={styles.chartHeader}>
            <h2 className={styles.chartTitle}>Payment Method Revenue &amp; Customer Growth</h2>
          </div>
          {paymentDist.length === 0 ? (
            <div className={styles.emptyState}>
              <p style={{ margin: 0 }}>Payment method statistics unavailable for this window.</p>
            </div>
          ) : (
            <div className={styles.chartWrap}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paymentDist} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: tickColor }} />
                  <YAxis type="category" dataKey="method" width={120} tick={{ fontSize: 11, fill: tickColor }} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(val) => [formatInr(val), "Revenue"]} />
                  <Bar dataKey="revenue" fill={secondaryChartColor} radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Bestselling vs Least-Selling Products */}
      <div className={styles.twoCol}>
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Top Bestselling Products</h2>
            <Link href="/admin/products" className={styles.panelLink}>
              Catalogue →
            </Link>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Units Sold</th>
                  <th>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ textAlign: "center", color: "#5C6B5C" }}>
                      No product sales recorded in this period.
                    </td>
                  </tr>
                ) : (
                  topProducts.map((p) => (
                    <tr key={p.productId}>
                      <td>
                        <div className={styles.prodName}>{p.name}</div>
                        <div className={styles.prodVar}>{p.fabricType}</div>
                      </td>
                      <td><strong>{p.units}</strong></td>
                      <td><strong>{formatInr(p.revenue)}</strong></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Slowest Moving Products</h2>
            <Link href="/admin/coupons" className={styles.panelLink}>
              Create Promo →
            </Link>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Units Sold</th>
                  <th>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {leastProducts.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ textAlign: "center", color: "#5C6B5C" }}>
                      No active catalog items found.
                    </td>
                  </tr>
                ) : (
                  leastProducts.map((p) => (
                    <tr key={p.productId}>
                      <td>
                        <div className={styles.prodName}>{p.name}</div>
                        <div className={styles.prodVar}>{p.fabricType}</div>
                      </td>
                      <td>{p.units}</td>
                      <td>{formatInr(p.revenue)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Preserved Recent Orders & Low Stock Alerts */}
      <div className={styles.twoCol}>
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Recent Orders (Quick Fulfillment)</h2>
            <Link href="/admin/orders" className={styles.panelLink}>
              View All Orders →
            </Link>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.slice(0, 6).map((ord) => (
                  <tr key={ord.id}>
                    <td>
                      <span className={styles.orderNum}>{ord.orderNumber}</span>
                    </td>
                    <td>
                      <div className={styles.custName}>{ord.customerName}</div>
                      <div className={styles.custCity}>{ord.shippingCity}</div>
                    </td>
                    <td>
                      <strong>{formatRupees(ord.totalPaise)}</strong>
                    </td>
                    <td>
                      <StatusBadge status={ord.rawOrderStatus || ord.orderStatus} />
                    </td>
                    <td>
                      {ord.orderStatus === "confirmed" && (
                        <button
                          type="button"
                          className={styles.actionBtn}
                          onClick={() => handleStatusChange(ord.id, "Processing")}
                        >
                          Process
                        </button>
                      )}
                      {ord.orderStatus === "processing" && (
                        <button
                          type="button"
                          className={styles.actionBtn}
                          onClick={() => handleStatusChange(ord.id, "Shipped")}
                        >
                          Ship
                        </button>
                      )}
                      {ord.orderStatus === "shipped" && (
                        <button
                          type="button"
                          className={styles.actionBtnSuccess}
                          onClick={() => handleStatusChange(ord.id, "Delivered")}
                        >
                          Deliver
                        </button>
                      )}
                      {ord.orderStatus === "delivered" && (
                        <span className={styles.doneText}>Completed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Low Stock Variants Alert</h2>
            <Link href="/admin/inventory" className={styles.panelLink}>
              Manage Inventory →
            </Link>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Stock</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {lowStockItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: "center", color: "#5C6B5C" }}>
                      All active SKUs are above low-stock threshold.
                    </td>
                  </tr>
                ) : (
                  lowStockItems.slice(0, 6).map((v) => (
                    <tr key={v.id}>
                      <td>
                        <code className={styles.skuCode}>{v.sku}</code>
                      </td>
                      <td>
                        <div className={styles.prodName}>{v.productName}</div>
                        <div className={styles.prodVar}>
                          {v.colour} · Size {v.size}
                        </div>
                      </td>
                      <td>
                        <span className={styles.lowStockBadge}>{v.stockQuantity} left</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={styles.restockBtn}
                          onClick={() => handleQuickRestock(v.id)}
                        >
                          +10 Restock
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
