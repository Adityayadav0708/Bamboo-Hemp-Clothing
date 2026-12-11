const crypto = require('crypto');
const mongoose = require('mongoose');
const {
  Payment,
  Order,
  ReturnRequest,
  Variant,
  InventoryMovement,
  StoreSettings
} = require('../models');
const { recordAdminAudit, createAdminNotification } = require('../services/auditHelper');

function escapeRegex(str = '') {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getGatewayConfig() {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return {
    provider: 'razorpay',
    configured: Boolean(keyId && keySecret),
    webhookConfigured: Boolean(webhookSecret),
    isTestMode: keyId.startsWith('rzp_test_'),
    keyIdPreview: keyId ? `${keyId.slice(0, 8)}…` : ''
  };
}

async function findOrderByIdentifier(identifier) {
  if (!identifier) return null;
  const raw = String(identifier).trim();
  if (mongoose.Types.ObjectId.isValid(raw)) {
    const byId = await Order.findById(raw);
    if (byId) return byId;
  }
  return Order.findOne({ orderNumber: raw });
}

const getPublicPaymentConfig = (req, res) => {
  const cfg = getGatewayConfig();
  const publicKeyId = cfg.configured ? (process.env.RAZORPAY_KEY_ID || '').trim() : '';
  res.json({
    success: true,
    data: {
      provider: cfg.provider,
      configured: cfg.configured,
      isTestMode: cfg.isTestMode,
      keyId: publicKeyId
    }
  });
};

const VALID_RETURN_TRANSITIONS = {
  Requested: ['Approved', 'Rejected'],
  Approved: ['Pickup Scheduled', 'Returned', 'Rejected'],
  'Pickup Scheduled': ['Returned', 'Rejected'],
  Returned: ['Refund Processing', 'Refunded'],
  'Refund Processing': ['Refunded'],
  Rejected: [],
  Refunded: []
};

const getPaymentStatusConfig = (req, res) => {
  res.json({ success: true, data: getGatewayConfig() });
};

const getAdminPayments = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, data: [], gateway: getGatewayConfig() });
    }

    const { status, method, search } = req.query;
    const [payments, recentOrders] = await Promise.all([
      Payment.find({}).populate('orderId', 'orderNumber orderStatus paymentStatus guestEmail shippingAddress').sort('-createdAt').lean(),
      Order.find({}).select('orderNumber userId guestEmail shippingAddress paymentMethod paymentStatus totalAmount createdAt').sort('-createdAt').limit(200).lean()
    ]);

    const seenOrderIds = new Set(payments.map((p) => (p.orderId?._id || p.orderId || '').toString()));

    // Merge legacy orders that were created before Payment records existed so admin sees complete ledger
    const normalized = payments.map((p) => ({
      _id: p._id,
      orderId: p.orderId?._id || p.orderId,
      orderNumber: p.orderNumber || p.orderId?.orderNumber || '',
      customerName: p.orderId?.shippingAddress?.recipientName || 'Customer',
      customerEmail: p.customerEmail || p.orderId?.guestEmail || '',
      paymentMethod: p.paymentMethod,
      provider: p.provider || 'cod',
      amount: p.amount,
      refundedAmount: p.refundedAmount || 0,
      status: p.status,
      gatewayTransactionId: p.gatewayTransactionId || '',
      refundTransactionId: p.refundTransactionId || '',
      failureReason: p.failureReason || '',
      createdAt: p.createdAt,
      verifiedAt: p.verifiedAt,
      refundedAt: p.refundedAt,
      isDerivedFromOrder: false
    }));

    for (const o of recentOrders) {
      if (!seenOrderIds.has(o._id.toString())) {
        const mappedStatus =
          o.paymentStatus === 'Paid'
            ? 'Captured'
            : o.paymentStatus === 'Failed'
            ? 'Failed'
            : o.paymentStatus === 'Refunded'
            ? 'Refunded'
            : 'Pending';
        normalized.push({
          _id: `ord_pay_${o._id}`,
          orderId: o._id,
          orderNumber: o.orderNumber,
          customerName: o.shippingAddress?.recipientName || 'Customer',
          customerEmail: o.guestEmail || '',
          paymentMethod: o.paymentMethod || 'Cash on Delivery (COD)',
          provider: o.paymentMethod?.toLowerCase().includes('cod') ? 'cod' : 'gateway_pending',
          amount: o.totalAmount || 0,
          refundedAmount: mappedStatus === 'Refunded' ? o.totalAmount || 0 : 0,
          status: mappedStatus,
          gatewayTransactionId: '',
          refundTransactionId: '',
          failureReason: '',
          createdAt: o.createdAt,
          verifiedAt: null,
          refundedAt: null,
          isDerivedFromOrder: true
        });
      }
    }

    normalized.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    let filtered = normalized;
    if (status && status !== 'all') {
      filtered = filtered.filter((p) => (p.status || '').toLowerCase() === status.toLowerCase());
    }
    if (method && method !== 'all') {
      filtered = filtered.filter((p) =>
        (p.paymentMethod || '').toLowerCase().includes(method.toLowerCase())
      );
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(
        (p) =>
          (p.orderNumber || '').toLowerCase().includes(q) ||
          (p.customerName || '').toLowerCase().includes(q) ||
          (p.customerEmail || '').toLowerCase().includes(q) ||
          (p.gatewayTransactionId || '').toLowerCase().includes(q)
      );
    }

    const summary = {
      totalCaptured: normalized
        .filter((p) => p.status === 'Captured')
        .reduce((s, p) => s + Number(p.amount || 0), 0),
      totalPending: normalized
        .filter((p) => ['Pending', 'Created'].includes(p.status))
        .reduce((s, p) => s + Number(p.amount || 0), 0),
      totalRefunded: normalized.reduce((s, p) => s + Number(p.refundedAmount || 0), 0),
      failedCount: normalized.filter((p) => p.status === 'Failed').length
    };

    res.json({
      success: true,
      data: filtered,
      summary,
      gateway: getGatewayConfig()
    });
  } catch (err) {
    next(err);
  }
};

