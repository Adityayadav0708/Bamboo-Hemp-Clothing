"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import styles from "./ProductImageGallery.module.css";

const FALLBACK_IMAGE = "/images/products/heelium-men-tee-black.png";

function getAngleLabel(index, total) {
  if (index === 0) return "Front / Main View";
  if (index === 1) return "Alternate / Back View";
  if (index === 2 && total > 3) return "Side / Angle View";
  if (index === total - 1) return "Fabric & Detail";
  return `View ${index + 1}`;
}

export default function ProductImageGallery({
  images = [],
  productName,
  activeIndex = 0,
  onSelectIndex,
}) {
  const [internalIndex, setInternalIndex] = useState(activeIndex);
  const [failedUrls, setFailedUrls] = useState({});
  const [inlineZoom, setInlineZoom] = useState(false);
  const [panOrigin, setPanOrigin] = useState({ x: 50, y: 50 });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoom, setLightboxZoom] = useState(1);
  const [lightboxPan, setLightboxPan] = useState({ x: 50, y: 50 });
  const touchStartX = useRef(null);

  const total = images.length;
  const rawIdx = typeof onSelectIndex === "function" ? activeIndex : internalIndex;
  const safeActive = total > 0 && rawIdx >= 0 && rawIdx < total ? rawIdx : 0;

  const setActive = (nextIdx) => {
    const wrapped = total > 0 ? ((nextIdx % total) + total) % total : 0;
    if (typeof onSelectIndex === "function") {
      onSelectIndex(wrapped);
    } else {
      setInternalIndex(wrapped);
    }
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
        setLightboxZoom(1);
      } else if (e.key === "ArrowLeft") {
        setActive(safeActive - 1);
      } else if (e.key === "ArrowRight") {
        setActive(safeActive + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  });

  if (!total) return null;

  const currentSrc = images[safeActive] || FALLBACK_IMAGE;
  const hasError = Boolean(failedUrls[currentSrc]);

  const goPrev = () => {
    if (total > 1) setActive(safeActive - 1);
  };

  const goNext = () => {
    if (total > 1) setActive(safeActive + 1);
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

  const handleMouseMoveMain = (e) => {
    if (!inlineZoom) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setPanOrigin({ x, y });
  };

  const handleMouseMoveLightbox = (e) => {
    if (lightboxZoom <= 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setLightboxPan({ x, y });
  };

  const openZoomModalAt = (idx) => {
    setActive(idx);
    setLightboxZoom(1);
    setLightboxPan({ x: 50, y: 50 });
    setLightboxOpen(true);
  };

  return (
    <div
      className={styles.gallery}
      tabIndex={total > 1 ? 0 : undefined}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          goPrev();
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          goNext();
        }
      }}
      aria-roledescription={total > 1 ? "carousel" : undefined}
      aria-label={`${productName} photo gallery`}
    >
      {/* ── Hero Main Stage with Interactive Pan Zoom & Modal Trigger ── */}
      <div className={styles.mainWrap}>
        <div
          className={`${styles.mainImg} ${inlineZoom ? styles.mainImgZoomed : ""}`}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onMouseMove={handleMouseMoveMain}
          onMouseLeave={() => setInlineZoom(false)}
          onClick={() => openZoomModalAt(safeActive)}
          role="button"
          tabIndex={0}
          aria-label={`Open zoom view for ${productName}`}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openZoomModalAt(safeActive);
            }
          }}
        >
          {!hasError ? (
            <Image
              src={currentSrc}
              alt={`${productName} — ${getAngleLabel(safeActive, total)}`}
              fill
              priority
              className={styles.img}
              style={
                inlineZoom
                  ? {
                      transform: "scale(2.1)",
                      transformOrigin: `${panOrigin.x}% ${panOrigin.y}%`,
                    }
                  : undefined
              }
              sizes="(max-width: 768px) 100vw, 55vw"
              onError={() =>
                setFailedUrls((prev) => (prev[currentSrc] ? prev : { ...prev, [currentSrc]: true }))
              }
            />
          ) : (
            <div className={styles.imgFallback} aria-hidden="true">
              🌿
            </div>
          )}

          {/* Angle Label + Interactive Zoom Controls */}
          <span className={styles.angleBadge}>
            {getAngleLabel(safeActive, total)}
          </span>

          <div
            className={styles.zoomToolbar}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={`${styles.zoomBtn} ${inlineZoom ? styles.zoomBtnActive : ""}`}
              onClick={() => setInlineZoom((v) => !v)}
              aria-pressed={inlineZoom}
              title={inlineZoom ? "Reset 2x zoom" : "Toggle 2x hover pan zoom"}
            >
              {inlineZoom ? "1× Reset" : "🔍 2× Zoom"}
            </button>
            <button
              type="button"
              className={styles.zoomBtn}
              onClick={() => openZoomModalAt(safeActive)}
              title="Open full-screen lightbox"
              aria-label="Open full-screen zoom view"
            >
              ⤢ Full View
            </button>
          </div>

          {total > 1 && (
            <>
              <button
                type="button"
                className={`${styles.navBtn} ${styles.navPrev}`}
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
                aria-label="Previous image"
              >
                ‹
              </button>
              <button
                type="button"
                className={`${styles.navBtn} ${styles.navNext}`}
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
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

      {/* ── Mobile Thumbnail Strip ── */}
      {total > 1 && (
        <div className={styles.mobileThumbs} role="group" aria-label="Product thumbnails">
          {images.map((src, i) => (
            <button
              type="button"
              key={`mob-${src}-${i}`}
              className={`${styles.thumb} ${i === safeActive ? styles.thumbActive : ""}`}
              onClick={() => setActive(i)}
              aria-label={`View ${getAngleLabel(i, total)}`}
              aria-pressed={i === safeActive}
            >
              {!failedUrls[src] ? (
                <Image
                  src={src}
                  alt={`${productName} ${getAngleLabel(i, total)}`}
                  fill
                  className={styles.thumbImg}
                  sizes="96px"
                  onError={() =>
                    setFailedUrls((prev) => (prev[src] ? prev : { ...prev, [src]: true }))
                  }
                />
              ) : (
                <span aria-hidden="true">🌿</span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* ── Desktop Ecentric-Style All-Angles 2-Column Showcase Grid ── */}
      {total > 1 && (
        <div className={styles.allViewsSection} aria-label="All product angles">
          <div className={styles.allViewsHeader}>
            <span>All Product Views ({total})</span>
            <span className={styles.allViewsTip}>Click any photo to zoom</span>
          </div>
          <div className={styles.desktopGrid}>
            {images.map((src, i) => {
              const isSelected = i === safeActive;
              return (
                <button
                  type="button"
                  key={`grid-${src}-${i}`}
                  className={`${styles.gridCard} ${isSelected ? styles.gridCardActive : ""}`}
                  onClick={() => openZoomModalAt(i)}
                  aria-label={`Inspect ${getAngleLabel(i, total)}`}
                >
                  <div className={styles.gridImgWrap}>
                    {!failedUrls[src] ? (
                      <Image
                        src={src}
                        alt={`${productName} — ${getAngleLabel(i, total)}`}
                        fill
                        className={styles.gridImg}
                        sizes="(max-width: 1024px) 50vw, 26vw"
                        onError={() =>
                          setFailedUrls((prev) => (prev[src] ? prev : { ...prev, [src]: true }))
                        }
                      />
                    ) : (
                      <div className={styles.imgFallback} aria-hidden="true">
                        🌿
                      </div>
                    )}
                    <span className={styles.gridLabel}>{getAngleLabel(i, total)}</span>
                    <span className={styles.gridZoomIcon} aria-hidden="true">🔍</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Full-Screen Lightbox Zoom Modal ── */}
      {lightboxOpen && (
        <div
          className={styles.lightboxBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label={`${productName} image zoom modal`}
          onClick={() => {
            setLightboxOpen(false);
            setLightboxZoom(1);
          }}
        >
          <div className={styles.lightboxFrame} onClick={(e) => e.stopPropagation()}>
            <div className={styles.lightboxTopBar}>
              <span className={styles.lightboxTitle}>
                {productName} · {getAngleLabel(safeActive, total)} ({safeActive + 1}/{total})
              </span>
              <div className={styles.lightboxControls}>
                {[1, 2, 2.75].map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={`${styles.lightboxZoomStep} ${lightboxZoom === level ? styles.lightboxZoomStepActive : ""}`}
                    onClick={() => {
                      setLightboxZoom(level);
                      setLightboxPan({ x: 50, y: 50 });
                    }}
                  >
                    {level}×
                  </button>
                ))}
                <button
                  type="button"
                  className={styles.lightboxClose}
                  onClick={() => {
                    setLightboxOpen(false);
                    setLightboxZoom(1);
                  }}
                  aria-label="Close zoom modal"
                >
                  ✕
                </button>
              </div>
            </div>

            <div
              className={`${styles.lightboxStage} ${lightboxZoom > 1 ? styles.lightboxStageZoomed : ""}`}
              onMouseMove={handleMouseMoveLightbox}
              onClick={() => setLightboxZoom((z) => (z === 1 ? 2 : 1))}
            >
              <Image
                src={currentSrc}
                alt={`${productName} high resolution zoom`}
                fill
                className={styles.lightboxImg}
                style={{
                  transform: `scale(${lightboxZoom})`,
                  transformOrigin: `${lightboxPan.x}% ${lightboxPan.y}%`,
                }}
                sizes="95vw"
              />

              {total > 1 && (
                <>
                  <button
                    type="button"
                    className={`${styles.lightboxNav} ${styles.lightboxPrev}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      goPrev();
                    }}
                    aria-label="Previous photo"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className={`${styles.lightboxNav} ${styles.lightboxNext}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      goNext();
                    }}
                    aria-label="Next photo"
                  >
                    ›
                  </button>
                </>
              )}
            </div>

            {total > 1 && (
              <div className={styles.lightboxThumbs}>
                {images.map((src, i) => (
                  <button
                    type="button"
                    key={`lb-${src}-${i}`}
                    onClick={() => setActive(i)}
                    className={`${styles.lightboxThumb} ${i === safeActive ? styles.lightboxThumbActive : ""}`}
                    aria-label={getAngleLabel(i, total)}
                  >
                    <Image src={src} alt={getAngleLabel(i, total)} fill className={styles.thumbImg} sizes="72px" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
