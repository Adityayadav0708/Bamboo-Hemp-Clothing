"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { MOCK_PRODUCTS } from "@/data/products";
import { normalizeProduct, findMatchingVariantId } from "@/services/api/productService";
import { useCart } from "@/hooks/useCart";
import styles from "./BestsellerSection.module.css";

const FAVORITE_TABS = [
  {
    id: "bestsellers",
    label: "Bestsellers",
    ctaHref: "/shop?collection=bestsellers",
  },
  {
    id: "new-launch",
    label: "New Launch",
    ctaHref: "/shop?collection=new-launch",
  },
  {
    id: "combo-pack",
    label: "Combo Pack",
    ctaHref: "/shop?collection=combo-pack",
  },
];

function FavoriteProductCard({ product }) {
  const { addItem } = useCart();
  const [hovered, setHovered] = useState(false);
  const [selectedColorSlug, setSelectedColorSlug] = useState(product.colors?.[0]?.slug || "");
  const [addedSize, setAddedSize] = useState("");

  const colorPreviewIndex =
    selectedColorSlug && product.colorImageMap && product.colorImageMap[selectedColorSlug] !== undefined
      ? product.colorImageMap[selectedColorSlug]
      : 0;

  const altImageIndex = colorPreviewIndex === 0 && product.images?.length > 1 ? 1 : 0;
  const activeImg =
    hovered && product.images?.length > 1
      ? product.images[altImageIndex] || product.images[0]
      : product.images?.[colorPreviewIndex] || product.images?.[0] || "/images/products/heelium-men-tee-black.png";

  const discountPct =
    product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;

  function handleTapSize(size) {
    const colorSlug = selectedColorSlug || product.colors?.[0]?.slug || "standard";
    const variantId = findMatchingVariantId(product, size, colorSlug);
    addItem({ ...product, variantId }, 1, size, colorSlug);
    setAddedSize(size);
    setTimeout(() => setAddedSize(""), 1400);
  }

  return (
    <article className={styles.card}>
      <Link
        href={`/product/${product.slug}`}
        className={styles.imgWrap}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        aria-label={`View ${product.name}`}
      >
        <Image
          src={activeImg}
          alt={product.name}
          fill
          className={styles.img}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw"
        />
        {discountPct > 0 && (
          <span className={styles.discountBadge}>{discountPct}% off</span>
        )}
        {product.images?.length > 1 && (
          <span className={styles.angleHint}>
            {hovered ? "Alternate view" : `${product.images.length} views`}
          </span>
        )}
      </Link>

      <div className={styles.info}>
        <div className={styles.ratingLine}>
          <span className={styles.stars} aria-hidden="true">★</span>
          <span>
            {Number(product.rating || 4.8).toFixed(1)} ({product.reviewCount || 48})
          </span>
        </div>

        <Link href={`/product/${product.slug}`} className={styles.nameLink}>
          <h3 className={styles.name}>{product.name}</h3>
        </Link>

        <p className={styles.material}>{product.fabric}</p>

        <div className={styles.priceRow}>
          <span className={styles.price}>₹{product.price.toLocaleString("en-IN")}</span>
          {product.originalPrice > product.price && (
            <span className={styles.mrp}>₹{product.originalPrice.toLocaleString("en-IN")}</span>
          )}
          {discountPct > 0 && <span className={styles.offText}>{discountPct}% off</span>}
        </div>

        {/* Interactive Color Swatches */}
        {product.colors?.length > 0 && (
          <div className={styles.swatchRow} aria-label="Available colours">
            {product.colors.slice(0, 5).map((c) => {
              const isColorActive = selectedColorSlug === c.slug;
              return (
                <button
                  key={c.slug}
                  type="button"
                  title={c.name}
                  aria-label={`Preview ${c.name}`}
                  aria-pressed={isColorActive}
                  onClick={() => setSelectedColorSlug(c.slug)}
                  className={`${styles.colorBtn} ${isColorActive ? styles.colorBtnActive : ""}`}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
          </div>
        )}

        {/* Quick-Tap Sizes (adds directly to cart just like Ecentric cards) */}
        {product.sizes?.length > 0 && (
          <div className={styles.quickSizeGroup} role="group" aria-label={`Quick add ${product.name} size`}>
            {product.sizes.slice(0, 5).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => handleTapSize(sz)}
                className={`${styles.sizeBtn} ${addedSize === sz ? styles.sizeBtnAdded : ""}`}
                title={`Add size ${sz} to cart`}
              >
                {addedSize === sz ? "✓" : sz}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export default function BestsellerSection() {
  const [activeTabId, setActiveTabId] = useState("bestsellers");

  const normalizedCatalog = useMemo(() => MOCK_PRODUCTS.map(normalizeProduct), []);

  const displayedProducts = useMemo(() => {
    if (activeTabId === "bestsellers") {
      return normalizedCatalog.filter((p) => p.isBestseller).slice(0, 4);
    }
    if (activeTabId === "new-launch") {
      return normalizedCatalog.filter((p) => p.isNew).slice(0, 4);
    }
    return normalizedCatalog.filter((p) => p.isCombo).slice(0, 4);
  }, [activeTabId, normalizedCatalog]);

  const currentTab = FAVORITE_TABS.find((t) => t.id === activeTabId) || FAVORITE_TABS[0];

  return (
    <section className={styles.section} aria-labelledby="favourites-heading">
      <div className={styles.container}>
        <div className={styles.header}>
          <div>
            <h2 id="favourites-heading" className={styles.heading}>
              Shop our favourites
            </h2>
            <p className={styles.description}>
              Switch between our top-rated bestsellers, newest organic launches, and multi-pack value combos.
            </p>
          </div>
          <Link href={currentTab.ctaHref} className={styles.viewAllLink}>
            View All {currentTab.label} &rarr;
          </Link>
        </div>

        {/* Interactive Collection Tabs: Bestsellers | New Launch | Combo Pack */}
        <div className={styles.tabsRow} role="tablist" aria-label="Featured collections">
          {FAVORITE_TABS.map((tab) => {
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

        {/* 4-Column Product Grid */}
        <div className={styles.grid} role="tabpanel" aria-label={currentTab.label}>
          {displayedProducts.map((item) => (
            <FavoriteProductCard key={item.id} product={item} />
          ))}
        </div>
      </div>
    </section>
  );
}
