const mongoose = require('mongoose');
const { Coupon, AuditLog, Order } = require('../models');
const store = require('../services/storeService');

const DEFAULT_COUPONS = [
  {
    code: 'WELCOME10',
    type: 'percent',
    value: 10,
    minCartValue: 999,
    maxDiscount: 0,
    description: '10% off on orders of ₹999 or more for new customers',
    isActive: true
  },
  {
    code: 'BAMBOO10',
    type: 'percent',
    value: 10,
    minCartValue: 999,
    maxDiscount: 0,
    description: '10% off on Bamboo & Hemp essentials (min ₹999)',
    isActive: true
  },
  {
    code: 'HEMP20',
    type: 'percent',
    value: 20,
    minCartValue: 1999,
    maxDiscount: 0,
    description: '20% off on orders above ₹1,999',
    isActive: true
  }
];

async function ensureDefaultCouponsSeeded() {
  if (mongoose.connection.readyState !== 1) return;
  const count = await Coupon.countDocuments();
  if (count === 0) {
    await Coupon.insertMany(DEFAULT_COUPONS).catch(() => {});
  }
}

async function recordCouponAudit({ req, action, resourceId, before, after, summary }) {
  const actorEmail = req.user?.email || 'admin';
  const actorRole = req.user?.role || 'admin';

  store.auditLogs.unshift({
    _id: `aud_${Date.now()}`,
    actorRole,
    actorEmail,
    action,
    resourceType: 'Coupon',
    resourceId: String(resourceId || ''),
    before: before || {},
    after: after || {},
    summary: summary || `${action} by ${actorEmail}`,
    createdAt: new Date()
  });
  store.persist();

  if (mongoose.connection.readyState === 1) {
    await AuditLog.create({
      actor: {
        userId: req.user && mongoose.Types.ObjectId.isValid(req.user._id) ? req.user._id : undefined,
        email: actorEmail,
        role: actorRole
      },
      action,
      entityType: 'Coupon',
      entityId: String(resourceId || ''),
      details: { before: before || {}, after: after || {}, summary: summary || `${action} by ${actorEmail}` }
    }).catch(() => {});
  }
}

function evaluateCouponRules(coupon, cartValue) {
  const now = new Date();
  if (!coupon || !coupon.isActive) {
    return { valid: false, code: 'INVALID_COUPON', message: 'Invalid or inactive coupon code.' };
  }
  if (coupon.startDate && now < new Date(coupon.startDate)) {
    return { valid: false, code: 'COUPON_NOT_STARTED', message: 'This coupon is not yet active.' };
  }
  if (coupon.endDate && now > new Date(coupon.endDate)) {
    return { valid: false, code: 'COUPON_EXPIRED', message: 'This coupon has expired.' };
  }
  if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, code: 'USAGE_LIMIT_REACHED', message: 'This coupon has reached its usage limit.' };
  }
  if (coupon.minCartValue > 0 && cartValue < coupon.minCartValue) {
    return {
      valid: false,
      code: 'MIN_CART_NOT_MET',
      message: `Minimum cart value of ₹${coupon.minCartValue} required for ${coupon.code}.`
    };
  }

  let discountAmount = 0;
  if (coupon.type === 'percent') {
    discountAmount = Math.round((cartValue * coupon.value) / 100);
    if (coupon.maxDiscount > 0) {
      discountAmount = Math.min(discountAmount, coupon.maxDiscount);
    }
  } else {
    discountAmount = Number(coupon.value || 0);
  }
  discountAmount = Math.max(0, Math.min(discountAmount, cartValue));

  return {
    valid: true,
    discountAmount,
    coupon
  };
}

const getCoupons = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      const list = Object.entries(store.settings.supportedCoupons || {}).map(([code, c]) => ({
        _id: code,
        code,
        type: 'percent',
        value: c.discountPercent,
        minCartValue: c.minCartPaise ? c.minCartPaise / 100 : 0,
        usedCount: 0,
        usageLimit: 0,
        perCustomerLimit: 1,
        isActive: true
      }));
      return res.json({ success: true, data: list });
    }

    await ensureDefaultCouponsSeeded();
    const coupons = await Coupon.find({}).sort('-createdAt').lean();
    res.json({ success: true, data: coupons });
  } catch (err) {
    next(err);
  }
};

const createCoupon = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, error: { code: 'DB_UNAVAILABLE', message: 'Database connection required to create coupons.' } });
    }

    const {
      code, type, value, description, minCartValue, maxDiscount,
      startDate, endDate, usageLimit, perCustomerLimit, isActive
    } = req.body;

    if (!code || !type || value === undefined || Number(value) <= 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Coupon code, discount type, and positive value are required.' }
      });
    }
    if (type === 'percent' && Number(value) > 100) {
      return res.status(422).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Percentage discount cannot exceed 100%.' }
      });
    }

    const normalizedCode = code.toUpperCase().trim();
    const existing = await Coupon.findOne({ code: normalizedCode });
    if (existing) {
      return res.status(409).json({ success: false, error: { code: 'CONFLICT', message: 'Coupon code already exists.' } });
    }

    const coupon = await Coupon.create({
      code: normalizedCode,
      type,
      value: Number(value),
      description: description || '',
      minCartValue: Number(minCartValue || 0),
      maxDiscount: Number(maxDiscount || 0),
      startDate: startDate || null,
      endDate: endDate || null,
      usageLimit: Number(usageLimit || 0),
      perCustomerLimit: Number(perCustomerLimit || 1),
      isActive: isActive !== false,
      createdBy: req.user && mongoose.Types.ObjectId.isValid(req.user._id) ? req.user._id : null
    });

    await recordCouponAudit({
      req,
      action: 'coupon.create',
      resourceId: coupon.code,
      before: {},
      after: { code: coupon.code, type: coupon.type, value: coupon.value },
      summary: `Created coupon ${coupon.code} (${coupon.type === 'percent' ? coupon.value + '%' : '₹' + coupon.value} off)`
    });

    res.status(201).json({ success: true, data: coupon });
  } catch (err) {
    next(err);
  }
};

