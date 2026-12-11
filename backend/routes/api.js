const express = require('express');
const router = express.Router();

const authController = require('../controllers/authController');
const customerController = require('../controllers/customerController');
const catalogueController = require('../controllers/catalogueController');
const cartController = require('../controllers/cartController');
const orderController = require('../controllers/orderController');
const adminController = require('../controllers/adminController');
const couponController = require('../controllers/couponController');
const analyticsController = require('../controllers/analyticsController');
const paymentReturnController = require('../controllers/paymentReturnController');
const contentNotificationController = require('../controllers/contentNotificationController');
const { requireAuth, optionalAuth, requireAdmin } = require('../middleware/auth');
const { handleProductImagesUpload } = require('../middleware/upload');

// ── System / Health Endpoints (Section 53) ──
router.get('/health', (req, res) => res.json({ success: true, status: 'healthy', timestamp: new Date() }));
router.get('/ready', (req, res) => res.json({ success: true, status: 'ready', uptime: process.uptime() }));
router.get('/version', (req, res) => res.json({ success: true, version: '2.0.0', platform: 'Bamboo & Hemp D2C' }));

// ── Authentication APIs (Section 53) ──
router.post('/auth/register', authController.register);
router.post('/auth/login', authController.login);
router.get('/auth/me', requireAuth, authController.getMe);
router.put('/auth/profile', requireAuth, authController.updateProfile);
router.post('/auth/forgot-password', authController.forgotPassword);
router.get('/auth/reset-password/verify', authController.verifyResetToken);
router.post('/auth/reset-password', authController.resetPassword);
router.post('/auth/logout', (req, res) => {
  res.json({ success: true, message: 'Logged out successfully.' });
});

// ── Customer Addresses CRUD ──
router.get('/customer/addresses', requireAuth, customerController.getAddresses);
router.post('/customer/addresses', requireAuth, customerController.addAddress);
router.put('/customer/addresses/:addressId', requireAuth, customerController.updateAddress);
router.delete('/customer/addresses/:addressId', requireAuth, customerController.deleteAddress);

// ── Public Catalogue APIs (Section 53) ──
router.get('/categories', catalogueController.getCategories);
router.get('/categories/:slug', catalogueController.getCategoryBySlug);
router.get('/products', catalogueController.getProducts);
router.get('/products/search', catalogueController.searchProducts);
router.get('/products/:slug', catalogueController.getProductBySlug);
router.get('/products/:productId/related', catalogueController.getRelatedProducts);

// ── Public Store Config & Content CMS ──
router.get('/store/settings', adminController.getPublicStoreSettings);
router.get('/store/content', contentNotificationController.getPublicContent);
router.post('/newsletter/subscribe', contentNotificationController.subscribeNewsletter);
router.post('/contact', contentNotificationController.submitInquiry);

// ── Public Payment Gateway & Server Verification ──
router.get('/payments/config', paymentReturnController.getPublicPaymentConfig);
router.post('/payments/create-order', optionalAuth, paymentReturnController.createRazorpayOrder);
router.post('/payments/verify', optionalAuth, paymentReturnController.verifyPaymentSignature);
router.post('/payments/failed', optionalAuth, paymentReturnController.recordPaymentFailure);
router.post('/webhooks/payment', paymentReturnController.handlePaymentWebhook);

// ── Cart APIs (Section 53) ──
router.get('/cart', optionalAuth, cartController.getCart);
router.post('/cart/sync', optionalAuth, cartController.syncCart);
router.post('/cart/items', optionalAuth, cartController.addItem);
router.patch('/cart/items/:itemId', optionalAuth, cartController.updateItem);
router.delete('/cart/items/:itemId', optionalAuth, cartController.removeItem);
router.delete('/cart', optionalAuth, cartController.clearCart);

// ── Checkout & Orders (Section 53) ──
router.post('/checkout/validate-coupon', optionalAuth, couponController.validateCoupon);
router.post('/checkout/quote', optionalAuth, orderController.quoteCheckout);
router.post('/checkout/orders', optionalAuth, orderController.createOrder);
router.get('/customer/orders', optionalAuth, orderController.getCustomerOrders);
router.get('/customer/orders/:orderId', optionalAuth, orderController.getOrderById);
router.post('/customer/orders/:orderId/cancel', optionalAuth, orderController.cancelOrder);
router.post('/customer/orders/:orderId/return', requireAuth, paymentReturnController.createCustomerReturn);
router.get('/customer/returns', requireAuth, paymentReturnController.getCustomerReturns);

