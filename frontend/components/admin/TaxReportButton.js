"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { downloadCsv } from "./CsvExportButton";
import styles from "@/app/admin/admin.module.css";

function fmtDate(d) {
  return d
    ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "";
}

export default function TaxReportButton({
  range = "30d",
  dateFrom = "",
  dateTo = "",
  label = "⬇ GST Tax Report CSV",
  onComplete,
  onError,
}) {
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    const params = {};
    if (range) params.range = range;
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;

    const res = await api.getTaxReport(params);
    setExporting(false);

    if (!res?.success || !res.data) {
      if (onError) onError(res?.error?.message || "Failed to generate GST / Tax report.");
      return;
    }

    const summary = res.data.summary || {};
    const orders = res.data.orders || [];
    const headers = [
      "Invoice #",
      "Order #",
      "Date",
      "Customer",
      "State",
      "Subtotal (INR)",
      "Discount (INR)",
      "Taxable Value (INR)",
      "GST %",
      "CGST (INR)",
      "SGST (INR)",
      "Total GST (INR)",
      "Shipping (INR)",
      "Gross Total (INR)",
      "Method",
      "Payment Status",
    ];
    const rows = orders.map((r) => [
      r.invoiceNumber,
      r.orderNumber,
      fmtDate(r.date),
      r.customerName,
      r.state,
      r.subtotal,
      r.discount,
      r.taxableValue,
      `${r.gstPercent}%`,
      r.cgst,
      r.sgst,
      r.gstAmount,
      r.shippingFee,
      r.grossTotal,
      r.paymentMethod,
      r.paymentStatus,
    ]);

    if (orders.length > 0) {
      rows.push([
        "TOTAL",
        `${summary.orderCount ?? orders.length} Orders`,
        "",
        summary.gstin ? `GSTIN: ${summary.gstin}` : "",
        summary.taxIncluded ? "Tax Inclusive" : "Tax Exclusive",
        "",
        summary.totalDiscounts ?? 0,
        summary.totalTaxableValue ?? 0,
        `${summary.gstPercent ?? 5}%`,
        summary.cgstTotal ?? 0,
        summary.sgstTotal ?? 0,
        summary.totalGstCollected ?? 0,
        summary.totalShipping ?? 0,
        summary.totalRevenue ?? 0,
        "",
        "",
      ]);
    }

    downloadCsv({
      headers,
      rows,
      filename: `bamboo-hemp-gst-tax-report-${new Date().toISOString().slice(0, 10)}.csv`,
    });

    if (onComplete) onComplete(orders.length, summary);
  };

  return (
    <button
      type="button"
      className={styles.btnSecondary}
      onClick={handleExport}
      disabled={exporting}
    >
      {exporting ? "Generating GST CSV…" : label}
    </button>
  );
}
