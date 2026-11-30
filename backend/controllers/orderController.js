const mongoose = require('mongoose');
const { Order, Product, Variant, Cart, Coupon, StoreSettings, InventoryMovement, Payment } = require('../models');
const store = require('../services/storeService');
const { evaluateCouponRules, ensureDefaultCouponsSeeded } = require('./couponController');
const { createAdminNotification } = require('../services/auditHelper');

function toSlug(val = '') {
  return val.toString().trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

async function getDynamicSettings() {
  const defaults = {
    freeShippingThreshold: store.settings.freeShippingThreshold ?? 999,
    standardShippingFee: store.settings.standardShippingFee ?? 99,
    expressShippingFee: store.settings.expressShippingFee ?? 149,
    codAvailable: store.settings.codAvailable !== false,
    codFee: store.settings.codFee ?? 49,
    gstPercent: store.settings.gstPercent ?? store.settings.taxRatePercentage ?? 5
  };
  if (mongoose.connection.readyState === 1) {
    const dbSettings = await StoreSettings.findOne({}).lean();
    if (dbSettings) {
      return { ...defaults, ...dbSettings };
    }
  }
  return defaults;
}

async function computeAuthoritativeQuote({
  items,
  couponCode = '',
  deliveryMethod = 'standard',
  paymentMethod = '',
  userId = null,
  guestEmail = ''
}) {
  const baseQuote = store.calculateQuote(items, couponCode, { deliveryMethod, paymentMethod });

  if (mongoose.connection.readyState !== 1) {
    return { quote: baseQuote, appliedCouponDoc: null };
  }

  const dyn = await getDynamicSettings();
  if (paymentMethod === 'cod' && !dyn.codAvailable) {
    throw new Error('Cash on Delivery is currently unavailable.');
  }

  let subtotalRupees = 0;
  for (const it of items) {
    let unitPrice = it.price;
    if (it.variantId && mongoose.Types.ObjectId.isValid(it.variantId)) {
      const v = await Variant.findById(it.variantId).lean();
      if (v) unitPrice = v.price;
    } else if (it.slug) {
      const p = await Product.findOne({ slug: it.slug }).lean();
      if (p) {
        const vs = await Variant.find({ productId: p._id }).lean();
        const matchV = vs.find((v) => !it.size || v.size?.toLowerCase() === String(it.size).toLowerCase()) || vs[0];
        if (matchV) unitPrice = matchV.price;
      }
    }
    const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
    subtotalRupees += (Number(unitPrice) || 990) * qty;
  }

  let discountRupees = 0;
  let normalizedCoupon = '';
  let appliedCouponDoc = null;

  if (couponCode && String(couponCode).trim()) {
    await ensureDefaultCouponsSeeded();
    const code = String(couponCode).trim().toUpperCase();
    const coupon = await Coupon.findOne({ code }).lean();

    if (coupon) {
      const ruleCheck = evaluateCouponRules(coupon, subtotalRupees);
      if (ruleCheck.valid) {
        let withinCustomerLimit = true;
        if (coupon.perCustomerLimit > 0 && (userId || guestEmail)) {
          const custOr = [];
          if (userId && mongoose.Types.ObjectId.isValid(userId)) custOr.push({ userId });
          if (guestEmail) custOr.push({ guestEmail: guestEmail.toLowerCase().trim() });
          if (custOr.length > 0) {
            const custCount = await Order.countDocuments({
              couponCode: code,
              orderStatus: { $ne: 'Cancelled' },
              $or: custOr
            });
            if (custCount >= coupon.perCustomerLimit) withinCustomerLimit = false;
          }
        }
        if (withinCustomerLimit) {
          discountRupees = ruleCheck.discountAmount;
          normalizedCoupon = coupon.code;
          appliedCouponDoc = coupon;
        }
      }
    }
  }

  const shippingFeeRupees =
    deliveryMethod === 'express'
      ? Number(dyn.expressShippingFee ?? 149)
      : Math.max(0, subtotalRupees - discountRupees) >= Number(dyn.freeShippingThreshold ?? 999) || subtotalRupees === 0
      ? 0
      : Number(dyn.standardShippingFee ?? 99);

  const gstPercent = Number(dyn.gstPercent ?? 5);
  const taxIncluded = dyn.taxIncluded !== false;
  const taxableBaseRupees = Math.max(0, subtotalRupees - discountRupees);
  const additiveTaxRupees = !taxIncluded && gstPercent > 0
    ? Math.round((taxableBaseRupees * gstPercent) / 100)
    : 0;
  const gstEmbeddedRupees = taxIncluded && gstPercent > 0
    ? Math.round((taxableBaseRupees * gstPercent) / (100 + gstPercent))
    : additiveTaxRupees;

  const codFeeRupees = paymentMethod === 'cod' ? Number(dyn.codFee ?? 49) : 0;
  const finalPayableRupees = Math.max(0, taxableBaseRupees + additiveTaxRupees + shippingFeeRupees + codFeeRupees);

  return {
    appliedCouponDoc,
    quote: {
      ...baseQuote,
      subtotalRupees,
      subtotalPaise: Math.round(subtotalRupees * 100),
      discountRupees,
      discountPaise: Math.round(discountRupees * 100),
      taxRupees: additiveTaxRupees,
      taxPaise: Math.round(additiveTaxRupees * 100),
      gstEmbeddedRupees,
      taxIncluded,
      shippingFeeRupees,
      shippingPaise: Math.round(shippingFeeRupees * 100),
      codFeeRupees,
      codFeePaise: Math.round(codFeeRupees * 100),
      finalPayableRupees,
      totalPaise: Math.round(finalPayableRupees * 100),
      gstPercent,
      couponCode: normalizedCoupon
    }
  };
}

const quoteCheckout = async (req, res) => {
  try {
    const { items, couponCode, deliveryMethod = 'standard', paymentMethod = '', guestEmail = '' } = req.body;
    if (!items || !items.length) {
      return res.status(400).json({
        success: false,
        error: { code: 'EMPTY_CART', message: 'At least one line item is required to generate a checkout quote.' }
      });
    }

    const { quote } = await computeAuthoritativeQuote({
      items,
      couponCode,
      deliveryMethod,
      paymentMethod,
      userId: req.user?._id,
      guestEmail
    });

    res.json({
      success: true,
      data: quote
    });
  } catch (err) {
    res.status(422).json({
      success: false,
      error: { code: 'QUOTE_ERROR', message: err.message }
    });
  }
};

async function resolveMongoLineItem(item) {
  let product = null;
  let variant = null;

  if (item.variantId && mongoose.Types.ObjectId.isValid(item.variantId)) {
    variant = await Variant.findById(item.variantId).lean();
    if (variant) product = await Product.findById(variant.productId).lean();
  }
  if (!product && item.slug) {
    product = await Product.findOne({ slug: item.slug }).lean();
  }
  if (!product && item.productId && mongoose.Types.ObjectId.isValid(item.productId)) {
    product = await Product.findById(item.productId).lean();
  }

  if (product && !variant) {
    const variants = await Variant.find({ productId: product._id }).lean();
    const colorSlug = item.color ? toSlug(item.color) : '';
    variant =
      variants.find((v) => {
        const sizeMatch = !item.size || v.size?.toLowerCase() === item.size.toLowerCase();
        const colorMatch = !colorSlug || toSlug(v.color?.name || '') === colorSlug;
        return sizeMatch && colorMatch;
      }) ||
      variants.find((v) => !item.size || v.size?.toLowerCase() === item.size.toLowerCase()) ||
      variants[0];
  }

  const unitPrice = variant?.price ?? item.price ?? 990;
  const qty = Math.max(1, parseInt(item.quantity, 10) || 1);

  return {
    productId: product?._id || new mongoose.Types.ObjectId(),
    variantId: variant?._id || new mongoose.Types.ObjectId(),
    hasRealVariant: Boolean(variant?._id),
    name: product?.name || item.name || 'Bamboo Essential',
    slug: product?.slug || item.slug || 'bamboo-product',
    image: product?.images?.[0]?.url || item.image || '',
    size: variant?.size || item.size || 'M',
    color: variant?.color?.name || (typeof item.color === 'string' ? item.color : item.color?.name || ''),
    price: unitPrice,
    quantity: qty,
    subtotal: unitPrice * qty
  };
}

const createOrder = async (req, res) => {
  try {
    const {
      items,
      address,
      deliveryInstructions,
      couponCode,
      deliveryMethod = 'standard',
      paymentMethod = 'Cash on Delivery (COD)',
      guestEmail
    } = req.body;

    if (!items || !items.length) {
      return res.status(400).json({
        success: false,
        error: { code: 'EMPTY_CART', message: 'Cannot place an order with an empty cart.' }
      });
    }
    if (!address || !address.recipientName || !address.addressLine1 || !address.city || !address.postalCode) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ADDRESS', message: 'Full shipping address with postal code is required.' }
      });
    }

    const userId = req.user ? (req.user._id ? req.user._id.toString() : req.user.id) : null;
    const email = (guestEmail || (req.user ? req.user.email : 'guest@example.com')).toLowerCase().trim();
    const orderNumber = `BH-${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 10)}`;

    let orderDoc = null;
    if (mongoose.connection.readyState === 1) {
      const resolvedItems = await Promise.all(items.map(resolveMongoLineItem));
      const { quote, appliedCouponDoc } = await computeAuthoritativeQuote({
        items: resolvedItems,
        couponCode,
        deliveryMethod,
        paymentMethod,
        userId,
        guestEmail: email
      });

      // Prevent overselling using atomic conditional decrement before creating order
      const decremented = [];
      try {
        for (const it of resolvedItems) {
          if (it.hasRealVariant) {
            const dec = await Variant.findOneAndUpdate(
              { _id: it.variantId, inventoryCount: { $gte: it.quantity } },
              { $inc: { inventoryCount: -it.quantity } },
              { new: true }
            );
            if (!dec) {
              throw new Error(`Insufficient stock for ${it.name} (${it.size})`);
            }
            decremented.push(it);
          }
        }

        orderDoc = await Order.create({
          orderNumber,
          userId: userId && mongoose.Types.ObjectId.isValid(userId) ? userId : null,
          guestEmail: email,
          items: resolvedItems.map(({ hasRealVariant, ...rest }) => rest),
          shippingAddress: {
            recipientName: address.recipientName,
            addressLine1: address.addressLine1,
            addressLine2: address.addressLine2 || '',
            city: address.city,
            state: address.state || 'Karnataka',
            postalCode: String(address.postalCode),
            country: address.country || 'India',
            phone: address.phone || ''
          },
          subtotal: quote.subtotalRupees,
          shippingFee: quote.shippingFeeRupees,
          codFee: quote.codFeeRupees,
          deliveryMethod,
          discount: quote.discountRupees,
          totalAmount: quote.finalPayableRupees,
          currency: 'INR',
          paymentMethod,
          paymentStatus: 'Pending',
          orderStatus: 'Placed',
          deliveryInstructions: deliveryInstructions || '',
          couponCode: quote.couponCode || ''
        });

        for (const it of decremented) {
          await InventoryMovement.create({
            variantId: it.variantId,
            productId: it.productId,
            changeQuantity: -it.quantity,
            type: 'OrderPlaced',
            referenceId: orderNumber,
            notes: `Reserved & deducted on order ${orderNumber}`
          }).catch(() => {});
        }

        if (appliedCouponDoc) {
          await Coupon.updateOne({ _id: appliedCouponDoc._id }, { $inc: { usedCount: 1 } }).catch(() => {});
        }

        // Create corresponding Payment record in MongoDB
        await Payment.create({
          orderId: orderDoc._id,
          orderNumber,
          userId: orderDoc.userId,
          customerEmail: email,
          paymentMethod,
          provider: String(paymentMethod).toLowerCase().includes('cod') ? 'cod' : 'razorpay',
          amount: quote.finalPayableRupees,
          status: 'Pending'
        }).catch(() => {});

        // Emit real Admin Notifications for new order & any stock alerts
        await createAdminNotification({
          type: 'new_order',
          title: `New order #${orderNumber}`,
          message: `${address.recipientName} placed an order for ₹${quote.finalPayableRupees}`,
          severity: 'info',
          resourceType: 'Order',
          resourceId: orderNumber,
          link: '/admin/orders'
        });

        const settingsDoc = await StoreSettings.findOne({}).lean();
        const lowThresh = settingsDoc?.lowStockThreshold ?? 5;
        for (const it of decremented) {
          const freshVar = await Variant.findById(it.variantId).lean();
          if (freshVar && freshVar.inventoryCount <= lowThresh) {
            await createAdminNotification({
              type: freshVar.inventoryCount <= 0 ? 'out_of_stock' : 'low_stock',
              title: freshVar.inventoryCount <= 0 ? `Out of stock: ${freshVar.sku}` : `Low stock: ${freshVar.sku}`,
              message: `${it.name} (${freshVar.size}) has ${freshVar.inventoryCount} units remaining`,
              severity: freshVar.inventoryCount <= 0 ? 'urgent' : 'warning',
              resourceType: 'Variant',
              resourceId: freshVar.sku,
              link: '/admin/inventory'
            });
          }
        }
      } catch (innerErr) {
        // Restore any decremented variant stock if order creation failed
        for (const it of decremented) {
          await Variant.updateOne(
            { _id: it.variantId },
            { $inc: { inventoryCount: it.quantity } }
          ).catch(() => {});
        }
        throw innerErr;
      }
    }

    let fallbackOrder = null;
    try {
      fallbackOrder = store.createOrder({
        userId,
        guestEmail: email,
        items,
        address,
        deliveryInstructions,
        couponCode,
        deliveryMethod,
        paymentMethod,
        orderNumber
      });
    } catch (e) {
      if (!orderDoc) throw e;
    }

    const guestHeader = req.headers['x-guest-token'] || req.headers['x-cart-token'] || 'guest_default_session';
    const cartId = req.user ? `user_${userId}` : `guest_${guestHeader}`;
    store.clearCart(cartId);

    if (mongoose.connection.readyState === 1) {
      await Cart.updateOne({ cartId }, { $set: { items: [], subtotal: 0, itemCount: 0 } }).catch(() => {});
    }

    res.status(201).json({
      success: true,
      data: orderDoc || fallbackOrder
    });
  } catch (err) {
    res.status(422).json({
      success: false,
      error: { code: 'ORDER_CREATION_FAILED', message: err.message }
    });
  }
};

