/**
 * productService.js
 *
 * Centralized catalogue API service fetching from Express backend
 * (/products, /products/search, /products/:slug, /products/:id/related, /categories)
 * with response normalization and graceful static fallback when offline/building.
 */

import {
  MOCK_PRODUCTS,
  getProductBySlug as getMockProductBySlug,
  getProductsByCategory as getMockProductsByCategory,
  getBestsellers as getMockBestsellers,
  getNewArrivals as getMockNewArrivals,
  getRelatedProducts as getMockRelatedProducts,
} from "@/data/products";
import { MOCK_CATEGORIES, getCategoryBySlug as getMockCategoryBySlug } from "@/data/categories";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "2XL", "XXL"];

const PRODUCT_STORE_META = {
  "bamboo-round-neck-tshirt-men": {
    gender: "men",
    isCombo: false,
    extraImages: [
      "/images/products/heelium-men-tee-black.png",
      "/images/products/heelium-men-tee-grey.png",
      "/images/products/heelium-men-tee-blue.png",
      "/images/products/heelium-men-tee-white.png",
      "/images/products/features/neckline_detail.png",
      "/images/products/features/fabric_blend_macro.jpg",
    ],
    colorImageMap: {
      "pitch-black": 0,
      "charcoal-grey": 1,
      "navy-blue": 2,
      "cloud-white": 3,
    },
  },
  "bamboo-polo-tshirt-men": {
    gender: "men",
    isCombo: false,
    extraImages: [
      "/images/products/heelium-men-polo-black.png",
      "/images/products/heelium-men-polo-teal.webp",
      "/images/products/features/fabric_blend_macro.jpg",
      "/images/products/features/stretch_detail.jpg",
    ],
    colorImageMap: {
      "obsidian-black": 0,
      "forest-teal": 1,
    },
  },
  "bamboo-round-neck-tshirt-women": {
    gender: "women",
    isCombo: false,
    extraImages: [
      "/images/products/heelium-women-tee-white.png",
      "/images/products/heelium-women-tee-blue.png",
      "/images/products/features/neckline_detail.png",
      "/images/products/features/fabric_blend_macro.jpg",
    ],
    colorImageMap: {
      "pristine-white": 0,
      "deep-navy": 1,
    },
  },
  "bamboo-racerback-tank-top-women": {
    gender: "women",
    isCombo: false,
    extraImages: [
      "/images/products/heelium-women-tank-blue.png",
      "/images/products/features/stretch_detail.jpg",
      "/images/products/features/fabric_blend_macro.jpg",
    ],
  },
  "heritage-hemp-boxy-tee": {
    gender: "unisex",
    isCombo: true,
    extraImages: [
      "/images/home/bestseller_2.png",
      "/images/home/hd/neutral_tee_hd.jpg",
      "/images/home/hd/green_tee_hd.jpg",
      "/images/products/features/fabric_blend_macro.jpg",
    ],
    colorImageMap: {
      "natural-sand": 0,
      "forest-moss": 2,
      "earthy-charcoal": 1,
    },
  },
  "himalayan-hemp-classic-crew": {
    gender: "unisex",
    isCombo: false,
    extraImages: [
      "/images/home/hd/green_tee_hd.jpg",
      "/images/home/hd/folded_tees_hd.jpg",
      "/images/home/hd/linen_texture_hd.jpg",
      "/images/products/features/neckline_detail.png",
    ],
    colorImageMap: {
      "pine-green": 0,
      "raw-oatmeal": 1,
    },
  },
  "organic-hemp-crew-tshirt": {
    gender: "unisex",
    isCombo: false,
    extraImages: [
      "/images/products/hemp-organic-hemp-t-shirts-2.webp",
      "/images/products/hemp-organic-hemp-t-shirts-3.webp",
      "/images/products/hemp-organic-hemp-t-shirts-4.webp",
      "/images/products/features/fabric_blend_macro.jpg",
    ],
  },
  "hemp-graphic-tshirt-retro-aviator": {
    gender: "unisex",
    isCombo: false,
    extraImages: [
      "/images/products/hemp-100-hemp-t-shirts-2.webp",
      "/images/products/hemp-100-hemp-t-shirts-3.webp",
      "/images/products/hemp-100-hemp-t-shirts-4.webp",
      "/images/products/features/neckline_detail.png",
    ],
  },
  "eco-friendly-oversized-hemp-tshirt-dino": {
    gender: "unisex",
    isCombo: false,
    extraImages: [
      "/images/products/hemp-eco-friendly-oversized-t-shirts-in-hemp-2.webp",
      "/images/products/hemp-eco-friendly-oversized-t-shirts-in-hemp-3.webp",
      "/images/products/hemp-eco-friendly-oversized-t-shirts-in-hemp-4.webp",
      "/images/products/features/stretch_detail.jpg",
    ],
  },
  "mens-hemp-round-neck-tshirt-be-strong": {
    gender: "men",
    isCombo: false,
    extraImages: [
      "/images/products/hemp-men-round-neck-t-shirt-2-2.webp",
      "/images/products/hemp-men-round-neck-t-shirt-2-3.webp",
      "/images/products/hemp-men-round-neck-t-shirt-2-4.webp",
      "/images/products/features/neckline_detail.png",
    ],
  },
  "oversized-hemp-japanese-dragon-tshirt": {
    gender: "unisex",
    isCombo: false,
    extraImages: [
      "/images/products/hemp-oversized-t-shirts-in-organic-cotton-2.webp",
      "/images/products/hemp-oversized-t-shirts-in-organic-cotton-3.webp",
      "/images/products/hemp-oversized-t-shirts-in-organic-cotton-4.webp",
      "/images/products/features/fabric_blend_macro.jpg",
    ],
  },
  "oversized-unisex-hemp-graphic-tee-better-days": {
    gender: "unisex",
    isCombo: false,
    extraImages: [
      "/images/products/hemp-cute-oversized-unisex-t-shirts-2.webp",
      "/images/products/hemp-cute-oversized-unisex-t-shirts-3.webp",
      "/images/products/hemp-cute-oversized-unisex-t-shirts-4.webp",
      "/images/products/features/stretch_detail.jpg",
    ],
  },
  "organic-hemp-cotton-minimalist-tee": {
    gender: "unisex",
    isCombo: false,
    extraImages: [
      "/images/products/hemp-organic-hemp-cotton-t-shirt-2.webp",
      "/images/products/hemp-organic-hemp-cotton-t-shirt-3.webp",
      "/images/products/hemp-organic-hemp-cotton-t-shirt-4.webp",
      "/images/products/features/fabric_blend_macro.jpg",
    ],
  },
  "heavyweight-hemp-nature-edition-tee": {
    gender: "unisex",
    isCombo: false,
    extraImages: [
      "/images/products/hemp-premium-quality-organic-hemp-t-shirts-2.webp",
      "/images/products/hemp-premium-quality-organic-hemp-t-shirts-3.webp",
      "/images/products/hemp-premium-quality-organic-hemp-t-shirts-4.webp",
      "/images/products/features/neckline_detail.png",
    ],
  },
  "bamboo-underwear-trunk-men-pack3": {
    gender: "men",
    isCombo: true,
    extraImages: [
      "/images/products/heelium-men-trunk-pack3.jpg",
      "/images/products/heelium-men-trunk-pack2.jpg",
      "/images/products/heelium-men-trunk-pack4.jpg",
      "/images/products/heelium-men-trunk-black.jpg",
    ],
  },
  "bamboo-underwear-trunk-men-pack1": {
    gender: "men",
    isCombo: false,
    extraImages: [
      "/images/products/heelium-men-trunk-black.jpg",
      "/images/products/heelium-men-trunk-pack2.jpg",
      "/images/products/heelium-men-trunk-pack3.jpg",
      "/images/products/features/stretch_detail.jpg",
    ],
  },
  "bamboo-bikini-underwear-women-pack2": {
    gender: "women",
    isCombo: true,
    extraImages: [
      "/images/products/heelium-women-bikini-pack2.webp",
      "/images/products/heelium-women-bikini-pack1.webp",
      "/images/products/features/fabric_blend_macro.jpg",
      "/images/products/features/stretch_detail.jpg",
    ],
  },
  "bamboo-brief-women-pack3": {
    gender: "women",
    isCombo: true,
    extraImages: [
      "/images/products/heelium-women-brief-pack3.webp",
      "/images/products/heelium-women-brief-pack1.webp",
      "/images/products/heelium-women-brief-pack2.webp",
      "/images/products/heelium-women-brief-pack4.webp",
    ],
  },
};

