"use client";
import styles from "@/app/admin/admin.module.css";

const GREEN_STATUSES = new Set([
  "delivered",
  "captured",
  "paid",
  "refunded",
  "active",
  "resolved",
  "healthy",
  "completed",
  "returned",
]);

const BLUE_STATUSES = new Set([
  "shipped",
  "approved",
  "pickup scheduled",
  "in_progress",
  "refund processing",
  "buyer",
  "repeat buyer",
]);

const GOLD_STATUSES = new Set([
  "processing",
  "pending",
  "created",
  "requested",
  "partially refunded",
  "low stock",
]);

const RED_STATUSES = new Set([
  "cancelled",
  "failed",
  "rejected",
  "archived",
  "inactive",
  "out of stock",
]);

export default function StatusBadge({ status = "" }) {
  const key = String(status).trim().toLowerCase();
  let tone = styles.statusDraft;
  if (GREEN_STATUSES.has(key)) tone = styles.statusActive;
  else if (RED_STATUSES.has(key)) tone = styles.statusArchived;
  else if (BLUE_STATUSES.has(key)) tone = styles.badgeBlue;
  else if (GOLD_STATUSES.has(key)) tone = styles.badgeGold;

  return <span className={`${styles.statusBadge} ${tone}`}>{status || "—"}</span>;
}