// ── Admin APIs (Section 50, 53) ──
const adminRouter = express.Router();
adminRouter.use(requireAdmin);

// Dashboard KPI & Global Search
adminRouter.get('/metrics', adminController.getDashboardMetrics);
adminRouter.get('/search', adminController.globalAdminSearch);

// Product & Category Management
adminRouter.get('/products', adminController.getAdminProducts);
adminRouter.post('/products', adminController.createProduct);
adminRouter.post('/products/bulk-status', adminController.bulkUpdateProductStatus);
adminRouter.post('/products/bulk-category', adminController.bulkUpdateProductCategory);
adminRouter.patch('/products/:id', adminController.updateProduct);
adminRouter.patch('/products/:id/images', adminController.updateProductImages);
adminRouter.post('/products/:id/publish', adminController.publishProduct);
adminRouter.post('/products/:id/archive', adminController.archiveProduct);

// Categories Management
adminRouter.get('/categories', adminController.getAdminCategories);
adminRouter.post('/categories', adminController.createCategory);
adminRouter.patch('/categories/:id', adminController.updateCategory);

// Media / Cloudinary Upload Management
adminRouter.get('/media/status', adminController.getMediaStatus);
adminRouter.post('/media/upload', handleProductImagesUpload, adminController.uploadMediaImages);

// Inventory Management
adminRouter.get('/inventory', adminController.getAdminInventory);
adminRouter.post('/inventory/adjustments', adminController.adjustStock);
adminRouter.post('/inventory/bulk-adjustments', adminController.bulkAdjustStock);

// Order Operations
adminRouter.get('/orders', adminController.getAdminOrders);
adminRouter.get('/orders/:id', adminController.getAdminOrderById);
adminRouter.patch('/orders/:id/status', adminController.updateAdminOrderStatus);
adminRouter.patch('/orders/:id/tracking', adminController.updateOrderTracking);

// Coupons
adminRouter.get('/coupons', couponController.getCoupons);
adminRouter.post('/coupons', couponController.createCoupon);
adminRouter.patch('/coupons/:id', couponController.updateCoupon);
adminRouter.delete('/coupons/:id', couponController.deleteCoupon);

// Customers & Staff Users
adminRouter.get('/customers', adminController.getAdminCustomers);
adminRouter.get('/customers/:id', adminController.getAdminCustomerById);
adminRouter.get('/users', adminController.getAdminUsers);
adminRouter.patch('/users/:id/role', adminController.updateAdminUserRole);

// Audit & Settings
adminRouter.get('/audit-logs', adminController.getAdminAuditLogs);
adminRouter.get('/settings', adminController.getAdminSettings);
adminRouter.put('/settings', adminController.updateAdminSettings);

// Phase 4 & 7: Analytics, Inventory Analytics & Tax Reports
adminRouter.get('/analytics', analyticsController.getSalesAnalytics);
adminRouter.get('/inventory/analytics', analyticsController.getInventoryAnalytics);
adminRouter.get('/reports/tax', analyticsController.getTaxReport);

// Phase 5: Payments & Returns
adminRouter.get('/payments', paymentReturnController.getAdminPayments);
adminRouter.get('/payments/status', paymentReturnController.getPaymentStatusConfig);
adminRouter.get('/returns', paymentReturnController.getAdminReturns);
adminRouter.patch('/returns/:id/status', paymentReturnController.updateReturnStatus);

// Phase 6 & 4 Upgrade: Notifications, CMS Content, Newsletter & Inquiries
adminRouter.get('/notifications', contentNotificationController.getAdminNotifications);
adminRouter.get('/notifications/unread-count', contentNotificationController.getUnreadNotificationCount);
adminRouter.patch('/notifications/read-all', contentNotificationController.markAllNotificationsRead);
adminRouter.post('/notifications/read-all', contentNotificationController.markAllNotificationsRead);
adminRouter.patch('/notifications/:id/read', contentNotificationController.markNotificationRead);
adminRouter.get('/content', contentNotificationController.getAdminContent);
adminRouter.put('/content', contentNotificationController.updateAdminContent);
adminRouter.get('/newsletter', contentNotificationController.getAdminSubscribers);
adminRouter.get('/inquiries', contentNotificationController.getAdminInquiries);
adminRouter.patch('/inquiries/:id', contentNotificationController.updateInquiryStatus);

router.use('/admin', adminRouter);

module.exports = router;