function isAuthorizedForOrder(order, req, proofEmail = '') {
  if (!order) return false;
  if (req.user) {
    if (['admin', 'super_admin'].includes(req.user.role)) return true;
    const reqUid = req.user._id ? req.user._id.toString() : req.user.id;
    const ordUid = order.userId ? order.userId.toString() : null;
    if (ordUid && reqUid && ordUid === reqUid) return true;
    if (!ordUid && order.guestEmail && req.user.email && order.guestEmail.toLowerCase() === req.user.email.toLowerCase()) {
      return true;
    }
    return false;
  }
  const cleanProof = String(proofEmail || '').toLowerCase().trim();
  if (cleanProof && order.guestEmail && order.guestEmail.toLowerCase().trim() === cleanProof) {
    return true;
  }
  return false;
}

const getCustomerOrders = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Please sign in to view your order history.' }
      });
    }

    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    const email = req.user.email;

    if (mongoose.connection.readyState === 1 && (userId || email)) {
      const orList = [];
      if (userId && mongoose.Types.ObjectId.isValid(userId)) {
        orList.push({ userId: new mongoose.Types.ObjectId(userId) });
      }
      if (email) {
        orList.push({ guestEmail: email });
      }
      if (orList.length > 0) {
        const orders = await Order.find({ $or: orList }).sort({ createdAt: -1 }).lean();
        if (orders && orders.length > 0) {
          return res.json({
            success: true,
            data: orders
          });
        }
      }
    }

    const orders = store.getCustomerOrders(userId, email);
    res.json({
      success: true,
      data: orders
    });
  } catch (err) {
    next(err);
  }
};

