"use client";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import {
  SearchIcon,
  PackageIcon,
  ShoppingBagIcon,
  UsersIcon,
  BoxesIcon,
  XIcon,
} from "./AdminIcons";
import styles from "@/app/admin/AdminLayout.module.css";

const RECENT_KEY = "bh_admin_recent_searches";

function HighlightMatch({ text = "", query = "" }) {
  const str = String(text || "");
  const q = String(query || "").trim();
  if (!q) return str;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "ig");
  const parts = str.split(regex);
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className={styles.searchHighlight}>
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export default function GlobalSearchModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState({ products: [], orders: [], customers: [], inventory: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      if (Array.isArray(saved)) {
        Promise.resolve().then(() => setRecentSearches(saved.slice(0, 5)));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Keyboard shortcut Ctrl+K / Cmd+K
  useEffect(() => {
    const onGlobalKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 40);
      return () => clearTimeout(t);
    }
  }, [open]);

  const runSearch = useCallback(async (qStr) => {
    const trimmed = qStr.trim();
    if (!trimmed) {
      setResults({ products: [], orders: [], customers: [], inventory: [] });
      setLoading(false);
      setError("");
      return;
    }

    setLoading(true);
    setError("");
    const res = await api.globalSearch(trimmed, 5);
    if (res?.success && res.data) {
      setResults({
        products: res.data.products || [],
        orders: res.data.orders || [],
        customers: res.data.customers || [],
        inventory: res.data.inventory || [],
      });
      setActiveIndex(0);
    } else {
      setError(res?.error?.message || "Failed to query admin search.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      Promise.resolve().then(() => {
        setResults({ products: [], orders: [], customers: [], inventory: [] });
        setLoading(false);
        setError("");
      });
      return;
    }
    const timer = setTimeout(() => {
      runSearch(trimmed);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, open, runSearch]);

  const flatItems = useMemo(() => {
    const list = [];
    for (const p of results.products || []) {
      list.push({
        type: "product",
        id: `prod_${p._id}`,
        href: `/admin/products?search=${encodeURIComponent(p.name || p.slug)}`,
        item: p,
      });
    }
    for (const o of results.orders || []) {
      list.push({
        type: "order",
        id: `ord_${o._id}`,
        href: `/admin/orders?search=${encodeURIComponent(o.orderNumber)}`,
        item: o,
      });
    }
    for (const c of results.customers || []) {
      list.push({
        type: "customer",
        id: `cust_${c._id}`,
        href: `/admin/customers?search=${encodeURIComponent(c.email || c.fullName)}`,
        item: c,
      });
    }
    for (const v of results.inventory || []) {
      list.push({
        type: "inventory",
        id: `inv_${v._id}`,
        href: `/admin/inventory?search=${encodeURIComponent(v.sku)}`,
        item: v,
      });
    }
    return list;
  }, [results]);

  const saveRecentSearch = (term) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recentSearches.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
    setRecentSearches(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleNavigate = (entry) => {
    if (!entry) return;
    if (query.trim()) saveRecentSearch(query.trim());
    setOpen(false);
    router.push(entry.href);
  };

  const handleInputKeyDown = (e) => {
    if (flatItems.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      handleNavigate(flatItems[activeIndex]);
    }
  };

  const totalCount = flatItems.length;

  return (
    <>
      <button
        type="button"
        className={styles.searchTrigger}
        onClick={() => setOpen(true)}
        aria-label="Search products, orders, customers (Ctrl + K)"
      >
        <SearchIcon size={15} className={styles.searchTriggerIcon} />
        <span className={styles.searchTriggerText}>Search products, orders, customers...</span>
        <kbd className={styles.searchKbd}>Ctrl K</kbd>
      </button>

      {open && (
        <div
          className={styles.searchModalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Admin Global Search"
          onClick={() => setOpen(false)}
        >
          <div className={styles.searchModalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.searchInputRow}>
              <SearchIcon size={17} className={styles.searchInputIcon} />
              <input
                ref={inputRef}
                type="text"
                className={styles.searchModalInput}
                placeholder="Search products, orders, customers..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                aria-label="Global search query"
              />
              {query && (
                <button
                  type="button"
                  className={styles.searchClearBtn}
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search query"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                className={styles.searchCloseBtn}
                onClick={() => setOpen(false)}
                aria-label="Close global search"
              >
                <XIcon size={16} />
              </button>
            </div>

            <div className={styles.searchBody}>
              {!query.trim() ? (
                <div className={styles.searchEmptySection}>
                  {recentSearches.length > 0 ? (
                    <>
                      <div className={styles.searchRecentHeader}>
                        <span>Recent Searches</span>
                        <button
                          type="button"
                          className={styles.searchRecentClear}
                          onClick={() => {
                            setRecentSearches([]);
                            try {
                              localStorage.removeItem(RECENT_KEY);
                            } catch {}
                          }}
                        >
                          Clear history
                        </button>
                      </div>
                      <div className={styles.searchChipRow}>
                        {recentSearches.map((term) => (
                          <button
                            key={term}
                            type="button"
                            className={styles.searchChip}
                            onClick={() => setQuery(term)}
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className={styles.searchHintText}>
                      Type a product name, SKU, order number (`BH-...`), customer name, email, or phone number.
                    </p>
                  )}
                </div>
              ) : loading ? (
                <div className={styles.searchStatus}>Searching across store records…</div>
              ) : error ? (
                <div className={styles.searchErrorBox}>
                  <span>{error}</span>
                  <button type="button" className={styles.searchRetryBtn} onClick={() => runSearch(query)}>
                    Retry
                  </button>
                </div>
              ) : totalCount === 0 ? (
                <div className={styles.searchStatus}>
                  No matches found for &ldquo;{query.trim()}&rdquo;.
                </div>
              ) : (
                <div className={styles.searchResultsWrap}>
                  {results.products.length > 0 && (
                    <div className={styles.searchGroup}>
                      <div className={styles.searchGroupLabel}>
                        <PackageIcon size={13} /> Products ({results.products.length})
                      </div>
                      {results.products.map((p) => {
                        const idx = flatItems.findIndex((f) => f.id === `prod_${p._id}`);
                        const isActive = idx === activeIndex;
                        return (
                          <button
                            key={p._id}
                            type="button"
                            className={`${styles.searchResultItem} ${isActive ? styles.searchResultActive : ""}`}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => handleNavigate(flatItems[idx])}
                          >
                            <div className={styles.searchThumbWrap}>
                              {p.image ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={p.image} alt={p.name} className={styles.searchThumbImg} />
                              ) : (
                                <PackageIcon size={16} />
                              )}
                            </div>
                            <div className={styles.searchResultMeta}>
                              <div className={styles.searchResultTitle}>
                                <HighlightMatch text={p.name} query={query} />
                              </div>
                              <div className={styles.searchResultSub}>
                                {p.sku ? (
                                  <>
                                    SKU: <HighlightMatch text={p.sku} query={query} /> ·{" "}
                                  </>
                                ) : null}
                                ₹{p.price || 0} · {p.status}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {results.orders.length > 0 && (
                    <div className={styles.searchGroup}>
                      <div className={styles.searchGroupLabel}>
                        <ShoppingBagIcon size={13} /> Orders ({results.orders.length})
                      </div>
                      {results.orders.map((o) => {
                        const idx = flatItems.findIndex((f) => f.id === `ord_${o._id}`);
                        const isActive = idx === activeIndex;
                        return (
                          <button
                            key={o._id}
                            type="button"
                            className={`${styles.searchResultItem} ${isActive ? styles.searchResultActive : ""}`}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => handleNavigate(flatItems[idx])}
                          >
                            <div className={styles.searchThumbWrap}>
                              <ShoppingBagIcon size={16} />
                            </div>
                            <div className={styles.searchResultMeta}>
                              <div className={styles.searchResultTitle}>
                                #<HighlightMatch text={o.orderNumber} query={query} /> ·{" "}
                                <HighlightMatch text={o.customerName} query={query} />
                              </div>
                              <div className={styles.searchResultSub}>
                                ₹{(o.totalAmount || 0).toLocaleString("en-IN")} · {o.paymentStatus}
                              </div>
                            </div>
                            <span className={styles.searchPill}>{o.orderStatus}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {results.customers.length > 0 && (
                    <div className={styles.searchGroup}>
                      <div className={styles.searchGroupLabel}>
                        <UsersIcon size={13} /> Customers ({results.customers.length})
                      </div>
                      {results.customers.map((c) => {
                        const idx = flatItems.findIndex((f) => f.id === `cust_${c._id}`);
                        const isActive = idx === activeIndex;
                        return (
                          <button
                            key={c._id}
                            type="button"
                            className={`${styles.searchResultItem} ${isActive ? styles.searchResultActive : ""}`}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => handleNavigate(flatItems[idx])}
                          >
                            <div className={styles.searchThumbWrap}>
                              <UsersIcon size={16} />
                            </div>
                            <div className={styles.searchResultMeta}>
                              <div className={styles.searchResultTitle}>
                                <HighlightMatch text={c.fullName || "Customer"} query={query} />
                              </div>
                              <div className={styles.searchResultSub}>
                                <HighlightMatch text={c.email} query={query} />
                                {c.phone ? (
                                  <>
                                    {" "}
                                    · <HighlightMatch text={c.phone} query={query} />
                                  </>
                                ) : null}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {results.inventory.length > 0 && (
                    <div className={styles.searchGroup}>
                      <div className={styles.searchGroupLabel}>
                        <BoxesIcon size={13} /> Inventory / SKUs ({results.inventory.length})
                      </div>
                      {results.inventory.map((v) => {
                        const idx = flatItems.findIndex((f) => f.id === `inv_${v._id}`);
                        const isActive = idx === activeIndex;
                        return (
                          <button
                            key={v._id}
                            type="button"
                            className={`${styles.searchResultItem} ${isActive ? styles.searchResultActive : ""}`}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => handleNavigate(flatItems[idx])}
                          >
                            <div className={styles.searchThumbWrap}>
                              <BoxesIcon size={16} />
                            </div>
                            <div className={styles.searchResultMeta}>
                              <div className={styles.searchResultTitle}>
                                <HighlightMatch text={v.productName} query={query} />
                              </div>
                              <div className={styles.searchResultSub}>
                                SKU: <HighlightMatch text={v.sku} query={query} /> · {v.size} / {v.color}
                              </div>
                            </div>
                            <span className={styles.searchPill}>{v.availableStock} left</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className={styles.searchFooter}>
              <span>↑↓ Navigate</span>
              <span>↵ Open</span>
              <span>Esc Close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
