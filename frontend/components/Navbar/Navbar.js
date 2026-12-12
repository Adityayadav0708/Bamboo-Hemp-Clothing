"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCart } from "@/hooks/useCart";
import { useAuth } from "@/hooks/useAuth";
import MobileNavigation from "@/components/MobileNavigation";
import SearchBar from "@/components/SearchBar";
import styles from "./Navbar.module.css";

const MEGA_MENUS = {
  men: {
    heading: "Shop Men",
    viewAllHref: "/shop?gender=men",
    items: [
      {
        label: "MEN'S BAMBOO CREW TEES",
        href: "/product/bamboo-round-neck-tshirt-men",
        image: "/images/products/heelium-men-tee-black.png",
      },
      {
        label: "MEN'S BAMBOO POLOS",
        href: "/product/bamboo-polo-tshirt-men",
        image: "/images/products/heelium-men-polo-black.png",
      },
      {
        label: "MEN'S HEMP CREW TEES",
        href: "/product/mens-hemp-round-neck-tshirt-be-strong",
        image: "/images/products/hemp-men-round-neck-t-shirt-2-2.webp",
      },
      {
        label: "OVERSIZED HEMP TEES",
        href: "/shop?gender=men&category=hemp-tshirts",
        image: "/images/home/bestseller_2.png",
      },
      {
        label: "MEN'S BAMBOO TRUNKS",
        href: "/category/mens-innerwear",
        image: "/images/products/heelium-men-trunk-pack3.jpg",
      },
      {
        label: "ALL MEN'S ESSENTIALS",
        href: "/shop?gender=men",
        image: "/images/home/hd/green_tee_hd.jpg",
      },
    ],
  },
  women: {
    heading: "Shop Women",
    viewAllHref: "/shop?gender=women",
    items: [
      {
        label: "WOMEN'S BAMBOO TEES",
        href: "/product/bamboo-round-neck-tshirt-women",
        image: "/images/products/heelium-women-tee-white.png",
      },
      {
        label: "WOMEN'S RACERBACK TANKS",
        href: "/product/bamboo-racerback-tank-top-women",
        image: "/images/products/heelium-women-tank-blue.png",
      },
      {
        label: "WOMEN'S BIKINI BRIEFS",
        href: "/product/bamboo-bikini-underwear-women-pack2",
        image: "/images/products/heelium-women-bikini-pack2.webp",
      },
      {
        label: "WOMEN'S EVERYDAY BRIEFS",
        href: "/product/bamboo-brief-women-pack3",
        image: "/images/products/heelium-women-brief-pack3.webp",
      },
      {
        label: "UNISEX HEMP TEES",
        href: "/shop?gender=women&category=hemp-tshirts",
        image: "/images/products/hemp-cute-oversized-unisex-t-shirts-2.webp",
      },
      {
        label: "ALL WOMEN'S ESSENTIALS",
        href: "/shop?gender=women",
        image: "/images/home/hd/neutral_tee_hd.jpg",
      },
    ],
  },
};

const NAV_LINKS = [
  { label: "Shop All", href: "/shop" },
  { label: "Men", href: "/shop?gender=men", megaKey: "men" },
  { label: "Women", href: "/shop?gender=women", megaKey: "women" },
  { label: "Undergarments", href: "/shop?gender=undergarments" },
  { label: "Our Story", href: "/about" },
  { label: "Why Bamboo & Hemp", href: "/materials" },
];

const MOBILE_NAV_LINKS = [
  { label: "Shop All", href: "/shop" },
  { label: "Men's Collection", href: "/shop?gender=men" },
  { label: "Women's Collection", href: "/shop?gender=women" },
  { label: "Undergarments", href: "/shop?gender=undergarments" },
  { label: "Bestsellers", href: "/shop?collection=bestsellers" },
  { label: "New Launches", href: "/shop?collection=new-launch" },
  { label: "Combo Packs", href: "/shop?collection=combo-pack" },
  { label: "Our Story", href: "/about" },
  { label: "Fabric Guide", href: "/materials" },
  { label: "Contact", href: "/contact" },
];