const getOrderById = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const proofEmail = req.query?.email || req.headers['x-order-email'] || '';

    if (mongoose.connection.readyState === 1) {
      let order = null;
      if (mongoose.Types.ObjectId.isValid(orderId)) {
        order = await Order.findById(orderId).lean();
      }
      if (!order) {
        order = await Order.findOne({ orderNumber: orderId }).lean();
      }
      if (order) {
        if (!isAuthorizedForOrder(order, req, proofEmail)) {
          return res.status(req.user ? 403 : 401).json({
            success: false,
            error: {
              code: req.user ? 'FORBIDDEN' : 'UNAUTHORIZED',
              message: req.user
                ? 'You do not have permission to view this order.'
                : 'Authentication or matching order email is required to view this order.'
            }
          });
        }
        return res.json({
          success: true,
          data: order
        });
      }
    }

    const order = store.getOrderById(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Order not found.' }
      });
    }

    if (!isAuthorizedForOrder(order, req, proofEmail)) {
      return res.status(req.user ? 403 : 401).json({
        success: false,
        error: {
          code: req.user ? 'FORBIDDEN' : 'UNAUTHORIZED',
          message: req.user
            ? 'You do not have permission to view this order.'
            : 'Authentication or matching order email is required to view this order.'
        }
      });
    }

    res.json({
      success: true,
      data: order
    });
  } catch (err) {
    next(err);
  }
};

