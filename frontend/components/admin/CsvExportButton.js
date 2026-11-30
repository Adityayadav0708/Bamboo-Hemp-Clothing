"use client";
import styles from "@/app/admin/admin.module.css";

export function downloadCsv({ headers, rows, filename }) {
  const escapeCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
  const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `report-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function CsvExportButton({
  headers = [],
  rows = [],
  filename = "export.csv",
  label = "⬇ Export CSV",
  disabled = false,
}) {
  return (
    <button
      type="button"
      className={styles.btnSecondary}
      disabled={disabled || rows.length === 0}
      onClick={() => downloadCsv({ headers, rows, filename })}
    >
      {label}
    </button>
  );
}
