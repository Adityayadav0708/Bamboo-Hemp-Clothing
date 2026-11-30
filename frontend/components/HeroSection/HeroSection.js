"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { getPublicStoreContent } from "@/services/api/orderService";
import styles from "./HeroSection.module.css";

const DEFAULT_HERO = {
  heroEyebrow: "Conscious Essentials",
  heroHeading: "Wear That\nCares",
  heroDescription:
    "Discover everyday essentials crafted from organic bamboo and heritage hemp — breathable, anti-odor, and built for the Indian climate.",
  heroImage: "/images/home/hero_couple.jpg",
  heroPrimaryCtaLabel: "Shop T-Shirts",
  heroPrimaryCtaHref: "/category/bamboo-tshirts",
  heroSecondaryCtaLabel: "Shop Innerwear",
  heroSecondaryCtaHref: "/category/mens-innerwear",
};

export default function HeroSection() {
  const [cms, setCms] = useState(DEFAULT_HERO);

  useEffect(() => {
    let active = true;
    getPublicStoreContent().then((data) => {
      if (active && data) {
        setCms((prev) => ({
          heroEyebrow: data.heroEyebrow || prev.heroEyebrow,
          heroHeading: data.heroHeading || prev.heroHeading,
          heroDescription: data.heroDescription || prev.heroDescription,
          heroImage: data.heroImage || prev.heroImage,
          heroPrimaryCtaLabel: data.heroPrimaryCtaLabel || prev.heroPrimaryCtaLabel,
          heroPrimaryCtaHref: data.heroPrimaryCtaHref || prev.heroPrimaryCtaHref,
          heroSecondaryCtaLabel: data.heroSecondaryCtaLabel || prev.heroSecondaryCtaLabel,
          heroSecondaryCtaHref: data.heroSecondaryCtaHref || prev.heroSecondaryCtaHref,
        }));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const headingLines = String(cms.heroHeading || "Wear That\nCares").split(/\r?\n/);

  return (
    <section className={styles.hero} aria-labelledby="hero-heading">
      {/* Full-bleed background image on desktop; stacked top visual on mobile */}
      <div className={styles.mediaWrap}>
        <Image
          src={cms.heroImage}
          alt="Couple smiling in breathable cream and sage green bamboo and hemp everyday T-shirts"
          fill
          priority
          unoptimized
          sizes="100vw"
          className={styles.img}
        />
        <div className={styles.scrim} aria-hidden="true" />
      </div>

      {/* Editorial Copy & CTAs */}
      <div className={styles.container}>
        <div className={styles.content}>
          <span className={styles.eyebrow}>{cms.heroEyebrow}</span>
          <h1 id="hero-heading" className={styles.heading}>
            {headingLines.map((line, i) => (
              <span key={i}>
                {line}
                {i < headingLines.length - 1 && <br />}
              </span>
            ))}
          </h1>
          <p className={styles.description}>{cms.heroDescription}</p>
          <div className={styles.ctaGroup}>
            <Link href={cms.heroPrimaryCtaHref} className={styles.primaryBtn}>
              {cms.heroPrimaryCtaLabel}
            </Link>
            <Link href={cms.heroSecondaryCtaHref} className={styles.secondaryBtn}>
              {cms.heroSecondaryCtaLabel}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