const cancelOrder = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const proofEmail = req.body?.email || req.query?.email || '';
    if (mongoose.connection.readyState === 1) {
      const order = mongoose.Types.ObjectId.isValid(orderId)
        ? await Order.findById(orderId)
        : await Order.findOne({ orderNumber: orderId });
      if (order) {
        if (!isAuthorizedForOrder(order, req, proofEmail)) {
          return res.status(req.user ? 403 : 401).json({
            success: false,
            error: {
              code: req.user ? 'FORBIDDEN' : 'UNAUTHORIZED',
              message: req.user
                ? 'You do not have permission to cancel this order.'
                : 'Authentication or matching order email is required to cancel this order.'
            }
          });
        }
        if (['Shipped', 'Delivered', 'Cancelled'].includes(order.orderStatus)) {
          return res.status(422).json({
            success: false,
            error: { code: 'CANNOT_CANCEL', message: `Order cannot be cancelled once ${order.orderStatus}.` }
          });
        }
        const dyn = await getDynamicSettings();
        const cancelWindowHours = Number(dyn.orderCancellationWindow ?? 24);
        if (cancelWindowHours > 0 && order.createdAt) {
          const elapsedHours = (Date.now() - new Date(order.createdAt).getTime()) / (1000 * 60 * 60);
          if (elapsedHours > cancelWindowHours) {
            return res.status(422).json({
              success: false,
              error: {
                code: 'CANCELLATION_WINDOW_EXPIRED',
                message: `Orders can only be cancelled within ${cancelWindowHours} hours of placement.`
              }
            });
          }
        }
        order.orderStatus = 'Cancelled';
        await order.save();
        await createAdminNotification({
          type: 'order_status',
          title: `Order #${order.orderNumber} cancelled by customer`,
          message: `Restocking items for ${order.shippingAddress?.recipientName || order.guestEmail || 'customer'}`,
          severity: 'warning',
          resourceType: 'Order',
          resourceId: order.orderNumber,
          link: `/admin/orders?search=${encodeURIComponent(order.orderNumber)}`,
          dedupeKey: `order_status:${order.orderNumber}:Cancelled`
        });
        for (const item of order.items || []) {
          if (item.variantId && mongoose.Types.ObjectId.isValid(item.variantId)) {
            await Variant.updateOne(
              { _id: item.variantId },
              { $inc: { inventoryCount: item.quantity } }
            ).catch(() => {});
          }
        }
        return res.json({ success: true, data: order });
      }
    }

    const order = store.getOrderById(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Order not found.' }
      });
    }

    const updated = store.updateOrderStatus(order._id, 'cancelled', {
      actor: req.user ? req.user.email : 'customer',
      actorRole: req.user ? req.user.role : 'customer',
      note: req.body.reason || 'Cancelled by customer'
    });

    res.json({
      success: true,
      data: updated
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  quoteCheckout,
  createOrder,
  getCustomerOrders,
  getOrderById,
  cancelOrder
};
