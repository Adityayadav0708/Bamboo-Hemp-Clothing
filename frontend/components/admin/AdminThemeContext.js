"use client";
import { createContext, useContext, useState, useEffect, useRef } from "react";
import { SunIcon, MoonIcon, MonitorIcon, CheckIcon } from "./AdminIcons";
import styles from "@/app/admin/AdminLayout.module.css";

const THEME_STORAGE_KEY = "bh_admin_theme";
const VALID_MODES = ["light", "dark", "system"];

const AdminThemeContext = createContext({
  themeMode: "light",
  resolvedTheme: "light",
  setThemeMode: () => {},
});

function getSystemPref() {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function AdminThemeProvider({ children }) {
  const [themeMode, setThemeModeState] = useState("light");
  const [systemPref, setSystemPref] = useState("light");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    const initialMode = VALID_MODES.includes(saved) ? saved : "system";
    const mq = window.matchMedia("(prefers-color-scheme: dark)");

    Promise.resolve().then(() => {
      setThemeModeState(initialMode);
      setSystemPref(mq.matches ? "dark" : "light");
    });

    const onChange = (e) => setSystemPref(e.matches ? "dark" : "light");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const resolvedTheme = themeMode === "system" ? systemPref : themeMode;

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.setAttribute("data-admin-theme", resolvedTheme);
    return () => {
      document.documentElement.removeAttribute("data-admin-theme");
    };
  }, [resolvedTheme]);

  const setThemeMode = (nextMode) => {
    const clean = VALID_MODES.includes(nextMode) ? nextMode : "light";
    setThemeModeState(clean);
    const resolved = clean === "system" ? getSystemPref() : clean;
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, clean);
      } catch {
        // Ignore storage quota errors
      }
    }
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-admin-theme", resolved);
    }
  };

  return (
    <AdminThemeContext.Provider value={{ themeMode, resolvedTheme, setThemeMode }}>
      {children}
    </AdminThemeContext.Provider>
  );
}

export function useAdminTheme() {
  return useContext(AdminThemeContext);
}

export function ThemeSwitcher() {
  const { themeMode, resolvedTheme, setThemeMode } = useAdminTheme();
  const [open, setOpen] = useState(false);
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

  const options = [
    { key: "light", label: "Light Mode", icon: SunIcon },
    { key: "dark", label: "Dark Mode", icon: MoonIcon },
    { key: "system", label: "System Default", icon: MonitorIcon },
  ];

  const ActiveIcon =
    themeMode === "system" ? MonitorIcon : resolvedTheme === "dark" ? MoonIcon : SunIcon;

  return (
    <div ref={wrapRef} className={styles.themeWrap}>
      <button
        type="button"
        className={styles.topbarIconBtn}
        onClick={() => setOpen((p) => !p)}
        aria-label="Toggle color theme"
        aria-expanded={open}
        title={`Theme: ${themeMode === "system" ? `System (${resolvedTheme})` : themeMode}`}
      >
        <ActiveIcon size={16} />
      </button>

      {open && (
        <div className={styles.themeMenu} role="menu" aria-label="Choose theme">
          <div className={styles.menuHeading}>Appearance</div>
          {options.map((opt) => {
            const Icon = opt.icon;
            const selected = themeMode === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                className={`${styles.themeMenuItem} ${selected ? styles.themeMenuItemActive : ""}`}
                onClick={() => {
                  setThemeMode(opt.key);
                  setOpen(false);
                }}
              >
                <span className={styles.themeMenuItemLeft}>
                  <Icon size={15} />
                  <span>{opt.label}</span>
                </span>
                {selected && <CheckIcon size={14} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