const createRazorpayOrder = async (req, res, next) => {
  try {
    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keyId || !keySecret) {
      return res.status(503).json({
        success: false,
        error: {
          code: 'GATEWAY_NOT_CONFIGURED',
          message: 'Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured on the backend yet.'
        },
        data: { gatewayConfigured: false }
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database connection required to initialize online payment.' }
      });
    }

    const { orderId } = req.body || {};
    if (!orderId) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'orderId is required.' }
      });
    }

    const order = await findOrderByIdentifier(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Order not found.' }
      });
    }
    if (order.paymentStatus === 'Paid') {
      return res.status(400).json({
        success: false,
        error: { code: 'ALREADY_PAID', message: 'This order has already been paid.' }
      });
    }
    if (order.orderStatus === 'Cancelled') {
      return res.status(400).json({
        success: false,
        error: { code: 'ORDER_CANCELLED', message: 'Cannot pay for a cancelled order.' }
      });
    }

    const amountPaise = Math.max(100, Math.round(Number(order.totalAmount || 0) * 100));
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: order.currency || 'INR',
        receipt: order.orderNumber,
        notes: {
          orderNumber: order.orderNumber,
          orderId: order._id.toString()
        }
      })
    });

    const rzpJson = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok || !rzpJson.id) {
      return res.status(502).json({
        success: false,
        error: {
          code: 'RAZORPAY_ORDER_FAILED',
          message: rzpJson?.error?.description || 'Failed to initialize payment order with Razorpay.'
        }
      });
    }

    await Payment.findOneAndUpdate(
      { orderId: order._id },
      {
        $set: {
          orderNumber: order.orderNumber,
          userId: order.userId || null,
          customerEmail: order.guestEmail || '',
          paymentMethod: order.paymentMethod,
          provider: 'razorpay',
          amount: order.totalAmount,
          currency: order.currency || 'INR',
          status: 'Created',
          gatewayResponse: { razorpayOrderId: rzpJson.id }
        }
      },
      { upsert: true }
    );

    return res.json({
      success: true,
      data: {
        gatewayConfigured: true,
        isTestMode: keyId.startsWith('rzp_test_'),
        keyId,
        razorpayOrderId: rzpJson.id,
        amountPaise: rzpJson.amount,
        currency: rzpJson.currency || 'INR',
        orderId: order._id.toString(),
        orderNumber: order.orderNumber
      }
    });
  } catch (err) {
    next(err);
  }
};

