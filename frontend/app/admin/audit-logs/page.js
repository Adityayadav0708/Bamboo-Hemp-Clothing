"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { StatusBadge, CsvExportButton, TableSkeleton } from "@/components/admin";
import styles from "../admin.module.css";

const RESOURCE_TYPES = [
  "all",
  "Product",
  "Variant",
  "Category",
  "Order",
  "Coupon",
  "ReturnRequest",
  "Payment",
  "User",
  "StoreSettings",
  "StoreContent",
];

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [actor, setActor] = useState("");
  const [action, setAction] = useState("");
  const [resourceType, setResourceType] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    const params = { limit: 150 };
    if (search.trim()) params.search = search.trim();
    if (actor.trim()) params.actor = actor.trim();
    if (action.trim()) params.action = action.trim();
    if (resourceType !== "all") params.resourceType = resourceType;
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;

    const res = await api.getFilteredAuditLogs(params);
    if (res?.success && Array.isArray(res.data)) {
      setLogs(res.data);
      setTotal(res.total ?? res.data.length);
    } else {
      const localLogs = api.getAdminData()?.auditLogs || [];
      setLogs(localLogs);
      setTotal(localLogs.length);
    }
    setLoading(false);
  }, [search, actor, action, resourceType, dateFrom, dateTo]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadLogs();
    }, 180);
    return () => clearTimeout(t);
  }, [loadLogs]);

  const handleResetFilters = () => {
    setSearch("");
    setActor("");
    setAction("");
    setResourceType("all");
    setDateFrom("");
    setDateTo("");
  };

  const hasFilters = Boolean(
    search || actor || action || resourceType !== "all" || dateFrom || dateTo
  );

  return (
    <div className={styles.pageWrapper}>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.title}>Immutable Audit Trail</h1>
          <p className={styles.subtitle}>
            Append-only security log of all admin mutations and state transitions (edits &amp; deletions disabled).
          </p>
        </div>
        <CsvExportButton
          headers={["Timestamp", "Actor Email", "Actor Role", "Action", "Resource Type", "Resource ID", "Summary"]}
          rows={logs.map((log) => [
            new Date(log.timestamp || log.createdAt).toISOString(),
            log.actorEmail,
            log.actorRole,
            log.action,
            log.resourceType,
            log.resourceId,
            log.summary,
          ])}
          filename={`bamboo-hemp-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`}
          label="⬇ Export Audit CSV"
        />
      </div>

      <div className={styles.filterRow}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search event summary, action, resource ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <input
          type="text"
          className={styles.filterSelect}
          placeholder="Filter actor email..."
          value={actor}
          onChange={(e) => setActor(e.target.value)}
          aria-label="Filter by actor email"
        />
        <input
          type="text"
          className={styles.filterSelect}
          placeholder="Action code (e.g. product)"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          aria-label="Filter by action code"
        />
        <select
          className={styles.filterSelect}
          value={resourceType}
          onChange={(e) => setResourceType(e.target.value)}
          aria-label="Filter by resource type"
        >
          {RESOURCE_TYPES.map((rt) => (
            <option key={rt} value={rt}>
              {rt === "all" ? "All Resources" : rt}
            </option>
          ))}
        </select>
        <input
          type="date"
          className={styles.filterSelect}
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="Audit start date"
        />
        <input
          type="date"
          className={styles.filterSelect}
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="Audit end date"
        />
        {hasFilters && (
          <button type="button" className={styles.btnSmall} onClick={handleResetFilters}>
            Reset
          </button>
        )}
      </div>

      {loading ? (
        <TableSkeleton rows={7} cols={5} />
      ) : (
        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Audit Events ({total} matching record{total === 1 ? "" : "s"})</h2>
          </div>

          {logs.length === 0 ? (
            <div className={styles.emptyState}>
              <div className={styles.emptyIcon}>🛡️</div>
              <h3>No audit events found</h3>
              <p>Try widening your search criteria or clearing active date filters.</p>
            </div>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Resource</th>
                    <th>Event Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id || log._id}>
                      <td>
                        <span style={{ fontSize: "0.75rem", fontFamily: "monospace", color: "var(--admin-text-muted)", whiteSpace: "nowrap" }}>
                          {new Date(log.timestamp || log.createdAt).toLocaleString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </span>
                      </td>
                      <td>
                        <div>
                          <StatusBadge status={log.actorRole || "admin"} />
                          <div style={{ fontSize: "0.75rem", color: "var(--admin-text-muted)", marginTop: "3px" }}>
                            {log.actorEmail}
                          </div>
                        </div>
                      </td>
                      <td>
                        <code className={styles.skuCode}>{log.action}</code>
                      </td>
                      <td>
                        <span style={{ fontSize: "0.8125rem", fontWeight: 500 }}>
                          {log.resourceType}
                        </span>
                        {log.resourceId && (
                          <div style={{ fontSize: "0.6875rem", color: "var(--admin-text-muted)", wordBreak: "break-all", maxWidth: 160 }}>
                            {log.resourceId}
                          </div>
                        )}
                      </td>
                      <td>
                        <span style={{ fontSize: "0.8125rem", color: "var(--admin-text)" }}>
                          {log.summary}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
