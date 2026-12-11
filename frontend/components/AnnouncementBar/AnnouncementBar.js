"use client";
import { useState, useEffect } from "react";
import { getPublicStoreContent } from "@/services/api/orderService";
import styles from "./AnnouncementBar.module.css";

const DEFAULT_ANNOUNCEMENT =
  "🌿 Free Shipping on Orders Over ₹999  |  Tervana Everyday Essentials  |  100% Skin-Friendly";

export default function AnnouncementBar() {
  const [text, setText] = useState(DEFAULT_ANNOUNCEMENT);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let active = true;
    getPublicStoreContent().then((data) => {
      if (active && data) {
        if (data.announcementActive === false) setVisible(false);
        else if (data.announcementText) setText(data.announcementText);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (!visible) return null;

  return (
    <div className={styles.bar} role="region" aria-label="Announcements">
      <p className={styles.text}>{text}</p>
    </div>
  );
}
