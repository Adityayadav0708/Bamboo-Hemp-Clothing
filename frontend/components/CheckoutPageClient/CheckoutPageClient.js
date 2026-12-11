"use client";
import { useState, useEffect } from "react";
import CheckoutForm from "@/components/CheckoutForm";
import CheckoutSummary from "@/components/CheckoutSummary";
import EmptyState from "@/components/EmptyState";
import ErrorMessage from "@/components/ErrorMessage";
import Breadcrumb from "@/components/Breadcrumb";
import Button from "@/components/Button";
import { useCart } from "@/hooks/useCart";
import { useAuth } from "@/hooks/useAuth";
import {
  getCheckoutQuote,
  placeOrder,
  getPublicStoreSettings,
  getPaymentGatewayConfig,
  createRazorpayOrder,
  verifyRazorpayPayment,
  reportRazorpayFailure,
} from "@/services/api/orderService";

function loadRazorpayScript() {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}
import { addAddress as addAddressAPI } from "@/services/api/addressService";
import {
  validateEmail,
  validatePhone,
  validateName,
  validateRequired,
  validatePincode,
} from "@/utils/validators";
import styles from "./CheckoutPageClient.module.css";

function addressToFormFields(addr, fallbackUser) {
  if (!addr) return {};
  return {
    name: addr.recipientName || fallbackUser?.fullName || fallbackUser?.name || "",
    phone: (addr.phone || fallbackUser?.phone || "").replace(/\D/g, "").slice(-10),
    addressLine1: addr.addressLine1 || "",
    addressLine2: addr.addressLine2 || "",
    city: addr.city || "",
    state: addr.state || "",
    pincode: addr.postalCode || "",
  };
}