const verifyPaymentSignature = async (req, res, next) => {
  try {
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keySecret) {
      return res.status(503).json({
        success: false,
        error: {
          code: 'GATEWAY_NOT_CONFIGURED',
          message:
            'Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured on the backend. Server-side verification cannot run without gateway credentials.'
        }
      });
    }

    const { orderId, gatewayOrderId, gatewayPaymentId, signature } = req.body;
    if (!orderId || !gatewayOrderId || !gatewayPaymentId || !signature) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'BAD_REQUEST',
          message: 'orderId, gatewayOrderId, gatewayPaymentId, and signature are required.'
        }
      });
    }

    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(`${gatewayOrderId}|${gatewayPaymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(String(signature));
    const expBuf = Buffer.from(expected);
    const valid = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);

    if (!valid) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_SIGNATURE', message: 'Payment signature verification failed.' }
      });
    }

    const order = await findOrderByIdentifier(orderId);
    if (!order) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Order not found.' } });
    }

    order.paymentStatus = 'Paid';
    const settingsDoc = await StoreSettings.findOne({}).lean().catch(() => null);
    if (settingsDoc?.autoProcessOrders && order.orderStatus === 'Placed') {
      order.orderStatus = 'Processing';
    }
    await order.save();

    const payment = await Payment.findOneAndUpdate(
      { orderId: order._id },
      {
        $set: {
          orderNumber: order.orderNumber,
          status: 'Captured',
          gatewayTransactionId: gatewayPaymentId,
          verifiedAt: new Date(),
          provider: 'razorpay'
        }
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: { payment, orderNumber: order.orderNumber, paymentStatus: order.paymentStatus } });
  } catch (err) {
    next(err);
  }
};

const recordPaymentFailure = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, recorded: false });
    }

    const { orderId, gatewayOrderId = '', reason = 'Payment failed or cancelled by customer', code = '' } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'orderId is required.' } });
    }

    const order = await findOrderByIdentifier(orderId);
    if (!order) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Order not found.' } });
    }

    if (order.paymentStatus === 'Paid') {
      return res.json({ success: true, alreadyPaid: true });
    }

    order.paymentStatus = 'Failed';
    await order.save();

    const failureText = code ? `${code}: ${reason}` : String(reason);
    const payment = await Payment.findOneAndUpdate(
      { orderId: order._id },
      {
        $set: {
          orderNumber: order.orderNumber,
          status: 'Failed',
          failureReason: failureText,
          provider: 'razorpay',
          gatewayResponse: { gatewayOrderId, code, reason }
        }
      },
      { upsert: true, new: true }
    );

    await createAdminNotification({
      type: 'payment_failure',
      title: `Payment failed for #${order.orderNumber}`,
      message: failureText,
      severity: 'urgent',
      resourceType: 'Order',
      resourceId: order.orderNumber,
      link: '/admin/payments',
      dedupeKey: `payment_failure:${order.orderNumber}:${gatewayOrderId || 'checkout'}`
    });

    res.json({ success: true, data: payment });
  } catch (err) {
    next(err);
  }
};

