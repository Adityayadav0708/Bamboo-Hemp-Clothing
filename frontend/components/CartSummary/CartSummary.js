"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import Button from "@/components/Button";
import { formatPrice } from "@/utils/formatters";
import { useCart } from "@/hooks/useCart";
import { validateCouponAPI, getPublicStoreSettings } from "@/services/api/orderService";
import styles from "./CartSummary.module.css";

const FALLBACK_COUPONS = {
  BAMBOO10: { discountPercent: 10, minSubtotal: 999 },
  WELCOME10: { discountPercent: 10, minSubtotal: 999 },
  HEMP20: { discountPercent: 20, minSubtotal: 1999 },
};

export default function CartSummary({ subtotal, itemCount }) {
  const { couponCode: savedCoupon, setCouponCode: setSavedCoupon } = useCart();
  const [couponInput, setCouponInput] = useState(savedCoupon || "");
  const [couponMsg, setCouponMsg] = useState(null);
  const [validating, setValidating] = useState(false);
  const [appliedCouponInfo, setAppliedCouponInfo] = useState(null);
  const [storeConfig, setStoreConfig] = useState({
    freeShippingThreshold: 999,
    standardShippingFee: 99,
  });

  useEffect(() => {
    let active = true;
    getPublicStoreSettings().then((cfg) => {
      if (active && cfg) {
        setStoreConfig({
          freeShippingThreshold: cfg.freeShippingThreshold ?? 999,
          standardShippingFee: cfg.standardShippingFee ?? 99,
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!savedCoupon || subtotal <= 0) return;
    let active = true;
    validateCouponAPI({ code: savedCoupon, cartTotal: subtotal })
      .then((res) => {
        if (active && res) {
          setAppliedCouponInfo(res);
        }
      })
      .catch(() => {
        // Offline / fallback handled below
      });
    return () => {
      active = false;
    };
  }, [savedCoupon, subtotal]);

  const fallbackMatch = savedCoupon ? FALLBACK_COUPONS[savedCoupon] : null;
  const fallbackDiscount =
    fallbackMatch && subtotal >= fallbackMatch.minSubtotal
      ? Math.round((subtotal * fallbackMatch.discountPercent) / 100)
      : 0;

  const discountAmount =
    savedCoupon && appliedCouponInfo?.code === savedCoupon
      ? Number(appliedCouponInfo.discountAmount || 0)
      : fallbackDiscount;

  const freeThreshold = storeConfig.freeShippingThreshold ?? 999;
  const standardFee = storeConfig.standardShippingFee ?? 99;
  const isFreeShipping = Math.max(0, subtotal - discountAmount) >= freeThreshold;
  const shippingFee = isFreeShipping || subtotal === 0 ? 0 : standardFee;
  const total = Math.max(0, subtotal - discountAmount + shippingFee);
  const amountToFreeShipping = Math.max(0, freeThreshold - subtotal);

  async function handleApplyCoupon(e) {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;

    setValidating(true);
    setCouponMsg(null);
    try {
      const validated = await validateCouponAPI({ code, cartTotal: subtotal });
      if (validated) {
        setAppliedCouponInfo(validated);
        setSavedCoupon(validated.code);
        setCouponMsg({
          type: "success",
          text: `Code ${validated.code} applied: ${formatPrice(validated.discountAmount)} off!`,
        });
        setValidating(false);
        return;
      }
    } catch (err) {
      // Only fall back to static if network/API is unconfigured; real API validation error shows to user
      if (err?.code || err?.status) {
        setValidating(false);
        setCouponMsg({ type: "error", text: err.message });
        return;
      }
    }

    const match = FALLBACK_COUPONS[code];
    setValidating(false);
    if (!match) {
      setCouponMsg({ type: "error", text: "Invalid coupon code. Try WELCOME10, BAMBOO10, or HEMP20." });
      return;
    }
    if (subtotal < match.minSubtotal) {
      setCouponMsg({
        type: "error",
        text: `Code ${code} requires a minimum order of ${formatPrice(match.minSubtotal)}.`,
      });
      return;
    }

    setSavedCoupon(code);
    setCouponMsg({ type: "success", text: `Code ${code} applied: ${match.discountPercent}% discount!` });
  }

  function handleRemoveCoupon() {
    setSavedCoupon("");
    setAppliedCouponInfo(null);
    setCouponInput("");
    setCouponMsg(null);
  }

  return (
    <div className={styles.summaryBox}>
      <h2 className={styles.heading}>Order Summary</h2>

      {subtotal > 0 && (
        <div className={styles.shippingNotice}>
          {isFreeShipping ? (
            <p className={styles.freeShipSuccess}>
              🎉 You unlocked <strong>Free Standard Delivery</strong>!
            </p>
          ) : (
            <p className={styles.freeShipEncourage}>
              Add <strong>{formatPrice(amountToFreeShipping)}</strong> more for <strong>Free Delivery</strong>
            </p>
          )}
          <div className={styles.progressBar}>
            <div
              className={styles.progressFill}
              style={{
                width: `${Math.min(100, Math.round((subtotal / Math.max(1, freeThreshold)) * 100))}%`,
              }}
            />
          </div>
        </div>
      )}

      <div className={styles.breakdown}>
        <div className={styles.row}>
          <span>Subtotal ({itemCount} {itemCount === 1 ? "item" : "items"})</span>
          <span>{formatPrice(subtotal)}</span>
        </div>

        {discountAmount > 0 && (
          <div className={`${styles.row} ${styles.discountRow}`}>
            <span>
              Discount ({savedCoupon}){" "}
              <button
                type="button"
                onClick={handleRemoveCoupon}
                style={{
                  background: "none",
                  border: "none",
                  color: "#B42318",
                  fontSize: "0.75rem",
                  cursor: "pointer",
                  textDecoration: "underline",
                  marginLeft: 4,
                }}
              >
                Remove
              </button>
            </span>
            <span>-{formatPrice(discountAmount)}</span>
          </div>
        )}

        <div className={styles.row}>
          <span>Estimated Shipping</span>
          <span>{isFreeShipping ? "FREE" : formatPrice(shippingFee)}</span>
        </div>

        <div className={styles.row}>
          <span>Estimated GST / Taxes</span>
          <span className={styles.taxNotice}>Included in price</span>
        </div>

        <hr className={styles.divider} />

        <div className={`${styles.row} ${styles.totalRow}`}>
          <strong>Total</strong>
          <strong className={styles.finalTotal}>{formatPrice(total)}</strong>
        </div>
      </div>

      <form onSubmit={handleApplyCoupon} className={styles.couponForm}>
        <div className={styles.couponInputWrap}>
          <input
            type="text"
            className={styles.couponInput}
            placeholder="Promo code (e.g. WELCOME10)"
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value)}
          />
          <button type="submit" className={styles.couponBtn} disabled={validating}>
            {validating ? "..." : "Apply"}
          </button>
        </div>
        {couponMsg && (
          <p className={couponMsg.type === "success" ? styles.msgSuccess : styles.msgError}>
            {couponMsg.text}
          </p>
        )}
      </form>

      <div className={styles.actions}>
        <Button href="/checkout" variant="primary" size="lg" fullWidth>
          Proceed to Checkout
        </Button>
        <Link href="/shop" className={styles.continueLink}>
          ← Continue Shopping
        </Link>
      </div>

      <div className={styles.trustFooter}>
        <span>🔒 Secure 256-bit SSL Checkout</span>
        <span>🌿 100% Biodegradable Packaging</span>
      </div>
    </div>
  );
}
