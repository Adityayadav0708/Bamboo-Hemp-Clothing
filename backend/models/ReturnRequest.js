const mongoose = require('mongoose');

const returnItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    variantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Variant', default: null },
    name: { type: String, required: true },
    size: { type: String, default: '' },
    color: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const returnHistorySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    actorEmail: { type: String, default: 'system' },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now }
  },
  { _id: false }
);

const returnRequestSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true
    },
    orderNumber: {
      type: String,
      required: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    customerName: {
      type: String,
      default: 'Customer'
    },
    customerEmail: {
      type: String,
      default: ''
    },
    items: [returnItemSchema],
    reason: {
      type: String,
      required: [true, 'Return reason is required'],
      trim: true
    },
    customerNotes: {
      type: String,
      default: ''
    },
    images: [
      {
        url: { type: String, required: true },
        publicId: { type: String, default: '' }
      }
    ],
    status: {
      type: String,
      enum: [
        'Requested',
        'Approved',
        'Rejected',
        'Pickup Scheduled',
        'Returned',
        'Refund Processing',
        'Refunded'
      ],
      default: 'Requested',
      index: true
    },
    refundAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    refundStatus: {
      type: String,
      enum: ['None', 'Pending', 'Processing', 'Completed', 'Failed'],
      default: 'None'
    },
    refundMethod: {
      type: String,
      enum: ['gateway', 'manual_bank', 'cod_settlement', 'store_credit'],
      default: 'manual_bank'
    },
    refundGatewayRef: {
      type: String,
      default: ''
    },
    pickupCourier: {
      type: String,
      default: ''
    },
    pickupDate: {
      type: Date,
      default: null
    },
    restockOnReturn: {
      type: Boolean,
      default: true
    },
    restockedDone: {
      type: Boolean,
      default: false
    },
    adminNotes: {
      type: String,
      default: ''
    },
    statusHistory: [returnHistorySchema]
  },
  { timestamps: true }
);

module.exports = mongoose.models.ReturnRequest || mongoose.model('ReturnRequest', returnRequestSchema);