function inferGender(raw, category) {
  const meta = raw?.slug ? PRODUCT_STORE_META[raw.slug] : null;
  if (raw?.gender) return String(raw.gender).toLowerCase();
  if (meta?.gender) return meta.gender;
  const cat = String(category || "").toLowerCase();
  const name = String(raw?.name || "").toLowerCase();
  if (cat.includes("womens-") || /\bwomen'?s?\b|bikini|racerback/.test(name)) return "women";
  if (cat.includes("mens-") || /\bfor men\b|\bmen'?s\b|trunk/.test(name)) return "men";
  return "unisex";
}

function inferCombo(raw) {
  const meta = raw?.slug ? PRODUCT_STORE_META[raw.slug] : null;
  if (raw?.isCombo === true) return true;
  if (meta?.isCombo) return true;
  const text = `${raw?.name || ""} ${(raw?.badges || []).join(" ")} ${raw?.badge || ""}`.toLowerCase();
  return /\bpack\s*of\b|multi-?pack|\bcombo\b|\bduo\b|\btrio\b/.test(text);
}

function isUndergarment(product) {
  const cat = String(product?.category || "").toLowerCase();
  const name = String(product?.name || "").toLowerCase();
  return cat.includes("innerwear") || /trunk|brief|bikini|boxer|underwear|undergarment/.test(name);
}

function toSlug(val = "") {
  return val
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function normalizeCategory(cat) {
  if (!cat) return null;
  const fallback = cat.slug ? getMockCategoryBySlug(cat.slug) : null;
  return {
    id: (cat._id || cat.id || cat.slug).toString(),
    slug: cat.slug,
    name: cat.name || fallback?.name || "",
    shortName: cat.shortName || fallback?.shortName || (cat.name || "").replace("T-Shirts", "Tees"),
    description: cat.description || fallback?.description || "",
    bannerImage: cat.bannerImage || fallback?.bannerImage || "",
    cardImage: cat.cardImage || cat.image || fallback?.cardImage || "",
    productCount: cat.productCount ?? fallback?.productCount ?? 0,
    featured: cat.featured ?? true,
  };
}

export function normalizeProduct(raw) {
  if (!raw) return null;
  const fallback = raw.slug ? getMockProductBySlug(raw.slug) : null;
  const variants = Array.isArray(raw.variants) ? raw.variants : [];
  const activeVariants = variants.filter((v) => v.isActive !== false);
  const firstVar = activeVariants[0] || variants[0];

  const price =
    raw.price ??
    firstVar?.price ??
    (firstVar?.pricePaise !== undefined ? firstVar.pricePaise / 100 : undefined) ??
    fallback?.price ??
    990;

  const originalPrice =
    raw.originalPrice ??
    firstVar?.mrp ??
    (firstVar?.compareAtPricePaise !== undefined ? firstVar.compareAtPricePaise / 100 : undefined) ??
    fallback?.originalPrice ??
    price;

  const orderedImages =
    Array.isArray(raw.images) && raw.images.length > 0
      ? raw.images
          .map((img, idx) =>
            typeof img === "string"
              ? { url: img, isPrimary: idx === 0, sortOrder: idx }
              : {
                  url: img?.url || "",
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
          .map((img) => img.url)
      : [];

  const baseImages =
    orderedImages.length > 0
      ? orderedImages
      : fallback?.images || ["/images/products/heelium-men-tee-black.png"];

  const storeMeta = raw.slug ? PRODUCT_STORE_META[raw.slug] : null;
  const mergedSet = new Set(baseImages);
  if (storeMeta?.extraImages?.length) {
    for (const extra of storeMeta.extraImages) {
      mergedSet.add(extra);
    }
  }
  const images = Array.from(mergedSet);

  const firstCat = Array.isArray(raw.categoryIds) ? raw.categoryIds[0] : null;
  const category =
    raw.category ||
    (typeof firstCat === "object" && firstCat?.slug ? firstCat.slug : null) ||
    fallback?.category ||
    "bamboo-tshirts";

  const mockCat = getMockCategoryBySlug(category);
  const categoryLabel =
    raw.categoryLabel ||
    (typeof firstCat === "object" && firstCat?.name ? firstCat.name : null) ||
    mockCat?.name ||
    fallback?.categoryLabel ||
    "Apparel";

  // Extract deduplicated sizes sorted cleanly
  let sizes = [];
  if (activeVariants.length > 0) {
    const uniqueSizes = Array.from(new Set(activeVariants.map((v) => v.size).filter(Boolean)));
    sizes = uniqueSizes.sort((a, b) => {
      const ia = SIZE_ORDER.indexOf(a.toUpperCase());
      const ib = SIZE_ORDER.indexOf(b.toUpperCase());
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  } else {
    sizes = raw.sizes || fallback?.sizes || ["S", "M", "L", "XL"];
  }

  // Extract deduplicated colors from variants
  let colors = [];
  if (activeVariants.length > 0) {
    const seen = new Map();
    for (const v of activeVariants) {
      const cName = v.color?.name || v.colour?.name || (typeof v.colour === "string" ? v.colour : "");
      if (!cName) continue;
      const slug = toSlug(cName);
      if (!seen.has(slug)) {
        seen.set(slug, {
          name: cName,
          hex: v.color?.hex || v.colour?.hex || "#244B3C",
          slug,
        });
      }
    }
    colors = Array.from(seen.values());
  } else {
    colors = raw.colors || fallback?.colors || [];
  }

  const badges =
    Array.isArray(raw.badges) && raw.badges.length > 0
      ? raw.badges
      : raw.badge
      ? [raw.badge]
      : fallback?.badges || [];

  const materialStory = raw.materialStory
    ? {
        ...(fallback?.materialStory || {}),
        ...raw.materialStory,
        headline: raw.materialStory.headline || raw.materialStory.title || fallback?.materialStory?.headline,
        subtext: raw.materialStory.subtext || raw.materialStory.content || fallback?.materialStory?.subtext,
        breakdown: raw.materialStory.breakdown || fallback?.materialStory?.breakdown,
      }
    : fallback?.materialStory;

  const gender = inferGender(raw, category);
  const isCombo = inferCombo(raw);

  return {
    id: (raw._id || raw.id || raw.slug).toString(),
    _id: raw._id ? raw._id.toString() : raw.id,
    slug: raw.slug,
    name: raw.name,
    category,
    categoryLabel,
    gender,
    isCombo,
    colorImageMap: storeMeta?.colorImageMap || raw.colorImageMap || null,
    price: Number(price),
    originalPrice: Number(originalPrice),
    currency: raw.currency || "INR",
    images,
    colors,
    sizes,
    badges,
    description: raw.description || fallback?.description || "",
    fabric: raw.materialDetails || raw.fabric || fallback?.fabric || "",
    care:
      Array.isArray(raw.careInstructions) && raw.careInstructions.length > 0
        ? raw.careInstructions.join(" ")
        : raw.care || fallback?.care || "",
    inStock:
      activeVariants.length > 0
        ? activeVariants.some((v) => (v.inventoryCount ?? v.stockQuantity ?? 1) > 0)
        : raw.inStock ?? true,
    rating: raw.rating ?? fallback?.rating ?? 4.8,
    reviewCount: raw.reviewsCount ?? raw.reviewCount ?? fallback?.reviewCount ?? 45,
    isNew: raw.isNew ?? fallback?.isNew ?? false,
    isBestseller: raw.isBestseller ?? (badges.includes("Bestseller") || fallback?.isBestseller || false),
    variants,
    materialStory,
    constructionDetails: raw.constructionDetails || fallback?.constructionDetails,
    stylingNote: raw.stylingNote || fallback?.stylingNote,
    fitGuide: raw.fitGuide || fallback?.fitGuide,
    reviews: raw.reviews || fallback?.reviews,
    faqs: Array.isArray(raw.faqs) && raw.faqs.length > 0 ? raw.faqs : fallback?.faqs,
  };
}

async function fetchAPI(endpoint, options = {}) {
  const res = await fetch(`${API_URL}${endpoint}`, {
    headers: { "Content-Type": "application/json" },
    ...(typeof window === "undefined" ? { cache: "no-store" } : {}),
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error?.message || data.message || `API error: ${res.status}`);
  }
  return data;
}

function buildQueryParams(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "" && !(k === "maxPrice" && Number(v) >= 10000)) {
      params.set(k, String(v));
    }
  });
  return params.toString();
}

function filterMockProducts(filters = {}) {
  let products = [...MOCK_PRODUCTS].map(normalizeProduct);
  if (filters.search) {
    const q = filters.search.toLowerCase().trim();
    products = products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.includes(q) ||
        (p.description && p.description.toLowerCase().includes(q)) ||
        (p.fabric && p.fabric.toLowerCase().includes(q))
    );
  }
  if (filters.gender) {
    const g = String(filters.gender).toLowerCase().trim();
    if (g === "men" || g === "male") {
      products = products.filter((p) => p.gender === "men" || p.gender === "unisex");
    } else if (g === "women" || g === "female") {
      products = products.filter((p) => p.gender === "women" || p.gender === "unisex");
    } else if (g === "undergarments" || g === "innerwear") {
      products = products.filter(isUndergarment);
    }
  }
  if (filters.collection) {
    const col = String(filters.collection).toLowerCase().trim();
    if (col === "bestsellers" || col === "bestseller") {
      products = products.filter((p) => p.isBestseller);
    } else if (col === "new-launch" || col === "new") {
      products = products.filter((p) => p.isNew);
    } else if (col === "combo-pack" || col === "combo") {
      products = products.filter((p) => p.isCombo);
    }
  }
  if (filters.category) products = products.filter((p) => p.category === filters.category);
  if (filters.size) products = products.filter((p) => p.sizes.includes(filters.size));
  if (filters.color) products = products.filter((p) => p.colors.some((c) => c.slug === filters.color));
  if (filters.minPrice) products = products.filter((p) => p.price >= Number(filters.minPrice));
  if (filters.maxPrice) products = products.filter((p) => p.price <= Number(filters.maxPrice));

  if (filters.sort === "price-asc") products.sort((a, b) => a.price - b.price);
  if (filters.sort === "price-desc") products.sort((a, b) => b.price - a.price);
  if (filters.sort === "rating") products.sort((a, b) => b.rating - a.rating);
  if (filters.sort === "newest") {
    products = products.filter((p) => p.isNew).concat(products.filter((p) => !p.isNew));
  }

  const limit = filters.limit ? Number(filters.limit) : products.length;
  const sliced = products.slice(0, limit);
  return { products: sliced, total: products.length, source: "fallback" };
}

/**
 * Get all products with optional filters from GET /api/v1/products.
 */
export async function getAllProducts(filters = {}) {
  if (API_URL) {
    try {
      const qs = buildQueryParams({ limit: 50, ...filters });
      const res = await fetchAPI(`/products${qs ? `?${qs}` : ""}`);
      if (res && Array.isArray(res.data)) {
        return {
          products: res.data.map(normalizeProduct),
          total: res.pagination?.totalItems ?? res.data.length,
          pagination: res.pagination || null,
          source: "api",
        };
      }
    } catch (err) {
      console.warn("[productService] getAllProducts fallback:", err.message);
    }
  }
  return filterMockProducts(filters);
}

/**
 * Search products via GET /api/v1/products/search?q=...
 */
export async function searchProductsAPI(query, filters = {}) {
  const trimmed = (query || "").trim();
  if (!trimmed) {
    return getAllProducts(filters);
  }

  if (API_URL) {
    try {
      const qs = buildQueryParams({ q: trimmed, limit: 50, ...filters });
      const res = await fetchAPI(`/products/search?${qs}`);
      if (res && Array.isArray(res.data)) {
        return {
          products: res.data.map(normalizeProduct),
          total: res.pagination?.totalItems ?? res.data.length,
          pagination: res.pagination || null,
          source: "api",
        };
      }
    } catch (err) {
      console.warn("[productService] searchProductsAPI fallback:", err.message);
    }
  }

  return filterMockProducts({ ...filters, search: trimmed });
}

/**
 * Get a single product by slug via GET /api/v1/products/:slug.
 */
export async function getProductBySlugAPI(slug) {
  if (API_URL) {
    try {
      const res = await fetchAPI(`/products/${encodeURIComponent(slug)}`);
      if (res && res.data) {
        return normalizeProduct(res.data);
      }
    } catch (err) {
      // Only return null cleanly on 404 if message says not found, else check fallback
      console.warn("[productService] getProductBySlugAPI fallback:", err.message);
    }
  }
  const product = getMockProductBySlug(slug);
  if (!product) return null;
  return normalizeProduct(product);
}

/**
 * Get products by category slug via GET /api/v1/products?category=...
 */
export async function getProductsByCategoryAPI(slug, filters = {}) {
  return getAllProducts({ category: slug, ...filters });
}

/**
 * Get bestselling products.
 */
export async function getBestsellersAPI(limit = 6) {
  if (API_URL) {
    try {
      const res = await fetchAPI(`/products?sort=popularity&limit=${limit}`);
      if (res && Array.isArray(res.data) && res.data.length > 0) {
        return res.data.map(normalizeProduct);
      }
    } catch {}
  }
  return getMockBestsellers(limit).map(normalizeProduct);
}

/**
 * Get new arrivals.
 */
export async function getNewArrivalsAPI(limit = 4) {
  if (API_URL) {
    try {
      const res = await fetchAPI(`/products?sort=newest&limit=${limit}`);
      if (res && Array.isArray(res.data) && res.data.length > 0) {
        return res.data.map(normalizeProduct);
      }
    } catch {}
  }
  return getMockNewArrivals(limit).map(normalizeProduct);
}

/**
 * Get related products via GET /api/v1/products/:productId/related.
 */
export async function getRelatedProductsAPI(productId, categorySlug, limit = 4) {
  if (API_URL && productId) {
    try {
      const res = await fetchAPI(`/products/${encodeURIComponent(productId)}/related?limit=${limit}`);
      if (res && Array.isArray(res.data) && res.data.length > 0) {
        return res.data.map(normalizeProduct);
      }
    } catch {}
  }
  return getMockRelatedProducts(productId, categorySlug, limit).map(normalizeProduct);
}

/**
 * Get all categories via GET /api/v1/categories.
 */
export async function getAllCategories() {
  if (API_URL) {
    try {
      const res = await fetchAPI("/categories");
      if (res && Array.isArray(res.data) && res.data.length > 0) {
        return res.data.map(normalizeCategory);
      }
    } catch (err) {
      console.warn("[productService] getAllCategories fallback:", err.message);
    }
  }
  return MOCK_CATEGORIES.map(normalizeCategory);
}

/**
 * Get a single category by slug via GET /api/v1/categories/:slug.
 */
export async function getCategoryBySlugAPI(slug) {
  if (API_URL) {
    try {
      const res = await fetchAPI(`/categories/${encodeURIComponent(slug)}`);
      if (res && res.data) {
        return normalizeCategory(res.data);
      }
    } catch (err) {
      console.warn("[productService] getCategoryBySlugAPI fallback:", err.message);
    }
  }
  const cat = getMockCategoryBySlug(slug);
  return cat ? normalizeCategory(cat) : null;
}

/** Helper to match a selected size + color slug to a backend Variant._id. */
export function findMatchingVariantId(product, size, colorSlug) {
  if (!product?.variants?.length) return undefined;
  const targetColor = toSlug(colorSlug || "");
  const matched =
    product.variants.find((v) => {
      const sizeMatch = !size || v.size?.toLowerCase() === size.toLowerCase();
      const cName = v.color?.name || v.colour?.name || "";
      const colorMatch = !targetColor || toSlug(cName) === targetColor;
      return sizeMatch && colorMatch;
    }) || product.variants[0];
  return matched?._id ? matched._id.toString() : undefined;
}
