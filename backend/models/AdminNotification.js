const mongoose = require('mongoose');

const adminNotificationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        'new_order',
        'low_stock',
        'out_of_stock',
        'new_customer',
        'return_request',
        'payment_failure',
        'customer_inquiry',
        'order_status',
        'system'
      ],
      required: true,
      index: true
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    severity: {
      type: String,
      enum: ['info', 'warning', 'urgent'],
      default: 'info'
    },
    resourceType: { type: String, default: '' },
    resourceId: { type: String, default: '' },
    dedupeKey: { type: String, default: undefined, index: { unique: true, sparse: true } },
    link: { type: String, default: '/admin' },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null }
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.AdminNotification || mongoose.model('AdminNotification', adminNotificationSchema);