const handlePaymentWebhook = async (req, res, next) => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return res.status(503).json({
        success: false,
        error: {
          code: 'WEBHOOK_NOT_CONFIGURED',
          message: 'RAZORPAY_WEBHOOK_SECRET is not configured.'
        }
      });
    }

    const signature = req.headers['x-razorpay-signature'];
    if (!signature) {
      return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Missing webhook signature.' } });
    }

    const payloadRaw = JSON.stringify(req.body || {});
    const expected = crypto.createHmac('sha256', webhookSecret).update(payloadRaw).digest('hex');
    const sigBuf = Buffer.from(String(signature));
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return res.status(401).json({ success: false, error: { code: 'INVALID_SIGNATURE', message: 'Invalid webhook signature.' } });
    }

    const event = req.body?.event;
    const entity = req.body?.payload?.payment?.entity;
    const gatewayPaymentId = entity?.id;
    const orderNumber = entity?.notes?.orderNumber;

    if (orderNumber) {
      const order = await Order.findOne({ orderNumber });
      if (order) {
        if (event === 'payment.captured') {
          order.paymentStatus = 'Paid';
          const settingsDoc = await StoreSettings.findOne({}).lean().catch(() => null);
          if (settingsDoc?.autoProcessOrders && order.orderStatus === 'Placed') {
            order.orderStatus = 'Processing';
          }
          await order.save();
          await Payment.findOneAndUpdate(
            { orderId: order._id },
            { $set: { status: 'Captured', gatewayTransactionId: gatewayPaymentId || '', verifiedAt: new Date() } },
            { upsert: true }
          );
        } else if (event === 'payment.failed') {
          order.paymentStatus = 'Failed';
          await order.save();
          await Payment.findOneAndUpdate(
            { orderId: order._id },
            { $set: { status: 'Failed', failureReason: entity?.error_description || 'Payment failed' } },
            { upsert: true }
          );
          await createAdminNotification({
            type: 'payment_failure',
            title: `Payment failed for #${order.orderNumber}`,
            message: entity?.error_description || 'Gateway reported payment failure',
            severity: 'urgent',
            resourceType: 'Order',
            resourceId: order.orderNumber,
            link: '/admin/payments',
            dedupeKey: `payment_failure:${order.orderNumber}:${gatewayPaymentId || 'err'}`
          });
        }
      }
    }

    res.json({ success: true, received: true });
  } catch (err) {
    next(err);
  }
};

// ── Returns & Refunds Management ──
const getAdminReturns = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, data: [], gateway: getGatewayConfig() });
    }

    const { status, search } = req.query;
    const filter = {};
    if (status && status !== 'all') filter.status = status;
    if (search && search.trim()) {
      const q = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ orderNumber: q }, { customerName: q }, { customerEmail: q }, { reason: q }];
    }

    const returns = await ReturnRequest.find(filter)
      .populate('orderId', 'orderNumber totalAmount paymentMethod paymentStatus orderStatus shippingAddress')
      .sort('-createdAt')
      .lean();

    res.json({ success: true, data: returns, gateway: getGatewayConfig() });
  } catch (err) {
    next(err);
  }
};

const updateReturnStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      status,
      adminNotes,
      pickupCourier,
      pickupDate,
      refundAmount,
      refundMethod,
      refundGatewayRef,
      restockOnReturn
    } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Invalid return ID.' } });
    }

    const ret = await ReturnRequest.findById(id);
    if (!ret) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Return request not found.' } });
    }

    if (status && status !== ret.status) {
      const allowed = VALID_RETURN_TRANSITIONS[ret.status] || [];
      if (!allowed.includes(status)) {
        return res.status(422).json({
          success: false,
          error: {
            code: 'INVALID_STATE_TRANSITION',
            message: `Cannot move return request from "${ret.status}" to "${status}".`
          }
        });
      }

      // Gateway safety rule for online gateway refunds
      if (status === 'Refunded') {
        const linkedPayment = await Payment.findOne({ orderId: ret.orderId }).lean();
        const isOnlineGateway = linkedPayment?.status === 'Captured' && Boolean(linkedPayment?.gatewayTransactionId);
        const methodChoice = refundMethod || ret.refundMethod;
        if (isOnlineGateway && methodChoice === 'gateway') {
          const gw = getGatewayConfig();
          if (!gw.configured) {
            return res.status(503).json({
              success: false,
              error: {
                code: 'GATEWAY_NOT_CONFIGURED',
                message:
                  'Cannot mark gateway refund completed without configured Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET), or select Manual Bank / Store Credit settlement with a transaction reference.'
              }
            });
          }
          if (!refundGatewayRef && !ret.refundGatewayRef) {
            return res.status(400).json({
              success: false,
              error: {
                code: 'REFUND_REFERENCE_REQUIRED',
                message: 'Provide the verified payment provider refund reference ID.'
              }
            });
          }
        }
      }

      const prevStatus = ret.status;
      ret.status = status;
      if (adminNotes !== undefined) ret.adminNotes = adminNotes;
      if (pickupCourier !== undefined) ret.pickupCourier = pickupCourier;
      if (pickupDate !== undefined) ret.pickupDate = pickupDate || null;
      if (refundAmount !== undefined) ret.refundAmount = Math.max(0, Number(refundAmount));
      if (refundMethod !== undefined) ret.refundMethod = refundMethod;
      if (refundGatewayRef !== undefined) ret.refundGatewayRef = refundGatewayRef;
      if (restockOnReturn !== undefined) ret.restockOnReturn = Boolean(restockOnReturn);

      if (status === 'Approved') {
        ret.refundStatus = 'Pending';
      } else if (status === 'Rejected') {
        ret.refundStatus = 'None';
      } else if (status === 'Refund Processing') {
        ret.refundStatus = 'Processing';
      } else if (status === 'Refunded') {
        ret.refundStatus = 'Completed';
        const settledAmt = ret.refundAmount || 0;
        const linkedOrder = await Order.findById(ret.orderId);
        if (linkedOrder) {
          linkedOrder.paymentStatus = 'Refunded';
          await linkedOrder.save();
          await Payment.findOneAndUpdate(
            { orderId: linkedOrder._id },
            {
              $set: {
                status:
                  settledAmt > 0 && settledAmt < linkedOrder.totalAmount
                    ? 'Partially Refunded'
                    : 'Refunded',
                refundedAmount: settledAmt || linkedOrder.totalAmount,
                refundTransactionId: ret.refundGatewayRef || 'MANUAL_REFUND',
                refundedAt: new Date()
              }
            }
          ).catch(() => {});
        }
      }

      // Auto-restock returned inventory once when physical goods reach 'Returned'
      if (status === 'Returned' && ret.restockOnReturn && !ret.restockedDone) {
        for (const item of ret.items || []) {
          if (item.variantId && mongoose.Types.ObjectId.isValid(item.variantId)) {
            await Variant.updateOne(
              { _id: item.variantId },
              { $inc: { inventoryCount: item.quantity } }
            ).catch(() => {});
            await InventoryMovement.create({
              variantId: item.variantId,
              productId: item.productId || item.variantId,
              changeQuantity: item.quantity,
              type: 'Restock',
              referenceId: ret.orderNumber,
              notes: `Restocked from customer return #${ret._id.toString().slice(-6)}`
            }).catch(() => {});
          }
        }
        ret.restockedDone = true;
      }

      ret.statusHistory.push({
        status,
        actorEmail: req.user?.email || 'admin',
        note: adminNotes || '',
        timestamp: new Date()
      });

      await ret.save();

      await recordAdminAudit({
        req,
        action: status === 'Refunded' ? 'return.refund_completed' : 'return.status_update',
        resourceType: 'ReturnRequest',
        resourceId: ret._id,
        before: { status: prevStatus },
        after: { status, refundAmount: ret.refundAmount, refundMethod: ret.refundMethod },
        summary: `Return for #${ret.orderNumber}: ${prevStatus} → ${status}`
      });
    } else {
      if (adminNotes !== undefined) ret.adminNotes = adminNotes;
      if (pickupCourier !== undefined) ret.pickupCourier = pickupCourier;
      if (pickupDate !== undefined) ret.pickupDate = pickupDate || null;
      await ret.save();
    }

    res.json({ success: true, data: ret });
  } catch (err) {
    next(err);
  }
};

