"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import styles from "./ShopByCategory.module.css";

const CATEGORY_TABS = [
  {
    id: "men",
    label: "Men",
    ctaLabel: "Shop All Men's Products",
    ctaHref: "/shop?gender=men",
    items: [
      {
        id: "men-bamboo-tees",
        name: "Men's Bamboo Crew Tees",
        subtitle: "Ultra-soft everyday round neck",
        href: "/product/bamboo-round-neck-tshirt-men",
        image: "/images/products/heelium-men-tee-black.png",
      },
      {
        id: "men-polos",
        name: "Men's Bamboo Polos",
        subtitle: "Tailored collar smart-casual",
        href: "/product/bamboo-polo-tshirt-men",
        image: "/images/products/heelium-men-polo-black.png",
      },
      {
        id: "men-hemp-tees",
        name: "Men's Hemp Crew Tees",
        subtitle: "Structured 55% Himalayan hemp",
        href: "/shop?gender=men&category=hemp-tshirts",
        image: "/images/products/hemp-men-round-neck-t-shirt-2-2.webp",
      },
      {
        id: "men-trunks",
        name: "Men's Bamboo Trunks",
        subtitle: "Anti-chafing cooling waistband",
        href: "/category/mens-innerwear",
        image: "/images/products/heelium-men-trunk-pack3.jpg",
      },
    ],
  },
  {
    id: "women",
    label: "Women",
    ctaLabel: "Shop All Women's Products",
    ctaHref: "/shop?gender=women",
    items: [
      {
        id: "women-bamboo-tees",
        name: "Women's Bamboo Tees",
        subtitle: "Second-skin draped fit",
        href: "/product/bamboo-round-neck-tshirt-women",
        image: "/images/products/heelium-women-tee-white.png",
      },
      {
        id: "women-tanks",
        name: "Racerback Tank Tops",
        subtitle: "Featherweight breathable weave",
        href: "/product/bamboo-racerback-tank-top-women",
        image: "/images/products/heelium-women-tank-blue.png",
      },
      {
        id: "women-hemp-tees",
        name: "Unisex Hemp Oversized",
        subtitle: "Relaxed boxy everyday tees",
        href: "/shop?gender=women&category=hemp-tshirts",
        image: "/images/products/hemp-cute-oversized-unisex-t-shirts-2.webp",
      },
      {
        id: "women-innerwear",
        name: "Women's Bamboo Innerwear",
        subtitle: "Laser-cut zero-line comfort",
        href: "/category/womens-innerwear",
        image: "/images/products/heelium-women-bikini-pack2.webp",
      },
    ],
  },
  {
    id: "undergarments",
    label: "Undergarments",
    ctaLabel: "Shop All Undergarments",
    ctaHref: "/shop?gender=undergarments",
    items: [
      {
        id: "ug-men-pack3",
        name: "Men's Bamboo Trunks (3-Pack)",
        subtitle: "Multi-pack value bundle",
        href: "/product/bamboo-underwear-trunk-men-pack3",
        image: "/images/products/heelium-men-trunk-pack3.jpg",
      },
      {
        id: "ug-men-single",
        name: "Men's Bamboo Trunk (Single)",
        subtitle: "Classic anti-odor comfort",
        href: "/product/bamboo-underwear-trunk-men-pack1",
        image: "/images/products/heelium-men-trunk-black.jpg",
      },
      {
        id: "ug-women-bikini",
        name: "Women's Bikini Pack of 2",
        subtitle: "Pure bamboo inner gusset",
        href: "/product/bamboo-bikini-underwear-women-pack2",
        image: "/images/products/heelium-women-bikini-pack2.webp",
      },
      {
        id: "ug-women-briefs",
        name: "Women's Briefs (3-Pack)",
        subtitle: "Mid-rise seamless daily pack",
        href: "/product/bamboo-brief-women-pack3",
        image: "/images/products/heelium-women-brief-pack3.webp",
      },
    ],
  },
];

export default function ShopByCategory() {
  const [activeTabId, setActiveTabId] = useState("men");
  const activeGroup = CATEGORY_TABS.find((t) => t.id === activeTabId) || CATEGORY_TABS[0];

  return (
    <section className={styles.section} aria-labelledby="featured-categories-heading">
      <div className={styles.container}>
        <div className={styles.header}>
          <div>
            <h2 id="featured-categories-heading" className={styles.heading}>
              Shop by category
            </h2>
            <p className={styles.subheading}>
              Browse everyday essentials curated separately for men, women, and natural-fibre undergarments.
            </p>
          </div>
          <Link href={activeGroup.ctaHref} className={styles.viewAll}>
            {activeGroup.ctaLabel} &rarr;
          </Link>
        </div>

        {/* Interactive Men / Women / Undergarments Pills */}
        <div className={styles.tabsRow} role="tablist" aria-label="Department categories">
          {CATEGORY_TABS.map((tab) => {
            const isSelected = tab.id === activeTabId;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTabId(tab.id)}
                className={`${styles.tabPill} ${isSelected ? styles.tabPillActive : ""}`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Category Cards Grid */}
        <div className={styles.grid} role="tabpanel" aria-label={activeGroup.label}>
          {activeGroup.items.map((cat) => (
            <Link
              key={cat.id}
              href={cat.href}
              className={styles.card}
              aria-label={`${activeGroup.label}: ${cat.name}`}
            >
              <div className={styles.imgWrap}>
                <Image
                  src={cat.image}
                  alt={`${activeGroup.label} — ${cat.name}`}
                  fill
                  className={styles.img}
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw"
                />
                <span className={styles.overlayBar}>
                  {cat.name}
                </span>
              </div>
              <div className={styles.cardMeta}>
                <span className={styles.cardSubtitle}>{cat.subtitle}</span>
                <span className={styles.cardArrow}>Explore &rarr;</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