const updateCoupon = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Invalid coupon ID.' } });
    }

    const coupon = await Coupon.findById(id);
    if (!coupon) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Coupon not found.' } });
    }

    const before = { type: coupon.type, value: coupon.value, isActive: coupon.isActive, minCartValue: coupon.minCartValue };
    const allowedUpdates = [
      'type', 'value', 'description', 'minCartValue', 'maxDiscount',
      'startDate', 'endDate', 'usageLimit', 'perCustomerLimit', 'isActive'
    ];
    for (const field of allowedUpdates) {
      if (req.body[field] !== undefined) {
        coupon[field] = req.body[field];
      }
    }
    if (coupon.type === 'percent' && Number(coupon.value) > 100) {
      return res.status(422).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Percentage discount cannot exceed 100%.' }
      });
    }

    await coupon.save();

    await recordCouponAudit({
      req,
      action: 'coupon.update',
      resourceId: coupon.code,
      before,
      after: { type: coupon.type, value: coupon.value, isActive: coupon.isActive, minCartValue: coupon.minCartValue },
      summary: `Updated coupon ${coupon.code}`
    });

    res.json({ success: true, data: coupon });
  } catch (err) {
    next(err);
  }
};

const deleteCoupon = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Invalid coupon ID.' } });
    }

    const coupon = await Coupon.findByIdAndUpdate(id, { isActive: false }, { new: true });
    if (!coupon) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Coupon not found.' } });
    }

    await recordCouponAudit({
      req,
      action: 'coupon.deactivate',
      resourceId: coupon.code,
      before: { isActive: true },
      after: { isActive: false },
      summary: `Deactivated coupon ${coupon.code}`
    });

    res.json({ success: true, data: coupon, message: 'Coupon deactivated (soft-deleted).' });
  } catch (err) {
    next(err);
  }
};

const validateCoupon = async (req, res, next) => {
  try {
    const { code, cartTotal, email } = req.body;
    if (!code) {
      return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Coupon code is required.' } });
    }

    const normalized = code.toUpperCase().trim();
    const cartValue = Number(cartTotal || 0);

    if (mongoose.connection.readyState === 1) {
      await ensureDefaultCouponsSeeded();
      const coupon = await Coupon.findOne({ code: normalized }).lean();
      if (!coupon) {
        return res.status(404).json({
          success: false,
          error: { code: 'INVALID_COUPON', message: 'Invalid or expired coupon code.' }
        });
      }

      // Check per-customer usage limit if authenticated or email provided
      const customerEmail = email || req.user?.email;
      const userId = req.user?._id;
      if (coupon.perCustomerLimit > 0 && (customerEmail || (userId && mongoose.Types.ObjectId.isValid(userId)))) {
        const custOr = [];
        if (userId && mongoose.Types.ObjectId.isValid(userId)) custOr.push({ userId });
        if (customerEmail) custOr.push({ guestEmail: customerEmail.toLowerCase().trim() });
        const custUsed = await Order.countDocuments({
          couponCode: normalized,
          orderStatus: { $ne: 'Cancelled' },
          $or: custOr
        });
        if (custUsed >= coupon.perCustomerLimit) {
          return res.status(400).json({
            success: false,
            error: {
              code: 'CUSTOMER_LIMIT_REACHED',
              message: `You have already used coupon ${normalized} the maximum allowed times.`
            }
          });
        }
      }

      const evaluation = evaluateCouponRules(coupon, cartValue);
      if (!evaluation.valid) {
        return res.status(evaluation.code === 'INVALID_COUPON' ? 404 : 400).json({
          success: false,
          error: { code: evaluation.code, message: evaluation.message }
        });
      }

      return res.json({
        success: true,
        data: {
          code: coupon.code,
          type: coupon.type,
          value: coupon.value,
          discountAmount: evaluation.discountAmount,
          description: coupon.description
        }
      });
    }

    // Fallback to storeService
    const fallback = store.settings.supportedCoupons?.[normalized];
    if (!fallback) {
      return res.status(404).json({ success: false, error: { code: 'INVALID_COUPON', message: 'Invalid coupon code.' } });
    }
    const minVal = fallback.minCartPaise ? fallback.minCartPaise / 100 : 0;
    if (cartValue < minVal) {
      return res.status(400).json({
        success: false,
        error: { code: 'MIN_CART_NOT_MET', message: `Minimum cart value of ₹${minVal} required for ${normalized}.` }
      });
    }
    const discountAmount = Math.round((cartValue * fallback.discountPercent) / 100);
    res.json({
      success: true,
      data: {
        code: normalized,
        type: 'percent',
        value: fallback.discountPercent,
        discountAmount,
        description: `${fallback.discountPercent}% off`
      }
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
  validateCoupon,
  evaluateCouponRules,
  ensureDefaultCouponsSeeded
};
