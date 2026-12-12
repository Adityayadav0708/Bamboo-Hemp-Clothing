/**
 * Shared facet matching for gender (men, women, undergarments)
 * and curated storefront collections (bestsellers, new-launch, combo-pack).
 */

const WOMEN_ONLY_SLUGS = new Set([
  'bamboo-round-neck-tshirt-women',
  'bamboo-racerback-tank-top-women',
  'bamboo-bikini-underwear-women-pack2',
  'bamboo-brief-women-pack3'
]);

const MEN_ONLY_SLUGS = new Set([
  'bamboo-round-neck-tshirt-men',
  'bamboo-polo-tshirt-men',
  'mens-hemp-round-neck-tshirt-be-strong',
  'bamboo-underwear-trunk-men-pack3',
  'bamboo-underwear-trunk-men-pack1'
]);

const COMBO_SLUGS = new Set([
  'bamboo-underwear-trunk-men-pack3',
  'bamboo-bikini-underwear-women-pack2',
  'bamboo-brief-women-pack3',
  'heritage-hemp-boxy-tee'
]);

const NEW_LAUNCH_SLUGS = new Set([
  'bamboo-polo-tshirt-men',
  'bamboo-racerback-tank-top-women',
  'himalayan-hemp-classic-crew',
  'organic-hemp-crew-tshirt',
  'hemp-graphic-tshirt-retro-aviator',
  'eco-friendly-oversized-hemp-tshirt-dino',
  'oversized-hemp-japanese-dragon-tshirt',
  'oversized-unisex-hemp-graphic-tee-better-days',
  'heavyweight-hemp-nature-edition-tee'
]);

const BESTSELLER_SLUGS = new Set([
  'bamboo-round-neck-tshirt-men',
  'bamboo-round-neck-tshirt-women',
  'heritage-hemp-boxy-tee',
  'organic-hemp-crew-tshirt',
  'mens-hemp-round-neck-tshirt-be-strong',
  'heavyweight-hemp-nature-edition-tee',
  'bamboo-underwear-trunk-men-pack3',
  'bamboo-underwear-trunk-men-pack1',
  'bamboo-bikini-underwear-women-pack2',
  'bamboo-brief-women-pack3'
]);

function getCategorySlugs(product) {
  const out = [];
  if (product?.category) out.push(String(product.category).toLowerCase());
  if (Array.isArray(product?.categoryIds)) {
    for (const c of product.categoryIds) {
      if (typeof c === 'string') out.push(c.toLowerCase());
      else if (c?.slug) out.push(String(c.slug).toLowerCase());
    }
  }
  return out;
}

function resolveProductGender(product = {}) {
  if (product.gender) return String(product.gender).toLowerCase();
  const slug = String(product.slug || '').toLowerCase();
  if (WOMEN_ONLY_SLUGS.has(slug)) return 'women';
  if (MEN_ONLY_SLUGS.has(slug)) return 'men';

  const catSlugs = getCategorySlugs(product);
  const name = String(product.name || '').toLowerCase();
  if (catSlugs.some((c) => c.includes('womens-')) || /\bwomen'?s?\b|bikini|brief-women|racerback/.test(name)) {
    return 'women';
  }
  if (catSlugs.some((c) => c.includes('mens-')) || /\bfor men\b|\bmen'?s\b|trunk/.test(name)) {
    return 'men';
  }
  return 'unisex';
}

function isUndergarmentProduct(product = {}) {
  const catSlugs = getCategorySlugs(product);
  const name = String(product.name || '').toLowerCase();
  if (catSlugs.some((c) => c.includes('innerwear'))) return true;
  return /trunk|brief|bikini|boxer|underwear|undergarment|panty|panties/.test(name);
}

function isComboProduct(product = {}) {
  if (product.isCombo === true) return true;
  const slug = String(product.slug || '').toLowerCase();
  if (COMBO_SLUGS.has(slug)) return true;
  const text = `${product.name || ''} ${product.badge || ''} ${(product.badges || []).join(' ')}`.toLowerCase();
  return /\bpack\s*of\b|multi-?pack|\bcombo\b|\bduo\b|\btrio\b/.test(text);
}

function matchesProductFacets(product, { gender = '', collection = '' } = {}) {
  const cleanGender = String(gender || '').toLowerCase().trim();
  if (cleanGender) {
    const pGender = resolveProductGender(product);
    if (cleanGender === 'men' || cleanGender === 'male') {
      if (pGender !== 'men' && pGender !== 'unisex') return false;
    } else if (cleanGender === 'women' || cleanGender === 'female') {
      if (pGender !== 'women' && pGender !== 'unisex') return false;
    } else if (cleanGender === 'undergarments' || cleanGender === 'innerwear') {
      if (!isUndergarmentProduct(product)) return false;
    }
  }

  const cleanCol = String(collection || '').toLowerCase().trim();
  if (cleanCol) {
    const slug = String(product.slug || '').toLowerCase();
    const badgeText = `${product.badge || ''} ${(product.badges || []).join(' ')}`.toLowerCase();
    if (cleanCol === 'bestsellers' || cleanCol === 'bestseller') {
      if (!product.isBestseller && !BESTSELLER_SLUGS.has(slug) && !badgeText.includes('bestseller') && !badgeText.includes('top rated')) {
        return false;
      }
    } else if (cleanCol === 'new-launch' || cleanCol === 'new') {
      if (!product.isNew && !NEW_LAUNCH_SLUGS.has(slug) && !badgeText.includes('new')) {
        return false;
      }
    } else if (cleanCol === 'combo-pack' || cleanCol === 'combo') {
      if (!isComboProduct(product)) {
        return false;
      }
    }
  }

  return true;
}

module.exports = {
  resolveProductGender,
  isUndergarmentProduct,
  isComboProduct,
  matchesProductFacets
};
