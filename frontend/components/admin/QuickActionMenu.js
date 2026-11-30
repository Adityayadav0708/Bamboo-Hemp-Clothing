"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  PlusIcon,
  PackageIcon,
  FolderPlusIcon,
  ShoppingBagIcon,
  BoxesIcon,
  TagIcon,
  UsersIcon,
  SettingsIcon,
} from "./AdminIcons";
import styles from "@/app/admin/AdminLayout.module.css";

const QUICK_ACTIONS = [
  {
    key: "add-product",
    label: "Add New Product",
    hint: "Create catalogue item & SKUs",
    href: "/admin/products?action=new",
    icon: PackageIcon,
    shortcut: "P",
  },
  {
    key: "create-category",
    label: "Create Category",
    hint: "Add storefront collection",
    href: "/admin/categories?action=new",
    icon: FolderPlusIcon,
    shortcut: "C",
  },
  {
    key: "view-orders",
    label: "View All Orders",
    hint: "Manage fulfillment & shipments",
    href: "/admin/orders",
    icon: ShoppingBagIcon,
    shortcut: "O",
  },
  {
    key: "open-inventory",
    label: "Open Inventory",
    hint: "Adjust SKU stock levels",
    href: "/admin/inventory",
    icon: BoxesIcon,
    shortcut: "I",
  },
  {
    key: "create-coupon",
    label: "Create Coupon",
    hint: "Add percentage or flat discount",
    href: "/admin/coupons?action=new",
    icon: TagIcon,
    shortcut: "D",
  },
  {
    key: "view-customers",
    label: "View Customers",
    hint: "Inspect segments & CRM",
    href: "/admin/customers",
    icon: UsersIcon,
    shortcut: "U",
  },
  {
    key: "open-settings",
    label: "Open Store Settings",
    hint: "Shipping, GST & checkout rules",
    href: "/admin/settings",
    icon: SettingsIcon,
    shortcut: "S",
  },
];

export default function QuickActionMenu() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [focusIdx, setFocusIdx] = useState(0);
  const wrapRef = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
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

  const triggerAction = (item) => {
    if (!item) return;
    setOpen(false);
    router.push(item.href);
  };

  const handleMenuKeyDown = (e) => {
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocusIdx((p) => (p + 1) % QUICK_ACTIONS.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocusIdx((p) => (p - 1 + QUICK_ACTIONS.length) % QUICK_ACTIONS.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      triggerAction(QUICK_ACTIONS[focusIdx]);
    }
  };

  return (
    <div ref={wrapRef} className={styles.quickWrap} onKeyDown={handleMenuKeyDown}>
      <button
        type="button"
        className={styles.quickBtn}
        onClick={() => {
          setFocusIdx(0);
          setOpen((p) => !p);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Quick actions menu"
      >
        <PlusIcon size={14} />
        <span className={styles.quickBtnText}>Create New</span>
      </button>

      {open && (
        <div className={styles.quickDropdown} role="menu" aria-label="Quick admin actions">
          <div className={styles.menuHeading}>Quick Actions</div>
          {QUICK_ACTIONS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                className={`${styles.quickItem} ${idx === focusIdx ? styles.quickItemActive : ""}`}
                onMouseEnter={() => setFocusIdx(idx)}
                onClick={() => triggerAction(item)}
              >
                <span className={styles.quickItemIcon}>
                  <Icon size={15} />
                </span>
                <span className={styles.quickItemBody}>
                  <span className={styles.quickItemLabel}>{item.label}</span>
                  <span className={styles.quickItemHint}>{item.hint}</span>
                </span>
                <kbd className={styles.quickShortcut}>{item.shortcut}</kbd>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
