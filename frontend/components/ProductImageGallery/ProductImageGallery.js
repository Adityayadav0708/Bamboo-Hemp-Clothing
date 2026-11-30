"use client";
import { useRef, useState } from "react";
import Image from "next/image";
import styles from "./ProductImageGallery.module.css";

const FALLBACK_IMAGE = "/images/products/heelium-men-tee-black.png";

export default function ProductImageGallery({ images = [], productName }) {
  const [active, setActive] = useState(0);
  const [failedUrls, setFailedUrls] = useState({});
  const touchStartX = useRef(null);

  if (!images.length) return null;

  const total = images.length;
  const safeActive = active < total ? active : 0;
  const currentSrc = images[safeActive] || FALLBACK_IMAGE;
  const hasError = Boolean(failedUrls[currentSrc]);

  const goPrev = () => {
    if (total <= 1) return;
    setActive((prev) => ((prev < total ? prev : 0) - 1 + total) % total);
  };

  const goNext = () => {
    if (total <= 1) return;
    setActive((prev) => ((prev < total ? prev : 0) + 1) % total);
  };

  const handleTouchStart = (e) => {
    if (total <= 1) return;
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (total <= 1 || touchStartX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX;
    if (typeof endX !== "number") return;
    const deltaX = endX - touchStartX.current;
    touchStartX.current = null;
    if (deltaX > 40) goPrev();
    else if (deltaX < -40) goNext();
  };

  const handleKeyDown = (e) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goNext();
    }
  };

  return (
    <div
      className={styles.gallery}
      tabIndex={total > 1 ? 0 : undefined}
      onKeyDown={total > 1 ? handleKeyDown : undefined}
      aria-roledescription={total > 1 ? "carousel" : undefined}
      aria-label={`${productName} photo gallery`}
    >
      {/* Main image */}
      <div className={styles.mainWrap}>
        <div
          className={styles.mainImg}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {!hasError ? (
            <Image
              src={currentSrc}
              alt={`${productName} — image ${safeActive + 1} of ${total}`}
              fill
              priority={safeActive === 0}
              className={styles.img}
              sizes="(max-width: 768px) 100vw, 50vw"
              onError={() =>
                setFailedUrls((prev) => (prev[currentSrc] ? prev : { ...prev, [currentSrc]: true }))
              }
            />
          ) : (
            <div className={styles.imgFallback} aria-hidden="true">
              🌿
            </div>
          )}

          {total > 1 && (
            <>
              <button
                type="button"
                className={`${styles.navBtn} ${styles.navPrev}`}
                onClick={goPrev}
                aria-label="Previous image"
              >
                ‹
              </button>
              <button
                type="button"
                className={`${styles.navBtn} ${styles.navNext}`}
                onClick={goNext}
                aria-label="Next image"
              >
                ›
              </button>
              <div className={styles.slideBadge} aria-live="polite">
                {safeActive + 1} / {total}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Thumbnails */}
      {total > 1 && (
        <div className={styles.thumbs} role="group" aria-label="Product images">
          {images.map((src, i) => (
            <button
              type="button"
              key={`${src}-${i}`}
              className={`${styles.thumb} ${safeActive === i ? styles.thumbActive : ""}`}
              onClick={() => setActive(i)}
              aria-label={`View image ${i + 1}`}
              aria-pressed={safeActive === i}
            >
              <Image
                src={src || FALLBACK_IMAGE}
                alt={`${productName} thumbnail ${i + 1}`}
                fill
                className={styles.thumbImg}
                sizes="80px"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
