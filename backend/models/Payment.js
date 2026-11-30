const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true
    },
    orderNumber: {
      type: String,
      default: '',
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    customerEmail: {
      type: String,
      default: ''
    },
    paymentMethod: {
      type: String,
      required: true
    },
    provider: {
      type: String,
      default: 'cod'
    },
    amount: {
      type: Number,
      required: true
    },
    refundedAmount: {
      type: Number,
      default: 0
    },
    currency: {
      type: String,
      default: 'INR'
    },
    status: {
      type: String,
      enum: ['Pending', 'Created', 'Captured', 'Failed', 'Refunded', 'Partially Refunded'],
      default: 'Created'
    },
    gatewayTransactionId: {
      type: String,
      default: ''
    },
    refundTransactionId: {
      type: String,
      default: ''
    },
    failureReason: {
      type: String,
      default: ''
    },
    verifiedAt: {
      type: Date,
      default: null
    },
    refundedAt: {
      type: Date,
      default: null
    },
    gatewayResponse: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
