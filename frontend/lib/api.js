// Bamboo & Hemp E-Commerce API Client & Storefront/Admin Service
// Aligned with PRD & ERD v2.0 (Paise integer currency, 9 Mongoose ERD models)

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1";

export function formatRupees(paise) {
  if (typeof paise !== "number") return "₹0.00";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);
}

// Initial seed store mirroring backend storeService.js
const INITIAL_ADMIN_DATA = {
  kpi: {
    grossSalesPaise: 419720,
    totalOrders: 3,
    pendingFulfillmentCount: 2,
    lowStockCount: 3,
  },
  products: [
    {
      id: "prod-1",
      name: "Bamboo Round Neck T-shirt for Men",
      slug: "bamboo-round-neck-tshirt-men",
      category: "bamboo-tshirts",
      fabricType: "bamboo",
      fabricComposition: [{ material: "Bamboo Viscose", percentage: 67 }, { material: "Organic Cotton", percentage: 28 }, { material: "Spandex", percentage: 5 }],
      pricePaise: 99000,
      compareAtPricePaise: 199900,
      status: "active",
      image: "/images/products/heelium-men-tee-black.png",
      variantsCount: 5,
      totalStock: 120,
    },
    {
      id: "prod-2",
      name: "Bamboo Polo T-shirt for Men",
      slug: "bamboo-polo-tshirt-men",
      category: "bamboo-tshirts",
      fabricType: "bamboo",
      fabricComposition: [{ material: "Bamboo Viscose", percentage: 70 }, { material: "Cotton", percentage: 25 }, { material: "Elastane", percentage: 5 }],
      pricePaise: 149900,
      compareAtPricePaise: 249900,
      status: "active",
      image: "/images/products/heelium-men-polo-black.png",
      variantsCount: 4,
      totalStock: 64,
    },
    {
      id: "prod-3",
      name: "Heritage Himalayan Hemp Boxy Tee",
      slug: "heritage-hemp-boxy-tee",
      category: "hemp-tshirts",
      fabricType: "hemp",
      fabricComposition: [{ material: "Himalayan Hemp", percentage: 55 }, { material: "Organic Cotton", percentage: 45 }],
      pricePaise: 149900,
      compareAtPricePaise: 229900,
      status: "active",
      image: "/images/home/bestseller_2.png",
      variantsCount: 4,
      totalStock: 42,
    },
    {
      id: "prod-4",
      name: "Bamboo Underwear Trunk for Men (Pack of 3)",
      slug: "bamboo-underwear-trunk-men-pack3",
      category: "mens-innerwear",
      fabricType: "bamboo",
      fabricComposition: [{ material: "Bamboo Viscose", percentage: 95 }, { material: "Elastane", percentage: 5 }],
      pricePaise: 129900,
      compareAtPricePaise: 219900,
      status: "active",
      image: "/images/products/heelium-men-trunk-pack3.jpg",
      variantsCount: 5,
      totalStock: 85,
    },
    {
      id: "prod-5",
      name: "Bamboo Underwear Trunk for Men (Single)",
      slug: "bamboo-underwear-trunk-men-pack1",
      category: "mens-innerwear",
      fabricType: "bamboo",
      fabricComposition: [{ material: "Bamboo Viscose", percentage: 95 }, { material: "Elastane", percentage: 5 }],
      pricePaise: 49900,
      compareAtPricePaise: 79900,
      status: "active",
      image: "/images/products/heelium-men-trunk-black.jpg",
      variantsCount: 5,
      totalStock: 40,
    },
    {
      id: "prod-6",
      name: "Bamboo Bikini Underwear for Women (Pack of 2)",
      slug: "bamboo-bikini-underwear-women-pack2",
      category: "womens-innerwear",
      fabricType: "bamboo",
      fabricComposition: [{ material: "Bamboo Viscose", percentage: 95 }, { material: "Elastane", percentage: 5 }],
      pricePaise: 79900,
      compareAtPricePaise: 139900,
      status: "active",
      image: "/images/products/heelium-women-bikini-pack2.webp",
      variantsCount: 4,
      totalStock: 52,
    },
    {
      id: "prod-7",
      name: "Bamboo Underwear Brief for Women (Pack of 3)",
      slug: "bamboo-brief-women-pack3",
      category: "womens-innerwear",
      fabricType: "bamboo",
      fabricComposition: [{ material: "Bamboo Viscose", percentage: 95 }, { material: "Elastane", percentage: 5 }],
      pricePaise: 109900,
      compareAtPricePaise: 189900,
      status: "active",
      image: "/images/products/heelium-women-brief-pack3.webp",
      variantsCount: 4,
      totalStock: 38,
    },
  ],
  inventory: [
    {
      id: "var-1",
      sku: "HL-TEE-BLK-S",
      productName: "Bamboo Round Neck T-shirt for Men",
      size: "S",
      colour: "Pitch Black",
      stockQuantity: 4,
      reservedQuantity: 0,
      threshold: 5,
      pricePaise: 99000,
    },
    {
      id: "var-2",
      sku: "HL-TEE-BLK-M",
      productName: "Bamboo Round Neck T-shirt for Men",
      size: "M",
      colour: "Pitch Black",
      stockQuantity: 42,
      reservedQuantity: 3,
      threshold: 5,
      pricePaise: 99000,
    },
    {
      id: "var-3",
      sku: "HMP-TEE-SND-L",
      productName: "Heritage Himalayan Hemp Boxy Tee",
      size: "L",
      colour: "Natural Sand",
      stockQuantity: 3,
      reservedQuantity: 1,
      threshold: 5,
      pricePaise: 149900,
    },
    {
      id: "var-4",
      sku: "HL-TRK-3PK-M",
      productName: "Bamboo Underwear Trunk (Pack of 3)",
      size: "M",
      colour: "Trio Combo",
      stockQuantity: 24,
      reservedQuantity: 0,
      threshold: 5,
      pricePaise: 129900,
    },
    {
      id: "var-5",
      sku: "HL-WBK-2PK-S",
      productName: "Bamboo Bikini Underwear (Pack of 2)",
      size: "S",
      colour: "Blush & Black",
      stockQuantity: 2,
      reservedQuantity: 0,
      threshold: 5,
      pricePaise: 79900,
    },
  ],
  orders: [
    {
      id: "ord-1001",
      orderNumber: "ORD-2026-1001",
      customerName: "Aarav Sharma",
      customerEmail: "aarav.sharma@example.com",
      phone: "+91 98765 43210",
      totalPaise: 259800,
      paymentStatus: "paid",
      orderStatus: "confirmed",
      shippingCity: "Bengaluru, Karnataka",
      itemSummary: "The Essential Bamboo Crew (M) x 2",
      createdAt: "2026-11-22T14:30:00Z",
    },
    {
      id: "ord-1002",
      orderNumber: "ORD-2026-1002",
      customerName: "Meera Nair",
      customerEmail: "meera.nair@example.com",
      phone: "+91 98111 22334",
      totalPaise: 179900,
      paymentStatus: "paid",
      orderStatus: "processing",
      shippingCity: "Mumbai, Maharashtra",
      itemSummary: "Everyday Bamboo Trunk 3-Pack (M) x 1",
      createdAt: "2026-11-22T16:15:00Z",
    },
    {
      id: "ord-1003",
      orderNumber: "ORD-2026-1003",
      customerName: "Vikram Sen",
      customerEmail: "vikram.sen@example.com",
      phone: "+91 99200 88776",
      totalPaise: 149900,
      paymentStatus: "paid",
      orderStatus: "shipped",
      shippingCity: "New Delhi, Delhi",
      itemSummary: "Heritage Hemp Boxy Tee (L) x 1",
      createdAt: "2026-11-21T10:00:00Z",
    },
  ],
  auditLogs: [
    {
      id: "log-1",
      timestamp: "2026-11-22T17:00:00Z",
      actorRole: "super_admin",
      actorEmail: "admin@bamboohemp.in",
      action: "order.status_transition",
      resourceType: "Order",
      resourceId: "ord-1003",
      summary: "Updated order ORD-2026-1003 status from 'processing' to 'shipped'",
    },
    {
      id: "log-2",
      timestamp: "2026-11-22T15:20:00Z",
      actorRole: "catalogue_manager",
      actorEmail: "ops@bamboohemp.in",
      action: "inventory.stock_adjustment",
      resourceType: "Variant",
      resourceId: "var-2",
      summary: "Restocked BAM-TEE-GRN-M by +20 units (reason: purchase_receipt)",
    },
    {
      id: "log-3",
      timestamp: "2026-11-22T12:00:00Z",
      actorRole: "super_admin",
      actorEmail: "admin@bamboohemp.in",
      action: "product.price_update",
      resourceType: "Product",
      resourceId: "prod-3",
      summary: "Updated compareAtPricePaise for Everyday Bamboo Trunk (3-Pack)",
    },
  ],
};