export default function CheckoutPageClient() {
  const { items, subtotal, couponCode, clearCart } = useCart();
  const { user, isAuthenticated, syncAddresses } = useAuth();

  const savedAddresses = user?.addresses || [];
  const defaultAddr = savedAddresses.find((a) => a.isDefault) || savedAddresses[0] || null;

  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [formOverrides, setFormOverrides] = useState({});
  const [saveAddressToAccount, setSaveAddressToAccount] = useState(true);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState("standard");
  const [paymentMethod, setPaymentMethod] = useState("upi");
  const [quote, setQuote] = useState(null);
  const [storeConfig, setStoreConfig] = useState({
    freeShippingThreshold: 999,
    standardShippingFee: 99,
    expressShippingFee: 149,
    codFee: 49,
  });
  const [gatewayStatus, setGatewayStatus] = useState({
    provider: "razorpay",
    configured: false,
    isTestMode: false,
    keyId: "",
  });
  const [loading, setLoading] = useState(false);
  const [retryingPayment, setRetryingPayment] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);

  const activeAddressId =
    selectedAddressId ?? (defaultAddr ? defaultAddr._id || defaultAddr.id : "new");

  const activeSavedAddr =
    activeAddressId !== "new"
      ? savedAddresses.find((a) => (a._id || a.id) === activeAddressId) || defaultAddr
      : null;

  const baseDefaults = activeSavedAddr
    ? {
        email: user?.email || "",
        ...addressToFormFields(activeSavedAddr, user),
      }
    : {
        email: user?.email || "",
        name: user?.fullName || user?.name || "",
        phone: (user?.phone || "").replace(/\D/g, "").slice(-10),
        addressLine1: "",
        addressLine2: "",
        city: "",
        state: "",
        pincode: "",
      };

  const formData = {
    email: formOverrides.email ?? baseDefaults.email ?? "",
    phone: formOverrides.phone ?? baseDefaults.phone ?? "",
    name: formOverrides.name ?? baseDefaults.name ?? "",
    addressLine1: formOverrides.addressLine1 ?? baseDefaults.addressLine1 ?? "",
    addressLine2: formOverrides.addressLine2 ?? baseDefaults.addressLine2 ?? "",
    city: formOverrides.city ?? baseDefaults.city ?? "",
    state: formOverrides.state ?? baseDefaults.state ?? "",
    pincode: formOverrides.pincode ?? baseDefaults.pincode ?? "",
  };

  useEffect(() => {
    let active = true;
    Promise.all([getPublicStoreSettings(), getPaymentGatewayConfig()]).then(([cfg, gw]) => {
      if (!active) return;
      if (cfg) setStoreConfig(cfg);
      if (gw) setGatewayStatus(gw);
    });
    return () => {
      active = false;
    };
  }, []);

  // Fetch authoritative backend quote whenever cart items, coupon, delivery, or payment change
  useEffect(() => {
    if (!items.length) return;
    let cancelled = false;
    getCheckoutQuote({ items, couponCode, deliveryMethod, paymentMethod })
      .then((q) => {
        if (!cancelled && q) setQuote(q);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [items, couponCode, deliveryMethod, paymentMethod]);

  const activeQuote = items.length ? quote : null;

  const localDiscount = (() => {
    const code = (couponCode || "").toUpperCase();
    if ((code === "WELCOME10" || code === "BAMBOO10") && subtotal >= 999) {
      return Math.round(subtotal * 0.1);
    }
    if (code === "HEMP20" && subtotal >= 1999) {
      return Math.round(subtotal * 0.2);
    }
    return 0;
  })();

  const discount = activeQuote?.discountRupees ?? localDiscount;
  const freeThreshold = storeConfig.freeShippingThreshold ?? 999;
  const isFreeStandard = Math.max(0, subtotal - discount) >= freeThreshold;
  const deliveryFee =
    activeQuote?.shippingFeeRupees ??
    (deliveryMethod === "express"
      ? storeConfig.expressShippingFee ?? 149
      : isFreeStandard
      ? 0
      : storeConfig.standardShippingFee ?? 99);
  const codFee = activeQuote?.codFeeRupees ?? (paymentMethod === "cod" ? storeConfig.codFee ?? 49 : 0);
  const finalTotal = Math.max(0, subtotal - discount + deliveryFee + codFee);

  function handleSelectSavedAddress(addr) {
    const id = addr._id || addr.id;
    setSelectedAddressId(id);
    setErrors({});
    setFormOverrides({});
  }

  function handleUseNewAddress() {
    setSelectedAddressId("new");
    setFormOverrides({
      addressLine1: "",
      addressLine2: "",
      city: "",
      state: "",
      pincode: "",
    });
  }

  function handleChange(field, value) {
    setFormOverrides((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
    if (submitError) setSubmitError("");
  }

  function validateCheckout() {
    const errs = {};
    const e = validateEmail(formData.email);
    const p = validatePhone(formData.phone);
    const n = validateName(formData.name);
    const a1 = validateRequired(formData.addressLine1, "Street address");
    const c = validateRequired(formData.city, "City");
    const s = validateRequired(formData.state, "State");
    const pin = validatePincode(formData.pincode);

    if (e) errs.email = e;
    if (p) errs.phone = p;
    if (n) errs.name = n;
    if (a1) errs.addressLine1 = a1;
    if (c) errs.city = c;
    if (s) errs.state = s;
    if (pin) errs.pincode = pin;

    return errs;
  }

  async function launchRazorpayModal(orderRecord) {
    const targetOrderId = orderRecord.orderDbId || orderRecord.orderId;
    const rzpOrder = await createRazorpayOrder(targetOrderId);
    const loaded = await loadRazorpayScript();
    if (!loaded || typeof window === "undefined" || !window.Razorpay) {
      setPlacedOrder((prev) => ({
        ...(prev || orderRecord),
        paymentStatus: "Pending",
        paymentError: "Unable to load Razorpay Checkout SDK. Please verify your internet connection and retry.",
      }));
      return;
    }

    return new Promise((resolve) => {
      let settled = false;
      const options = {
        key: rzpOrder.keyId,
        amount: rzpOrder.amountPaise,
        currency: rzpOrder.currency || "INR",
        name: "Bamboo & Hemp",
        description: `Order #${rzpOrder.orderNumber}`,
        order_id: rzpOrder.razorpayOrderId,
        prefill: {
          name: orderRecord.shippingAddress?.name || "",
          email: orderRecord.shippingAddress?.email || "",
          contact: orderRecord.shippingAddress?.phone || "",
        },
        notes: {
          orderNumber: rzpOrder.orderNumber,
          preferredMethod: orderRecord.paymentMethod,
        },
        theme: {
          color: "#234232",
        },
        handler: async (response) => {
          settled = true;
          try {
            await verifyRazorpayPayment({
              orderId: rzpOrder.orderId,
              gatewayOrderId: response.razorpay_order_id,
              gatewayPaymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });
            setPlacedOrder((prev) => ({
              ...(prev || orderRecord),
              paymentStatus: "Paid",
              gatewayPaymentId: response.razorpay_payment_id,
              paymentError: "",
            }));
          } catch (verifyErr) {
            setPlacedOrder((prev) => ({
              ...(prev || orderRecord),
              paymentStatus: "Failed",
              paymentError: verifyErr?.message || "Signature verification failed.",
            }));
          }
          resolve();
        },
        modal: {
          ondismiss: () => {
            if (!settled) {
              setPlacedOrder((prev) => ({
                ...(prev || orderRecord),
                paymentStatus: "Pending",
                paymentError: "Payment checkout window was closed before completing payment.",
              }));
              resolve();
            }
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", async (resp) => {
        settled = true;
        const reason = resp?.error?.description || resp?.error?.reason || "Payment was declined by the gateway.";
        const code = resp?.error?.code || "";
        await reportRazorpayFailure({
          orderId: rzpOrder.orderId,
          gatewayOrderId: rzpOrder.razorpayOrderId,
          reason,
          code,
        });
        setPlacedOrder((prev) => ({
          ...(prev || orderRecord),
          paymentStatus: "Failed",
          paymentError: reason,
        }));
        resolve();
      });
      rzp.open();
    });
  }

  async function handleRetryRazorpay() {
    if (!placedOrder || retryingPayment) return;
    setRetryingPayment(true);
    try {
      await launchRazorpayModal(placedOrder);
    } catch (err) {
      setPlacedOrder((prev) =>
        prev ? { ...prev, paymentError: err?.message || "Could not launch Razorpay checkout." } : prev
      );
    } finally {
      setRetryingPayment(false);
    }
  }

  async function handlePlaceOrder(e) {
    e.preventDefault();
    setSubmitError("");
    const validationErrors = validateCheckout();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      window.scrollTo({ top: 120, behavior: "smooth" });
      return;
    }

    setLoading(true);

    try {
      const orderPayload = {
        items,
        guestEmail: formData.email.trim(),
        address: {
          recipientName: formData.name.trim(),
          addressLine1: formData.addressLine1.trim(),
          addressLine2: formData.addressLine2.trim(),
          city: formData.city.trim(),
          state: formData.state.trim(),
          postalCode: formData.pincode.trim(),
          country: "India",
          phone: formData.phone.trim(),
        },
        deliveryMethod,
        paymentMethod,
        couponCode,
        total: finalTotal,
      };

      const res = await placeOrder(orderPayload);

      if (isAuthenticated && activeAddressId === "new" && saveAddressToAccount) {
        try {
          const savedResult = await addAddressAPI(orderPayload.address);
          if (savedResult?.addresses) {
            syncAddresses(savedResult.addresses);
          }
        } catch {
          // Non-blocking
        }
      }

      const orderSummary = {
        orderId: res.orderId,
        orderDbId: res.orderDbId || null,
        isLiveOrder: res.isLiveOrder,
        items: [...items],
        total: res.order?.total ?? finalTotal,
        paymentMethod,
        paymentStatus: "Pending",
        gatewayPaymentId: "",
        paymentError: "",
        shippingAddress: {
          ...formData,
        },
      };

      setPlacedOrder(orderSummary);
      clearCart();

      if (paymentMethod !== "cod" && gatewayStatus?.configured && res.isLiveOrder) {
        try {
          await launchRazorpayModal(orderSummary);
        } catch (gwErr) {
          setPlacedOrder((prev) =>
            prev
              ? {
                  ...prev,
                  paymentError: gwErr?.message || "Could not initialize Razorpay checkout.",
                }
              : prev
          );
        }
      }
    } catch (err) {
      setSubmitError(err.message || "Something went wrong while placing your order.");
      window.scrollTo({ top: 100, behavior: "smooth" });
    } finally {
      setLoading(false);
    }
  }

  if (items.length === 0 && !placedOrder) {
    return (
      <div className={styles.emptyPage}>
        <div className={styles.container}>
          <Breadcrumb items={[{ label: "Checkout" }]} />
          <EmptyState
            icon="🛍️"
            title="Your Cart is Empty"
            message="Add some bamboo or hemp clothing to your bag before checking out."
            ctaLabel="Go to Shop"
            ctaHref="/shop"
          />
        </div>
      </div>
    );
  }

  if (placedOrder) {
    const isPaid = placedOrder.paymentStatus === "Paid";
    const isFailed = placedOrder.paymentStatus === "Failed";
    const isOnlinePending = placedOrder.paymentMethod !== "cod" && !isPaid;

    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className={styles.successCard}>
            <div
              className={`${styles.successBadge} ${
                isFailed ? styles.badgeFailed : isOnlinePending ? styles.badgePending : ""
              }`}
            >
              {isPaid
                ? "✓ Payment Verified & Order Confirmed"
                : isFailed
                ? "! Order Created — Payment Failed"
                : placedOrder.paymentMethod === "cod"
                ? "✓ Order Placed (Cash on Delivery)"
                : "Order Created — Payment Pending"}
            </div>
            <h1 className={styles.successTitle}>
              {isPaid
                ? "Thank You for Your Order!"
                : isOnlinePending
                ? "Complete Your Payment"
                : "Thank You for Your Order!"}
            </h1>
            <p className={styles.orderId}>
              Order Number: <strong>#{placedOrder.orderId}</strong> · Total:{" "}
              <strong>₹{Number(placedOrder.total || 0).toLocaleString("en-IN")}</strong>
            </p>
            <p className={styles.successText}>
              Confirmation details are recorded under <strong>{placedOrder.shippingAddress.email}</strong>.
            </p>

            {isPaid && placedOrder.gatewayPaymentId && (
              <div className={styles.paidNotice}>
                Razorpay Transaction ID: <strong>{placedOrder.gatewayPaymentId}</strong>
              </div>
            )}

            {isOnlinePending && (
              <div className={isFailed ? styles.errorNotice : styles.mockNotice}>
                {placedOrder.paymentError ? (
                  <>
                    <strong>Payment Status:</strong> {placedOrder.paymentError}
                  </>
                ) : !gatewayStatus?.configured ? (
                  <>
                    <strong>Payment Gateway Pending Keys:</strong> Your order is saved as <em>Pending</em>. Configure{" "}
                    <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> in <code>backend/.env</code> to enable live online payment capture.
                  </>
                ) : (
                  <>
                    <strong>Awaiting Razorpay Payment:</strong> Click below to open Razorpay Checkout and pay for Order #{placedOrder.orderId}.
                  </>
                )}

                {gatewayStatus?.configured && placedOrder.isLiveOrder && (
                  <div style={{ marginTop: "0.75rem" }}>
                    <Button
                      variant="primary"
                      size="md"
                      onClick={handleRetryRazorpay}
                      loading={retryingPayment}
                      disabled={retryingPayment}
                    >
                      {isFailed ? "Retry Razorpay Payment" : "Pay Now with Razorpay"}
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className={styles.orderSummaryBox}>
              <h3>Shipping to:</h3>
              <p>
                <strong>{placedOrder.shippingAddress.name}</strong><br />
                {placedOrder.shippingAddress.addressLine1}
                {placedOrder.shippingAddress.addressLine2 ? `, ${placedOrder.shippingAddress.addressLine2}` : ""}<br />
                {placedOrder.shippingAddress.city}, {placedOrder.shippingAddress.state} - {placedOrder.shippingAddress.pincode}<br />
                Phone: {placedOrder.shippingAddress.phone}
              </p>
            </div>

            <div className={styles.successActions}>
              <Button href="/account/orders" variant="primary" size="lg">
                View in Order History
              </Button>
              <Button href="/shop" variant="outline" size="lg">
                Continue Shopping
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <Breadcrumb items={[{ label: "Cart", href: "/cart" }, { label: "Checkout" }]} />

        <h1 className={styles.heading}>Checkout</h1>

        {submitError && (
          <div style={{ marginBottom: "1.5rem" }}>
            <ErrorMessage message={submitError} onRetry={() => setSubmitError("")} />
          </div>
        )}

        <div className={styles.grid}>
          <div className={styles.formCol}>
            {isAuthenticated && savedAddresses.length > 0 && (
              <div className={styles.savedAddressBar}>
                <div className={styles.savedAddressHead}>
                  <strong>Saved Shipping Addresses</strong>
                  <button
                    type="button"
                    className={styles.newAddrBtn}
                    onClick={handleUseNewAddress}
                  >
                    + Use a different address
                  </button>
                </div>
                <div className={styles.savedAddressList}>
                  {savedAddresses.map((addr) => {
                    const addrId = addr._id || addr.id;
                    const isSelected = activeAddressId === addrId;
                    return (
                      <button
                        key={addrId}
                        type="button"
                        onClick={() => handleSelectSavedAddress(addr)}
                        className={`${styles.savedAddressCard} ${isSelected ? styles.savedAddressActive : ""}`}
                      >
                        <div className={styles.savedAddrTop}>
                          <strong>{addr.recipientName}</strong>
                          {addr.isDefault && <span className={styles.defaultTag}>Default</span>}
                        </div>
                        <span>
                          {addr.addressLine1}, {addr.city} - {addr.postalCode}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {isAuthenticated && activeAddressId === "new" && (
              <label className={styles.saveAddressCheck}>
                <input
                  type="checkbox"
                  checked={saveAddressToAccount}
                  onChange={(e) => setSaveAddressToAccount(e.target.checked)}
                />
                <span>Save this shipping address to my account</span>
              </label>
            )}

            <CheckoutForm
              formData={formData}
              errors={errors}
              onChange={handleChange}
              deliveryMethod={deliveryMethod}
              onDeliveryMethodChange={setDeliveryMethod}
              paymentMethod={paymentMethod}
              onPaymentMethodChange={setPaymentMethod}
              gatewayStatus={gatewayStatus}
              finalTotal={finalTotal}
              onSubmit={handlePlaceOrder}
              loading={loading}
            />
          </div>

          <aside className={styles.summaryCol} aria-label="Order summary">
            <CheckoutSummary
              items={items}
              subtotal={subtotal}
              deliveryFee={deliveryFee}
              codFee={codFee}
              discount={discount}
              couponCode={couponCode}
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
