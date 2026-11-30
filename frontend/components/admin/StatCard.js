"use client";
import styles from "@/app/admin/admin.module.css";

export default function StatCard({ label, value, subtext, tone = "default" }) {
  const cardToneClass =
    tone === "alert"
      ? styles.kpiCardAlert
      : tone === "danger"
      ? styles.kpiCardDanger
      : tone === "success"
      ? styles.kpiCardSuccess
      : "";

  return (
    <div className={`${styles.kpiCard} ${cardToneClass}`}>
      <span className={styles.kpiLabel}>{label}</span>
      <span className={styles.kpiValue}>{value}</span>
      {subtext && (
        <span className={tone === "alert" || tone === "danger" ? styles.kpiAlertSub : styles.kpiSub}>
          {subtext}
        </span>
      )}
    </div>
  );
}