export default function Navbar() {
  const pathname = usePathname();
  const { itemCount } = useCart();
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeMega, setActiveMega] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") setActiveMega(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openMega = (key) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setActiveMega(key);
  };

  const scheduleCloseMega = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setActiveMega(null), 130);
  };

  const megaData = activeMega ? MEGA_MENUS[activeMega] : null;

  return (
    <>
      <header
        className={`${styles.navbar} ${scrolled ? styles.scrolled : ""}`}
        onMouseLeave={scheduleCloseMega}
      >
        <div className={styles.inner}>
          {/* ── Mobile Left Menu Toggle ── */}
          <button
            className={styles.hamburger}
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>

          {/* ── Desktop Left Nav ── */}
          <nav className={styles.desktopNav} aria-label="Main navigation">
            {NAV_LINKS.map((link) => {
              const baseHref = link.href.split("?")[0];
              const isActive =
                baseHref === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(baseHref) && !link.megaKey && link.href === "/shop";
              const isMegaOpen = link.megaKey && activeMega === link.megaKey;

              return (
                <div
                  key={link.label}
                  className={styles.navItemWrap}
                  onMouseEnter={() => (link.megaKey ? openMega(link.megaKey) : setActiveMega(null))}
                >
                  <Link
                    href={link.href}
                    className={`${styles.navLink} ${isActive || isMegaOpen ? styles.navLinkActive : ""}`}
                    onClick={() => setActiveMega(null)}
                  >
                    <span>{link.label}</span>
                    {link.megaKey && (
                      <svg
                        width="11"
                        height="11"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className={`${styles.navChevron} ${isMegaOpen ? styles.navChevronOpen : ""}`}
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    )}
                  </Link>
                </div>
              );
            })}
          </nav>

          {/* ── Centered Brand Logo (Ecentric Header Style) ── */}
          <Link href="/" className={styles.logo} aria-label="Tervana homepage">
            <span className={styles.logoBadge} aria-hidden="true">
              TV
            </span>
            <span className={styles.brandTitle}>TERVANA</span>
          </Link>

          {/* ── Right Actions ── */}
          <div className={styles.actions}>
            <button
              className={styles.iconBtn}
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Open search"
              aria-expanded={searchOpen}
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </button>

            <Link
              href={user ? "/account" : "/login"}
              className={styles.accountCircleBtn}
              aria-label={user ? "My account" : "Sign in"}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </Link>

            {(user?.role === "admin" || user?.role === "super_admin") && (
              <Link
                href="/admin"
                className={styles.adminPillBtn}
                title="Admin Console"
                aria-label="Admin Console"
              >
                ADMIN
              </Link>
            )}

            <Link
              href="/cart"
              className={styles.cartBtn}
              aria-label={`Shopping bag — ${itemCount} items`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              {itemCount > 0 && <span className={styles.cartBadge}>{itemCount}</span>}
            </Link>
          </div>
        </div>

        {/* ── Ecentric-style Photo Mega-Menu Dropdown ── */}
        {megaData && (
          <div
            className={styles.megaMenu}
            onMouseEnter={() => openMega(activeMega)}
            onMouseLeave={scheduleCloseMega}
            role="region"
            aria-label={megaData.heading}
          >
            <div className={styles.megaPanel}>
              <div className={styles.megaGrid}>
                {megaData.items.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={styles.megaCard}
                    onClick={() => setActiveMega(null)}
                  >
                    <div className={styles.megaImgWrap}>
                      <Image
                        src={item.image}
                        alt={item.label}
                        fill
                        sizes="200px"
                        className={styles.megaImg}
                      />
                      <span className={styles.megaLabelBar}>{item.label}</span>
                    </div>
                  </Link>
                ))}
              </div>
              <div className={styles.megaFooter}>
                <Link
                  href={megaData.viewAllHref}
                  className={styles.megaViewAll}
                  onClick={() => setActiveMega(null)}
                >
                  View All {megaData.heading} &rarr;
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Slide-out search drawer */}
      {searchOpen && (
        <div className={styles.searchDrawer}>
          <div className={styles.searchInner}>
            <SearchBar autoFocus onSelect={() => setSearchOpen(false)} />
            <button
              className={styles.closeSearch}
              onClick={() => setSearchOpen(false)}
              aria-label="Close search"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Mobile drawer */}
      <MobileNavigation
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        links={MOBILE_NAV_LINKS}
        user={user}
        itemCount={itemCount}
      />
    </>
  );
}
