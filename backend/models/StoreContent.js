const mongoose = require('mongoose');

const promoBannerSchema = new mongoose.Schema(
  {
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' },
    ctaLabel: { type: String, default: 'Shop Now' },
    ctaHref: { type: String, default: '/shop' },
    imageUrl: { type: String, default: '' },
    isActive: { type: Boolean, default: true }
  },
  { _id: false }
);

const storeContentSchema = new mongoose.Schema(
  {
    heroEyebrow: { type: String, default: 'Conscious Essentials' },
    heroHeading: { type: String, default: 'Wear That\nCares' },
    heroDescription: {
      type: String,
      default:
        'Discover everyday essentials crafted from organic bamboo and heritage hemp — breathable, anti-odor, and built for the Indian climate.'
    },
    heroImage: { type: String, default: '/images/home/hero_couple.jpg' },
    heroPrimaryCtaLabel: { type: String, default: 'Shop T-Shirts' },
    heroPrimaryCtaHref: { type: String, default: '/category/bamboo-tshirts' },
    heroSecondaryCtaLabel: { type: String, default: 'Shop Innerwear' },
    heroSecondaryCtaHref: { type: String, default: '/category/mens-innerwear' },
    announcementText: {
      type: String,
      default:
        '🌿 Free Shipping on Orders Over ₹999  |  Tervana Everyday Essentials  |  100% Skin-Friendly'
    },
    announcementActive: { type: Boolean, default: true },
    promoBanners: [promoBannerSchema],
    featuredProductSlugs: [{ type: String }],
    featuredCategorySlugs: [{ type: String }]
  },
  { timestamps: true }
);

module.exports = mongoose.models.StoreContent || mongoose.model('StoreContent', storeContentSchema);
