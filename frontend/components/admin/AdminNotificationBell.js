"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import {
  BellIcon,
  ShoppingBagIcon,
  AlertTriangleIcon,
  UsersIcon,
  RotateCcwIcon,
  CreditCardIcon,
  MailIcon,
  TruckIcon,
  SettingsIcon,
} from "./AdminIcons";
import styles from "@/app/admin/AdminLayout.module.css";

const TYPE_META = {
  new_order: { icon: ShoppingBagIcon, tone: "info" },
  low_stock: { icon: AlertTriangleIcon, tone: "warning" },
  out_of_stock: { icon: AlertTriangleIcon, tone: "urgent" },
  new_customer: { icon: UsersIcon, tone: "info" },
  return_request: { icon: RotateCcwIcon, tone: "warning" },
  payment_failure: { icon: CreditCardIcon, tone: "urgent" },
  customer_inquiry: { icon: MailIcon, tone: "info" },
  order_status: { icon: TruckIcon, tone: "info" },
  system: { icon: SettingsIcon, tone: "warning" },
};

export default function AdminNotificationBell() {
  const [open, setOpen] = useState(false);
  const [filterTab, setFilterTab] = useState("all"); // all | unread
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingList, setLoadingList] = useState(false);
  const wrapRef = useRef(null);

  const fetchAlerts = useCallback(async (tab = filterTab) => {
    const params = { limit: 10 };
    if (tab === "unread") params.filter = "unread";
    const res = await api.getNotifications(params);
    if (res?.success && res.data) {
      setNotifications(res.data.notifications || []);
      setUnreadCount(res.data.unreadCount || 0);
    }
  }, [filterTab]);

  const pollUnreadCount = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    if (open) {
      await fetchAlerts(filterTab);
      return;
    }
    const res = await api.getUnreadNotificationCount();
    if (res?.success && typeof res.data?.unreadCount === "number") {
      setUnreadCount(res.data.unreadCount);
    }
  }, [open, filterTab, fetchAlerts]);

  useEffect(() => {
    let active = true;
    api.getNotifications({ limit: 10 }).then((res) => {
      if (active && res?.success && res.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    });
    const interval = setInterval(() => {
      pollUnreadCount();
    }, 30000);
    const onFocus = () => {
      pollUnreadCount();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [pollUnreadCount]);

  useEffect(() => {
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, []);

  const handleToggleOpen = async () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      setLoadingList(true);
      await fetchAlerts(filterTab);
      setLoadingList(false);
    }
  };

  const handleSwitchTab = async (nextTab) => {
    setFilterTab(nextTab);
    setLoadingList(true);
    await fetchAlerts(nextTab);
    setLoadingList(false);
  };

  const handleMarkRead = async (id) => {
    await api.markNotificationRead(id);
    await fetchAlerts(filterTab);
  };

  const handleMarkAll = async () => {
    await api.markAllNotificationsRead();
    await fetchAlerts(filterTab);
  };

  return (
    <div ref={wrapRef} className={styles.bellWrap}>
      <button
        type="button"
        className={styles.topbarIconBtn}
        onClick={handleToggleOpen}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        title="Notifications"
      >
        <BellIcon size={17} />
        {unreadCount > 0 && (
          <span className={styles.bellBadge}>{unreadCount > 99 ? "99+" : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className={styles.bellDropdown} role="region" aria-label="Notifications">
          <div className={styles.bellHead}>
            <div className={styles.bellTitleRow}>
              <strong>Notifications</strong>
              {unreadCount > 0 && (
                <button type="button" className={styles.bellMarkAll} onClick={handleMarkAll}>
                  Mark all as read
                </button>
              )}
            </div>
            <div className={styles.bellTabs}>
              <button
                type="button"
                className={`${styles.bellTabBtn} ${filterTab === "all" ? styles.bellTabActive : ""}`}
                onClick={() => handleSwitchTab("all")}
              >
                All
              </button>
              <button
                type="button"
                className={`${styles.bellTabBtn} ${filterTab === "unread" ? styles.bellTabActive : ""}`}
                onClick={() => handleSwitchTab("unread")}
              >
                Unread ({unreadCount})
              </button>
            </div>
          </div>

          <div className={styles.bellList}>
            {loadingList ? (
              <p className={styles.bellEmpty}>Loading notifications…</p>
            ) : notifications.length === 0 ? (
              <p className={styles.bellEmpty}>
                {filterTab === "unread" ? "All caught up — no unread alerts." : "No notifications yet."}
              </p>
            ) : (
              notifications.map((n) => {
                const meta = TYPE_META[n.type] || { icon: BellIcon, tone: "info" };
                const TypeIcon = meta.icon;
                const sevTone = n.severity === "urgent" ? "urgent" : n.severity === "warning" ? "warning" : meta.tone;
                const iconToneClass =
                  sevTone === "urgent"
                    ? styles.notifIconUrgent
                    : sevTone === "warning"
                    ? styles.notifIconWarning
                    : styles.notifIconInfo;

                return (
                  <div
                    key={n._id}
                    className={`${styles.bellItem} ${!n.isRead ? styles.bellItemUnread : ""}`}
                  >
                    <span className={`${styles.notifTypeIcon} ${iconToneClass}`}>
                      <TypeIcon size={14} />
                    </span>
                    <div className={styles.bellContent}>
                      <Link
                        href={n.link || "/admin"}
                        className={styles.bellTitle}
                        onClick={() => {
                          if (!n.isRead) handleMarkRead(n._id);
                          setOpen(false);
                        }}
                      >
                        {n.title}
                      </Link>
                      <p className={styles.bellMsg}>{n.message}</p>
                      <span className={styles.bellTime}>
                        {new Date(n.createdAt).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    {!n.isRead && (
                      <button
                        type="button"
                        className={styles.bellDotBtn}
                        onClick={() => handleMarkRead(n._id)}
                        title="Mark as read"
                        aria-label="Mark as read"
                      >
                        ●
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className={styles.bellFooter}>
            <Link href="/admin/notifications" onClick={() => setOpen(false)}>
              View All Notification History →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