// Local storage persistent helper for browser demo
function getStorage(key, defaultVal) {
  if (typeof window === "undefined") return defaultVal;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : defaultVal;
  } catch (e) {
    return defaultVal;
  }
}

function setStorage(key, val) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {}
}

export function sortAdminImages(images) {
  if (!Array.isArray(images)) return [];
  return images
    .map((img, idx) =>
      typeof img === "string"
        ? { url: img, publicId: "", altText: "", isPrimary: idx === 0, sortOrder: idx }
        : {
            url: img?.url || "",
            publicId: img?.publicId || "",
            altText: img?.altText || "",
            isPrimary: Boolean(img?.isPrimary),
            sortOrder: Number.isFinite(Number(img?.sortOrder)) ? Number(img.sortOrder) : idx,
          }
    )
    .filter((img) => Boolean(img.url))
    .sort((a, b) => {
      const pDiff = (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0);
      if (pDiff !== 0) return pDiff;
      return a.sortOrder - b.sortOrder;
    })
    .map((img, idx) => ({ ...img, sortOrder: idx, isPrimary: idx === 0 }));
}

async function fetchAdminJson(path, options = {}) {
  if (!API_BASE || typeof window === "undefined") return null;
  const token = localStorage.getItem("bh_auth_token");
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 401 || res.status === 403) {
    window.dispatchEvent(new Event("bh:unauthorized"));
    return res.json().catch(() => ({
      success: false,
      error: {
        code: res.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
        message: "Admin session expired or unauthorized. Please log in again.",
      },
    }));
  }
  return res.json().catch(() => null);
}

