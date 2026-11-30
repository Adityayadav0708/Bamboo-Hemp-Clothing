const mongoose = require('mongoose');

const storeSettingsSchema = new mongoose.Schema(
  {
    storeName: { type: String, default: 'Bamboo & Hemp Everyday Essentials' },
    storeEmail: { type: String, default: 'hello@bamboohemp.in' },
    contactPhone: { type: String, default: '+91 98765 43210' },
    storeAddress: { type: String, default: 'Eco Hub, Indiranagar, Bengaluru, Karnataka 560038' },
    currency: { type: String, default: 'INR' },
    storeStatus: { type: String, enum: ['open', 'maintenance', 'closed'], default: 'open' },

    // Shipping
    freeShippingThreshold: { type: Number, default: 999 }, // rupees
    standardShippingFee: { type: Number, default: 99 },
    expressShippingFee: { type: Number, default: 149 },
    codAvailable: { type: Boolean, default: true },
    codFee: { type: Number, default: 49 },
    estimatedDeliveryDays: { type: String, default: '3-5 business days' },

    // Tax & Invoice
    gstPercent: { type: Number, default: 5 },
    taxIncluded: { type: Boolean, default: true },
    gstin: { type: String, default: '' },
    invoicePrefix: { type: String, default: 'BH-INV' },

    // Inventory
    lowStockThreshold: { type: Number, default: 5 },
    outOfStockMessage: { type: String, default: 'Out of stock' },
    allowBackorders: { type: Boolean, default: false },
    maxCartQuantityPerLine: { type: Number, default: 10 },

    // Orders
    orderCancellationWindow: { type: Number, default: 24 }, // hours
    autoProcessOrders: { type: Boolean, default: false }
  },
  { timestamps: true }
);

module.exports = mongoose.models.StoreSettings || mongoose.model('StoreSettings', storeSettingsSchema);
