const User = require('./User');
const Category = require('./Category');
const Product = require('./Product');
const Variant = require('./Variant');
const Cart = require('./Cart');
const Order = require('./Order');
const Payment = require('./Payment');
const InventoryMovement = require('./InventoryMovement');
const AuditLog = require('./AuditLog');
const Coupon = require('./Coupon');
const StoreSettings = require('./StoreSettings');
const ReturnRequest = require('./ReturnRequest');
const AdminNotification = require('./AdminNotification');
const StoreContent = require('./StoreContent');
const NewsletterSubscriber = require('./NewsletterSubscriber');
const CustomerInquiry = require('./CustomerInquiry');

module.exports = {
  User,
  Category,
  Product,
  Variant,
  Cart,
  Order,
  Payment,
  InventoryMovement,
  AuditLog,
  Coupon,
  StoreSettings,
  ReturnRequest,
  AdminNotification,
  StoreContent,
  NewsletterSubscriber,
  CustomerInquiry
};