const createCustomerReturn = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable.' }
      });
    }

    const { orderId } = req.params;
    const { reason, customerNotes, images } = req.body;
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Please provide a reason for your return request.' }
      });
    }

    const order = mongoose.Types.ObjectId.isValid(orderId)
      ? await Order.findById(orderId).lean()
      : await Order.findOne({ orderNumber: orderId }).lean();

    if (!order) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Order not found.' } });
    }

    const reqUserId = req.user?._id?.toString();
    const orderUserId = order.userId?.toString();
    const isAdminUser = ['admin', 'super_admin'].includes(req.user?.role);
    const ownsById = orderUserId && reqUserId && orderUserId === reqUserId;
    const ownsGuestByEmail =
      !orderUserId &&
      order.guestEmail &&
      req.user?.email &&
      order.guestEmail.toLowerCase() === req.user.email.toLowerCase();

    if (!isAdminUser && !ownsById && !ownsGuestByEmail) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Not authorized for this order.' } });
    }

    if (order.orderStatus !== 'Delivered') {
      return res.status(422).json({
        success: false,
        error: { code: 'NOT_ELIGIBLE', message: 'Returns can only be requested for delivered orders.' }
      });
    }

    const existingOpen = await ReturnRequest.findOne({
      orderId: order._id,
      status: { $nin: ['Rejected', 'Refunded'] }
    }).lean();
    if (existingOpen) {
      return res.status(409).json({
        success: false,
        error: { code: 'RETURN_EXISTS', message: 'An active return request already exists for this order.' }
      });
    }

    const ret = await ReturnRequest.create({
      orderId: order._id,
      orderNumber: order.orderNumber,
      userId: order.userId || req.user?._id || null,
      customerName: order.shippingAddress?.recipientName || req.user?.fullName || 'Customer',
      customerEmail: order.guestEmail || req.user?.email || '',
      items: (order.items || []).map((it) => ({
        productId: it.productId,
        variantId: it.variantId,
        name: it.name,
        size: it.size,
        color: it.color,
        quantity: it.quantity,
        price: it.price
      })),
      reason: String(reason).trim(),
      customerNotes: customerNotes ? String(customerNotes).trim() : '',
      images: Array.isArray(images) ? images : [],
      refundAmount: order.totalAmount || 0,
      statusHistory: [
        { status: 'Requested', actorEmail: req.user?.email || order.guestEmail || 'customer', note: reason }
      ]
    });

    await createAdminNotification({
      type: 'return_request',
      title: `Return requested for #${order.orderNumber}`,
      message: `${ret.customerName}: ${ret.reason}`,
      severity: 'warning',
      resourceType: 'ReturnRequest',
      resourceId: order.orderNumber,
      link: '/admin/returns'
    });

    res.status(201).json({ success: true, data: ret });
  } catch (err) {
    next(err);
  }
};

const getCustomerReturns = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, data: [] });
    }
    const orList = [];
    if (req.user?._id && mongoose.Types.ObjectId.isValid(req.user._id)) {
      orList.push({ userId: req.user._id });
    }
    if (req.user?.email) {
      orList.push({ customerEmail: req.user.email });
    }
    const returns = orList.length
      ? await ReturnRequest.find({ $or: orList }).sort('-createdAt').lean()
      : [];
    res.json({ success: true, data: returns });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPaymentStatusConfig,
  getPublicPaymentConfig,
  getAdminPayments,
  createRazorpayOrder,
  verifyPaymentSignature,
  recordPaymentFailure,
  handlePaymentWebhook,
  getAdminReturns,
  updateReturnStatus,
  createCustomerReturn,
  getCustomerReturns
};