export const api = {
  getAdminData: () => {
    return getStorage("bh_admin_data", INITIAL_ADMIN_DATA);
  },

  syncWithBackend: async () => {
    if (!API_BASE || typeof window === "undefined") return null;
    try {
      const [resMetrics, resProds, resInv, resOrders, resLogs] = await Promise.allSettled([
        fetchAdminJson("/admin/metrics"),
        fetchAdminJson("/admin/products"),
        fetchAdminJson("/admin/inventory"),
        fetchAdminJson("/admin/orders"),
        fetchAdminJson("/admin/audit-logs")
      ]);

      const anySuccess = [resMetrics, resProds, resInv, resOrders, resLogs].some(
        r => r.status === "fulfilled" && r.value?.success
      );
      if (!anySuccess) return null;

      const data = getStorage("bh_admin_data", INITIAL_ADMIN_DATA);

      if (resMetrics.status === "fulfilled" && resMetrics.value?.success && resMetrics.value.data) {
        data.kpi = {
          grossSalesPaise: resMetrics.value.data.grossSalesPaise || data.kpi.grossSalesPaise,
          totalOrders: resMetrics.value.data.totalOrders !== undefined ? resMetrics.value.data.totalOrders : data.kpi.totalOrders,
          pendingFulfillmentCount: resMetrics.value.data.pendingFulfillmentCount !== undefined ? resMetrics.value.data.pendingFulfillmentCount : data.kpi.pendingFulfillmentCount,
          lowStockCount: resMetrics.value.data.lowStockCount !== undefined ? resMetrics.value.data.lowStockCount : data.kpi.lowStockCount,
        };
      }

      if (resProds.status === "fulfilled" && resProds.value?.success && Array.isArray(resProds.value.data) && resProds.value.data.length > 0) {
        data.products = resProds.value.data.map(p => {
          const orderedImages = sortAdminImages(p.images);
          const firstCat = Array.isArray(p.categoryIds) ? p.categoryIds[0] : null;
          const categoryLabel =
            typeof firstCat === "string"
              ? firstCat
              : firstCat?.slug || firstCat?.name || p.category || "bamboo-tshirts";
          const categoryName =
            typeof firstCat === "object" && firstCat?.name ? firstCat.name : categoryLabel;
          const variantsList = Array.isArray(p.variants) ? p.variants : [];
          const firstVar = variantsList[0];
          const pricePaise =
            firstVar?.pricePaise ??
            (typeof firstVar?.price === "number" ? Math.round(firstVar.price * 100) : 99000);
          const compareAtPricePaise =
            firstVar?.compareAtPricePaise ??
            (typeof firstVar?.mrp === "number" ? Math.round(firstVar.mrp * 100) : 169900);

          return {
            id: p._id || p.id,
            _id: p._id || p.id,
            name: p.name,
            slug: p.slug,
            shortDescription: p.shortDescription || "",
            description: p.description || "",
            materialDetails: p.materialDetails || "",
            careInstructions: Array.isArray(p.careInstructions) ? p.careInstructions : [],
            badge: p.badge || "",
            categoryIds: Array.isArray(p.categoryIds)
              ? p.categoryIds.map((c) => (typeof c === "object" ? c.slug || c._id : c)).filter(Boolean)
              : [categoryLabel],
            category: categoryLabel,
            categoryName,
            fabricType: p.fabricType || "bamboo",
            fabricComposition: Array.isArray(p.fabricComposition)
              ? p.fabricComposition.map((f) => ({
                  fibre: f.fibre || f.material || "Bamboo Viscose",
                  material: f.material || f.fibre || "Bamboo Viscose",
                  percentage: f.percentage || 0,
                }))
              : [{ fibre: "Bamboo Viscose", material: "Bamboo Viscose", percentage: 95 }, { fibre: "Elastane", material: "Elastane", percentage: 5 }],
            pricePaise,
            compareAtPricePaise,
            status: p.status || "active",
            createdAt: p.createdAt || new Date().toISOString(),
            images: orderedImages.length > 0
              ? orderedImages
              : [{ url: p.image || "/images/products/heelium-men-tee-black.png", publicId: "", altText: p.name || "", isPrimary: true, sortOrder: 0 }],
            image: orderedImages[0]?.url || p.image || "/images/products/heelium-men-tee-black.png",
            variants: variantsList.map((v) => ({
              _id: v._id || v.id,
              sku: v.sku || "",
              size: v.size || "M",
              color: {
                name: v.color?.name || v.colour?.name || (typeof v.colour === "string" ? v.colour : "Natural"),
                hex: v.color?.hex || v.colour?.hex || "#244B3C",
              },
              price: v.price ?? (v.pricePaise ? v.pricePaise / 100 : Math.round(pricePaise / 100)),
              mrp: v.mrp ?? (v.compareAtPricePaise ? v.compareAtPricePaise / 100 : Math.round(compareAtPricePaise / 100)),
              inventoryCount: v.inventoryCount ?? v.stockQuantity ?? 0,
              isActive: v.isActive !== false,
            })),
            variantsCount: variantsList.length || 1,
            totalStock: variantsList.reduce(
              (acc, v) => acc + (v.stockQuantity ?? v.inventoryCount ?? 0),
              0
            ),
          };
        });
      }

      if (resInv.status === "fulfilled" && resInv.value?.success && Array.isArray(resInv.value.data) && resInv.value.data.length > 0) {
        const threshold = resInv.value.lowStockThreshold ?? 5;
        data.inventory = resInv.value.data.map(v => ({
          id: v.variantId || v._id,
          sku: v.sku,
          productName: v.productName || 'Bamboo Essential',
          size: v.size,
          colour: v.colour?.name || v.color?.name || (typeof v.colour === 'string' ? v.colour : 'Natural'),
          stockQuantity: v.stockQuantity ?? v.inventoryCount ?? 0,
          reservedQuantity: v.reservedQuantity || 0,
          threshold: v.lowStockThreshold ?? threshold,
          pricePaise: v.pricePaise || (v.price ? Math.round(v.price * 100) : 99000)
        }));
      }

      if (resOrders.status === "fulfilled" && resOrders.value?.success && Array.isArray(resOrders.value.data) && resOrders.value.data.length > 0) {
        data.orders = resOrders.value.data.map(o => ({
          id: o._id || o.id,
          _id: o._id || o.id,
          orderNumber: o.orderNumber || o._id,
          customerName: o.addressSnapshot?.recipientName || o.shippingAddress?.recipientName || o.customerName || 'Customer',
          customerEmail: o.guestEmail || o.customerEmail || 'customer@example.com',
          phone: o.shippingAddress?.phone || o.phone || '',
          totalPaise: o.totalAmount !== undefined ? Math.round(o.totalAmount * 100) : (o.totalPaise || 149900),
          totalAmount: o.totalAmount ?? (o.totalPaise ? o.totalPaise / 100 : 1499),
          subtotal: o.subtotal,
          discount: o.discount || 0,
          couponCode: o.couponCode || '',
          shippingFee: o.shippingFee || 0,
          codFee: o.codFee || 0,
          paymentMethod: o.paymentMethod || 'COD',
          paymentStatus: (o.paymentStatus || 'paid').toLowerCase(),
          orderStatus: (o.orderStatus || 'confirmed').toLowerCase() === 'placed' ? 'confirmed' : (o.orderStatus || 'confirmed').toLowerCase(),
          rawOrderStatus: o.orderStatus || 'Placed',
          shippingAddress: o.shippingAddress || o.addressSnapshot || null,
          shippingCity: `${o.shippingAddress?.city || o.addressSnapshot?.city || 'Bengaluru'}, ${o.shippingAddress?.state || o.addressSnapshot?.state || 'Karnataka'}`,
          items: o.items || o.itemsSnapshot || [],
          itemSummary: (o.items || o.itemsSnapshot || []).map(i => `${i.name} (${i.size}) x ${i.quantity}`).join(', ') || '1 Item',
          trackingInfo: o.trackingInfo || null,
          createdAt: o.createdAt || new Date().toISOString()
        }));
      }

      if (resLogs.status === "fulfilled" && resLogs.value?.success && Array.isArray(resLogs.value.data) && resLogs.value.data.length > 0) {
        data.auditLogs = resLogs.value.data.map(l => ({
          id: l._id || l.id,
          timestamp: l.createdAt || l.timestamp,
          actorRole: l.actorRole || 'admin',
          actorEmail: l.actorEmail || l.actor || 'admin@bamboohemp.com',
          action: l.action,
          resourceType: l.resourceType || 'Resource',
          resourceId: l.resourceId || '',
          summary: l.summary || `${l.action} on ${l.resourceType} (${l.resourceId})`
        }));
      }

      setStorage("bh_admin_data", data);
      return data;
    } catch {
      return null;
    }
  },

  updateOrderStatus: async (orderId, newStatus, note = "") => {
    const data = getStorage("bh_admin_data", INITIAL_ADMIN_DATA);
    const order = data.orders.find((o) => o.id === orderId || o._id === orderId || o.orderNumber === orderId);
    if (order) {
      const oldStatus = order.orderStatus;
      order.orderStatus = newStatus.toLowerCase();
      order.rawOrderStatus = newStatus;
      data.auditLogs.unshift({
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole: "super_admin",
        actorEmail: "admin@bamboohemp.com",
        action: "order.status_transition",
        resourceType: "Order",
        resourceId: orderId,
        summary: `Updated order ${order.orderNumber} status from '${oldStatus}' to '${newStatus}'`,
      });
      setStorage("bh_admin_data", data);
    }

    const res = await fetchAdminJson(`/admin/orders/${encodeURIComponent(orderId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: newStatus, note }),
    });
    return res || { success: Boolean(order), data: order };
  },

  adjustStock: (variantId, delta, reason = "manual_correction") => {
    const data = getStorage("bh_admin_data", INITIAL_ADMIN_DATA);
    const variant = data.inventory.find((v) => v.id === variantId);
    if (!variant) return null;
    const before = variant.stockQuantity;
    variant.stockQuantity = Math.max(0, variant.stockQuantity + delta);

    // Update KPI if needed
    data.kpi.lowStockCount = data.inventory.filter((v) => v.stockQuantity <= v.threshold).length;

    // Log to audit log
    data.auditLogs.unshift({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actorRole: "order_manager",
      actorEmail: "admin@bamboohemp.com",
      action: "inventory.stock_adjustment",
      resourceType: "Variant",
      resourceId: variantId,
      summary: `Stock on SKU ${variant.sku} adjusted by ${delta > 0 ? "+" + delta : delta} (${before} -> ${variant.stockQuantity}, reason: ${reason})`,
    });

    setStorage("bh_admin_data", data);

    fetchAdminJson(`/admin/inventory/adjustments`, {
      method: "POST",
      body: JSON.stringify({ variantId, changeAmount: delta, reason })
    }).catch(() => {});

    return variant;
  },

  updateProductPrice: async (productId, priceRupees) => {
    const data = getStorage("bh_admin_data", INITIAL_ADMIN_DATA);
    const product = data.products.find((p) => p.id === productId || p.slug === productId);
    if (product) {
      product.pricePaise = Math.round(priceRupees * 100);
      if (Array.isArray(product.variants)) {
        product.variants.forEach((v) => {
          v.price = priceRupees;
        });
      }
      setStorage("bh_admin_data", data);
    }

    if (!API_BASE) {
      return product ? { success: true, data: product } : { success: false };
    }
    const res = await fetchAdminJson(`/admin/products/${encodeURIComponent(productId)}`, {
      method: "PATCH",
      body: JSON.stringify({ variantPrice: priceRupees }),
    });
    return res || { success: false, error: { message: "Could not reach backend server." } };
  },

  getCloudinaryStatus: async () => {
    if (!API_BASE) {
      return { success: false, data: { configured: false } };
    }
    const res = await fetchAdminJson("/admin/media/status");
    return res || { success: false, data: { configured: false } };
  },

  uploadProductImages: async (fileList, altPrefix = "") => {
    if (!API_BASE) {
      return {
        success: false,
        error: {
          code: "NO_BACKEND",
          message: "Backend API URL is not configured for Cloudinary uploads.",
        },
      };
    }

    const files = Array.from(fileList || []);
    if (files.length === 0) {
      return {
        success: false,
        error: { code: "NO_FILES", message: "Please select at least one image file." },
      };
    }

    const formData = new FormData();
    files.forEach((file) => {
      formData.append("images", file);
    });
    if (altPrefix) {
      formData.append("altText", altPrefix);
    }

    const res = await fetchAdminJson("/admin/media/upload", {
      method: "POST",
      body: formData,
    });

    return (
      res || {
        success: false,
        error: { code: "UPLOAD_FAILED", message: "Failed to upload images to Cloudinary." },
      }
    );
  },

  updateProductImages: async (productId, orderedImages) => {
    const normalized = (Array.isArray(orderedImages) ? orderedImages : [])
      .map((img, idx) => ({
        url: typeof img === "string" ? img.trim() : (img?.url || "").trim(),
        publicId: typeof img === "string" ? "" : (img?.publicId || "").trim(),
        altText: typeof img === "string" ? "" : (img?.altText || "").trim(),
        isPrimary: idx === 0,
        sortOrder: idx,
      }))
      .filter((img) => Boolean(img.url))
      .map((img, idx) => ({ ...img, isPrimary: idx === 0, sortOrder: idx }));

    if (normalized.length === 0) {
      return {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "At least one product photo is required." },
      };
    }

    let savedImages = normalized;
    if (API_BASE) {
      const res = await fetchAdminJson(`/admin/products/${encodeURIComponent(productId)}/images`, {
        method: "PATCH",
        body: JSON.stringify({ images: normalized, primaryIndex: 0 }),
      });

      if (!res) {
        return {
          success: false,
          error: { code: "NETWORK_ERROR", message: "Could not reach backend server." },
        };
      }
      if (!res.success) {
        return res;
      }
      if (Array.isArray(res.data?.images) && res.data.images.length > 0) {
        savedImages = sortAdminImages(res.data.images);
      }
    }

    const data = getStorage("bh_admin_data", INITIAL_ADMIN_DATA);
    const product = data.products.find((p) => p.id === productId || p.slug === productId);
    if (product) {
      product.images = savedImages;
      product.image = savedImages[0]?.url || product.image;
      data.auditLogs.unshift({
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole: "catalogue_manager",
        actorEmail: "admin@bamboohemp.com",
        action: "product.images_update",
        resourceType: "Product",
        resourceId: productId,
        summary: `Updated ${savedImages.length} photos for ${product.name}`,
      });
      setStorage("bh_admin_data", data);
    }

    return { success: true, data: product || null, images: savedImages };
  },

  // ── Product CRUD ──
  getCategories: async () => {
    if (!API_BASE) return { success: true, data: [] };
    try {
      const res = await fetch(`${API_BASE}/categories`);
      return await res.json();
    } catch {
      return { success: false, data: [] };
    }
  },

  createProduct: async (productData) => {
    if (!API_BASE) return { success: false, error: { message: 'No backend configured.' } };
    const res = await fetchAdminJson('/admin/products', { method: 'POST', body: JSON.stringify(productData) });
    return res || { success: false, error: { message: 'Failed to create product.' } };
  },

  updateProduct: async (productId, updates) => {
    if (!API_BASE) return { success: false, error: { message: 'No backend configured.' } };
    const res = await fetchAdminJson(`/admin/products/${encodeURIComponent(productId)}`, { method: 'PATCH', body: JSON.stringify(updates) });
    return res || { success: false, error: { message: 'Failed to update product.' } };
  },

  publishProduct: async (productId) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/products/${encodeURIComponent(productId)}/publish`, { method: 'POST' });
    return res || { success: false };
  },

  archiveProduct: async (productId) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/products/${encodeURIComponent(productId)}/archive`, { method: 'POST' });
    return res || { success: false };
  },

  bulkUpdateProductStatus: async (ids, status) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson('/admin/products/bulk-status', {
      method: 'POST',
      body: JSON.stringify({ ids, status }),
    });
    return res || { success: false };
  },

  // ── Coupons ──
  getCoupons: async () => {
    if (!API_BASE) return { success: false, data: [] };
    const res = await fetchAdminJson('/admin/coupons');
    return res || { success: false, data: [] };
  },

  createCoupon: async (data) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson('/admin/coupons', { method: 'POST', body: JSON.stringify(data) });
    return res || { success: false };
  },

  updateCoupon: async (id, data) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/coupons/${id}`, { method: 'PATCH', body: JSON.stringify(data) });
    return res || { success: false };
  },

  deleteCoupon: async (id) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/coupons/${id}`, { method: 'DELETE' });
    return res || { success: false };
  },

  // ── Settings ──
  getSettings: async () => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson('/admin/settings');
    return res || { success: false };
  },

  updateSettings: async (data) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson('/admin/settings', { method: 'PUT', body: JSON.stringify(data) });
    return res || { success: false };
  },

  // ── Orders & Tracking ──
  getOrders: async (params = {}) => {
    if (!API_BASE) return { success: false, data: [] };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/orders${qs ? '?' + qs : ''}`);
    return res || { success: false, data: [] };
  },

  saveOrderTracking: async (orderId, trackingData) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/orders/${encodeURIComponent(orderId)}/tracking`, { method: 'PATCH', body: JSON.stringify(trackingData) });
    return res || { success: false };
  },

  getOrderDetail: async (orderId) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/orders/${encodeURIComponent(orderId)}`);
    return res || { success: false };
  },

  // ── Customers ──
  getCustomers: async (params = {}) => {
    if (!API_BASE) return { success: false, data: [] };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/customers${qs ? '?' + qs : ''}`);
    return res || { success: false, data: [] };
  },

  getCustomerById: async (id) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/customers/${id}`);
    return res || { success: false };
  },

  // ── Phase 4: Sales & Inventory Analytics ──
  getSalesAnalytics: async (params = {}) => {
    if (!API_BASE) return { success: false };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/analytics${qs ? '?' + qs : ''}`);
    return res || { success: false };
  },

  getInventoryAnalytics: async (params = {}) => {
    if (!API_BASE) return { success: false };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/inventory/analytics${qs ? '?' + qs : ''}`);
    return res || { success: false };
  },

  // ── Phase 5: Payments & Returns ──
  getPayments: async (params = {}) => {
    if (!API_BASE) return { success: false, data: [] };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/payments${qs ? '?' + qs : ''}`);
    return res || { success: false, data: [] };
  },

  getPaymentGatewayStatus: async () => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson('/admin/payments/status');
    return res || { success: false };
  },

  getReturns: async (params = {}) => {
    if (!API_BASE) return { success: false, data: [] };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/returns${qs ? '?' + qs : ''}`);
    return res || { success: false, data: [] };
  },

  updateReturnStatus: async (id, payload) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/returns/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res || { success: false };
  },

  // ── Phase 6: Notifications, CMS Content, Newsletter & Inquiries ──
  getNotifications: async (params = {}) => {
    if (!API_BASE) return { success: false, data: { notifications: [], unreadCount: 0 } };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/notifications${qs ? '?' + qs : ''}`);
    return res || { success: false, data: { notifications: [], unreadCount: 0 } };
  },

  getUnreadNotificationCount: async () => {
    if (!API_BASE) return { success: false, data: { unreadCount: 0 } };
    const res = await fetchAdminJson('/admin/notifications/unread-count');
    return res || { success: false, data: { unreadCount: 0 } };
  },

  markNotificationRead: async (id) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    });
    return res || { success: false };
  },

  markAllNotificationsRead: async () => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson('/admin/notifications/read-all', { method: 'PATCH' });
    return res || { success: false };
  },

  globalSearch: async (q, limit = 5) => {
    if (!API_BASE) return { success: false, data: { products: [], orders: [], customers: [], inventory: [] } };
    const qs = new URLSearchParams({ q: String(q || ''), limit: String(limit) }).toString();
    const res = await fetchAdminJson(`/admin/search?${qs}`);
    return res || { success: false, data: { products: [], orders: [], customers: [], inventory: [] } };
  },

  getAdminContent: async () => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson('/admin/content');
    return res || { success: false };
  },

  updateAdminContent: async (payload) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson('/admin/content', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res || { success: false };
  },

  getNewsletterSubscribers: async (params = {}) => {
    if (!API_BASE) return { success: false, data: [] };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/newsletter${qs ? '?' + qs : ''}`);
    return res || { success: false, data: [] };
  },

  getInquiries: async (params = {}) => {
    if (!API_BASE) return { success: false, data: [] };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/inquiries${qs ? '?' + qs : ''}`);
    return res || { success: false, data: [] };
  },

  updateInquiryStatus: async (id, payload) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/inquiries/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res || { success: false };
  },

  // ── Phase 7 & 8: Bulk Operations, Reports, Audit Filtering, Categories & Users ──
  bulkUpdateProductCategory: async (payload) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson('/admin/products/bulk-category', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res || { success: false };
  },

  bulkAdjustStock: async (payload) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson('/admin/inventory/bulk-adjustments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res || { success: false };
  },

  getTaxReport: async (params = {}) => {
    if (!API_BASE) return { success: false };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/reports/tax${qs ? '?' + qs : ''}`);
    return res || { success: false };
  },

  getFilteredAuditLogs: async (params = {}) => {
    if (!API_BASE) return { success: false, data: [] };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/audit-logs${qs ? '?' + qs : ''}`);
    return res || { success: false, data: [] };
  },

  getAdminCategories: async () => {
    if (!API_BASE) return { success: false, data: [] };
    const res = await fetchAdminJson('/admin/categories');
    return res || { success: false, data: [] };
  },

  createCategory: async (payload) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson('/admin/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res || { success: false };
  },

  updateCategory: async (id, payload) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res || { success: false };
  },

  getAdminUsers: async (params = {}) => {
    if (!API_BASE) return { success: false, data: [] };
    const qs = new URLSearchParams(params).toString();
    const res = await fetchAdminJson(`/admin/users${qs ? '?' + qs : ''}`);
    return res || { success: false, data: [] };
  },

  updateAdminUserRole: async (id, role) => {
    if (!API_BASE) return { success: false };
    const res = await fetchAdminJson(`/admin/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    return res || { success: false };
  },
};

export default api;
