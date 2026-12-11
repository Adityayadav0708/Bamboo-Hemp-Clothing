const mongoose = require('mongoose');
const {
  Order,
  Product,
  Variant,
  User,
  Category,
  InventoryMovement,
  StoreSettings
} = require('../models');

function resolveDateRange(range = '30d', dateFrom = '', dateTo = '') {
  const now = new Date();
  let start = null;
  let end = new Date(now);
  end.setHours(23, 59, 59, 999);

  if (range === 'today') {
    start = new Date(now);
    start.setHours(0, 0, 0, 0);
  } else if (range === '7d') {
    start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    start.setHours(0, 0, 0, 0);
  } else if (range === '30d') {
    start = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    start.setHours(0, 0, 0, 0);
  } else if (range === '3m') {
    start = new Date(now);
    start.setMonth(start.getMonth() - 3);
    start.setHours(0, 0, 0, 0);
  } else if (range === '1y') {
    start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
  } else if (range === 'custom') {
    if (dateFrom) start = new Date(`${dateFrom}T00:00:00.000Z`);
    if (dateTo) end = new Date(`${dateTo}T23:59:59.999Z`);
  }

  return { start, end };
}

function getDateFormatForGranularity(granularity = 'daily') {
  if (granularity === 'weekly') return '%Y-W%V';
  if (granularity === 'monthly') return '%Y-%m';
  if (granularity === 'yearly') return '%Y';
  return '%Y-%m-%d';
}

const getSalesAnalytics = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({
        success: true,
        data: {
          kpis: {
            totalRevenue: 0,
            totalOrders: 0,
            totalCustomers: 0,
            averageOrderValue: 0,
            pendingOrders: 0,
            deliveredOrders: 0,
            cancelledOrders: 0,
            lowStockCount: 0,
            outOfStockCount: 0
          },
          revenueSeries: [],
          statusDistribution: [],
          paymentMethodDistribution: [],
          topProducts: [],
          leastProducts: [],
          categoryBreakdown: [],
          fabricPerformance: [],
          customerAnalytics: {
            totalCustomers: 0,
            newCustomersInPeriod: 0,
            returningBuyers: 0,
            repeatRatePercent: 0,
            averageCustomerSpend: 0,
            growthSeries: []
          }
        }
      });
    }

    const { range = '30d', granularity = 'daily', dateFrom = '', dateTo = '' } = req.query;
    const { start, end } = resolveDateRange(range, dateFrom, dateTo);
    const dateFmt = getDateFormatForGranularity(granularity);

    const settingsDoc = await StoreSettings.findOne({}).lean();
    const lowStockThreshold = settingsDoc?.lowStockThreshold ?? 5;

    const orderDateMatch = {};
    if (start) orderDateMatch.createdAt = { $gte: start, $lte: end };

    const [
      allOrdersInPeriod,
      revenueSeries,
      statusDistribution,
      paymentMethodDistribution,
      totalCustomers,
      newCustomersInPeriod,
      customerOrderStats,
      customerGrowth,
      activeProducts,
      variants,
      categories
    ] = await Promise.all([
      Order.find(orderDateMatch).lean(),
      Order.aggregate([
        { $match: { ...orderDateMatch, orderStatus: { $ne: 'Cancelled' } } },
        {
          $group: {
            _id: { $dateToString: { format: dateFmt, date: '$createdAt', timezone: 'Asia/Kolkata' } },
            revenue: { $sum: '$totalAmount' },
            orders: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ]),
      Order.aggregate([
        { $match: orderDateMatch },
        { $group: { _id: '$orderStatus', count: { $sum: 1 }, revenue: { $sum: '$totalAmount' } } },
        { $sort: { count: -1 } }
      ]),
      Order.aggregate([
        { $match: { ...orderDateMatch, orderStatus: { $ne: 'Cancelled' } } },
        { $group: { _id: '$paymentMethod', count: { $sum: 1 }, revenue: { $sum: '$totalAmount' } } },
        { $sort: { revenue: -1 } }
      ]),
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({
        role: 'customer',
        ...(start ? { createdAt: { $gte: start, $lte: end } } : {})
      }),
      Order.aggregate([
        { $match: { userId: { $ne: null }, orderStatus: { $ne: 'Cancelled' } } },
        { $group: { _id: '$userId', count: { $sum: 1 }, spend: { $sum: '$totalAmount' } } }
      ]),
      User.aggregate([
        {
          $match: {
            role: 'customer',
            ...(start ? { createdAt: { $gte: start, $lte: end } } : {})
          }
        },
        {
          $group: {
            _id: { $dateToString: { format: dateFmt, date: '$createdAt', timezone: 'Asia/Kolkata' } },
            signups: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ]),
      Product.find({ status: 'active' }).populate('categoryIds').lean(),
      Variant.find({ isActive: true }).lean(),
      Category.find({}).lean()
    ]);

    const nonCancelled = allOrdersInPeriod.filter((o) => o.orderStatus !== 'Cancelled');
    const totalRevenue = nonCancelled.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const totalOrders = allOrdersInPeriod.length;
    const deliveredOrders = allOrdersInPeriod.filter((o) => o.orderStatus === 'Delivered').length;
    const cancelledOrders = allOrdersInPeriod.filter((o) => o.orderStatus === 'Cancelled').length;
    const pendingOrders = allOrdersInPeriod.filter(
      (o) => !['Delivered', 'Cancelled'].includes(o.orderStatus)
    ).length;
    const averageOrderValue =
      nonCancelled.length > 0 ? Math.round(totalRevenue / nonCancelled.length) : 0;

    const lowStockCount = variants.filter(
      (v) => (v.inventoryCount ?? 0) > 0 && (v.inventoryCount ?? 0) <= lowStockThreshold
    ).length;
    const outOfStockCount = variants.filter((v) => (v.inventoryCount ?? 0) <= 0).length;

    // Map product lookup for category & fabric aggregations
    const prodMap = new Map(activeProducts.map((p) => [p._id.toString(), p]));
    const catNameMap = new Map(categories.map((c) => [c._id.toString(), c.name]));

    const productSales = new Map();
    for (const p of activeProducts) {
      productSales.set(p._id.toString(), {
        productId: p._id.toString(),
        name: p.name,
        slug: p.slug,
        fabricType: p.fabricType || 'bamboo',
        units: 0,
        revenue: 0
      });
    }

    const catStats = new Map();
    const fabricStats = new Map();

    for (const ord of nonCancelled) {
      for (const item of ord.items || []) {
        const pid = item.productId ? item.productId.toString() : '';
        const prod = prodMap.get(pid);
        const qty = Number(item.quantity || 1);
        const rev = Number(item.subtotal || item.price * qty || 0);

        if (pid) {
          const entry = productSales.get(pid) || {
            productId: pid,
            name: item.name || 'Product',
            slug: item.slug || '',
            fabricType: prod?.fabricType || 'bamboo',
            units: 0,
            revenue: 0
          };
          entry.units += qty;
          entry.revenue += rev;
          productSales.set(pid, entry);
        }

        const catRef = prod?.categoryIds?.[0];
        const catLabel =
          (typeof catRef === 'object' ? catRef?.name : catNameMap.get(String(catRef))) || 'Uncategorized';
        const cEntry = catStats.get(catLabel) || { category: catLabel, units: 0, revenue: 0 };
        cEntry.units += qty;
        cEntry.revenue += rev;
        catStats.set(catLabel, cEntry);

        const fabLabel = prod?.fabricType || 'bamboo';
        const fEntry = fabricStats.get(fabLabel) || { fabric: fabLabel, units: 0, revenue: 0 };
        fEntry.units += qty;
        fEntry.revenue += rev;
        fabricStats.set(fabLabel, fEntry);
      }
    }

    const sortedByRevenue = Array.from(productSales.values()).sort(
      (a, b) => b.revenue - a.revenue || b.units - a.units
    );
    const topProducts = sortedByRevenue.filter((p) => p.units > 0).slice(0, 5);
    const leastProducts = [...sortedByRevenue].reverse().slice(0, 5);

    const returningBuyers = customerOrderStats.filter((c) => c.count > 1).length;
    const totalBuyerSpend = customerOrderStats.reduce((sum, c) => sum + (c.spend || 0), 0);
    const averageCustomerSpend =
      customerOrderStats.length > 0 ? Math.round(totalBuyerSpend / customerOrderStats.length) : 0;
    const repeatRatePercent =
      customerOrderStats.length > 0
        ? Math.round((returningBuyers / customerOrderStats.length) * 100)
        : 0;

    res.json({
      success: true,
      data: {
        range,
        granularity,
        kpis: {
          totalRevenue: Math.round(totalRevenue),
          totalOrders,
          totalCustomers,
          averageOrderValue,
          pendingOrders,
          deliveredOrders,
          cancelledOrders,
          lowStockCount,
          outOfStockCount,
          lowStockThreshold
        },
        revenueSeries: revenueSeries.map((r) => ({
          period: r._id,
          revenue: Math.round(r.revenue),
          orders: r.orders
        })),
        statusDistribution: statusDistribution.map((s) => ({
          status: s._id || 'Unknown',
          count: s.count,
          revenue: Math.round(s.revenue)
        })),
        paymentMethodDistribution: paymentMethodDistribution.map((p) => ({
          method: p._id || 'Other',
          count: p.count,
          revenue: Math.round(p.revenue)
        })),
        topProducts,
        leastProducts,
        categoryBreakdown: Array.from(catStats.values()).sort((a, b) => b.revenue - a.revenue),
        fabricPerformance: Array.from(fabricStats.values()).sort((a, b) => b.revenue - a.revenue),
        customerAnalytics: {
          totalCustomers,
          newCustomersInPeriod,
          activeBuyers: customerOrderStats.length,
          returningBuyers,
          repeatRatePercent,
          averageCustomerSpend,
          growthSeries: customerGrowth.map((g) => ({ period: g._id, signups: g.signups }))
        }
      }
    });
  } catch (err) {
    next(err);
  }
};

const getInventoryAnalytics = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({
        success: true,
        data: { summary: {}, fastMoving: [], slowMoving: [], movements: [] }
      });
    }

    const limit = Math.min(200, Math.max(20, parseInt(req.query.movementLimit || '100', 10)));
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [settingsDoc, variants, movements, recentOrders] = await Promise.all([
      StoreSettings.findOne({}).lean(),
      Variant.find({})
        .populate({
          path: 'productId',
          select: 'name slug categoryIds fabricType status',
          populate: { path: 'categoryIds', select: 'name slug' }
        })
        .lean(),
      InventoryMovement.find({})
        .populate('variantId', 'sku size color')
        .populate('productId', 'name slug')
        .sort('-createdAt')
        .limit(limit)
        .lean(),
      Order.find({ createdAt: { $gte: thirtyDaysAgo }, orderStatus: { $ne: 'Cancelled' } })
        .select('items')
        .lean()
    ]);

    const threshold = settingsDoc?.lowStockThreshold ?? 5;

    const unitsSoldMap = new Map();
    for (const ord of recentOrders) {
      for (const item of ord.items || []) {
        const vid = item.variantId ? item.variantId.toString() : '';
        if (vid) {
          unitsSoldMap.set(vid, (unitsSoldMap.get(vid) || 0) + Number(item.quantity || 1));
        }
      }
    }

    let totalUnits = 0;
    let totalValuation = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    const enrichedSkus = variants.map((v) => {
      const qty = v.inventoryCount ?? 0;
      const price = Number(v.price || 0);
      totalUnits += qty;
      totalValuation += qty * price;
      if (qty <= 0) outOfStockCount++;
      else if (qty <= threshold) lowStockCount++;

      const sold30d = unitsSoldMap.get(v._id.toString()) || 0;
      return {
        variantId: v._id,
        sku: v.sku,
        productName: v.productId?.name || 'Product',
        category: v.productId?.categoryIds?.[0]?.name || 'Apparel',
        size: v.size,
        color: v.color?.name || 'Natural',
        stockQuantity: qty,
        price,
        valuation: Math.round(qty * price),
        unitsSold30d: sold30d
      };
    });

    const fastMoving = [...enrichedSkus]
      .filter((s) => s.unitsSold30d > 0)
      .sort((a, b) => b.unitsSold30d - a.unitsSold30d)
      .slice(0, 8);

    const slowMoving = [...enrichedSkus]
      .filter((s) => s.stockQuantity > 0)
      .sort((a, b) => a.unitsSold30d - b.unitsSold30d || b.stockQuantity - a.stockQuantity)
      .slice(0, 8);

    res.json({
      success: true,
      data: {
        summary: {
          totalSkus: variants.length,
          totalUnits,
          totalValuation: Math.round(totalValuation),
          lowStockCount,
          outOfStockCount,
          lowStockThreshold: threshold
        },
        fastMoving,
        slowMoving,
        movements: movements.map((m) => ({
          _id: m._id,
          sku: m.variantId?.sku || 'SKU',
          size: m.variantId?.size || '',
          color: m.variantId?.color?.name || '',
          productName: m.productId?.name || 'Product',
          changeQuantity: m.changeQuantity,
          type: m.type,
          referenceId: m.referenceId,
          notes: m.notes,
          createdAt: m.createdAt
        }))
      }
    });
  } catch (err) {
    next(err);
  }
};

const getTaxReport = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({
        success: true,
        data: {
          summary: {
            orderCount: 0,
            totalRevenue: 0,
            totalTaxableValue: 0,
            totalGstCollected: 0,
            cgstTotal: 0,
            sgstTotal: 0,
            totalDiscounts: 0,
            totalShipping: 0,
            gstPercent: 5,
            taxIncluded: true,
            gstin: '',
            invoicePrefix: 'TRV-INV'
          },
          orders: []
        }
      });
    }

    const { range = '30d', dateFrom = '', dateTo = '' } = req.query;
    const { start, end } = resolveDateRange(range, dateFrom, dateTo);
    const matchFilter = { orderStatus: { $ne: 'Cancelled' } };
    if (start) {
      matchFilter.createdAt = { $gte: start, $lte: end };
    }

    const [settingsDoc, orders] = await Promise.all([
      StoreSettings.findOne({}).lean(),
      Order.find(matchFilter)
        .select('orderNumber createdAt shippingAddress guestEmail subtotal discount shippingFee codFee totalAmount paymentMethod paymentStatus orderStatus')
        .sort('-createdAt')
        .limit(500)
        .lean()
    ]);

    const gstPercent = Number(settingsDoc?.gstPercent ?? 5);
    const taxIncluded = settingsDoc?.taxIncluded !== false;
    const gstin = settingsDoc?.gstin || '';
    const invoicePrefix = settingsDoc?.invoicePrefix || 'TRV-INV';

    let totalRevenue = 0;
    let totalTaxableValue = 0;
    let totalGstCollected = 0;
    let totalDiscounts = 0;
    let totalShipping = 0;

    const rows = orders.map((o) => {
      const subtotal = Number(o.subtotal || 0);
      const discount = Number(o.discount || 0);
      const shippingFee = Number(o.shippingFee || 0);
      const codFee = Number(o.codFee || 0);
      const grossTotal = Number(o.totalAmount || 0);
      const base = Math.max(0, subtotal - discount);

      let gstAmount = 0;
      let taxableValue = base;
      if (gstPercent > 0 && base > 0) {
        if (taxIncluded) {
          gstAmount = Math.round(((base * gstPercent) / (100 + gstPercent)) * 100) / 100;
          taxableValue = Math.round((base - gstAmount) * 100) / 100;
        } else {
          gstAmount = Math.round(((base * gstPercent) / 100) * 100) / 100;
          taxableValue = Math.round(base * 100) / 100;
        }
      }
      const halfGst = Math.round((gstAmount / 2) * 100) / 100;

      totalRevenue += grossTotal;
      totalTaxableValue += taxableValue;
      totalGstCollected += gstAmount;
      totalDiscounts += discount;
      totalShipping += shippingFee;

      return {
        _id: o._id,
        orderNumber: o.orderNumber,
        invoiceNumber: `${invoicePrefix}-${o.orderNumber}`,
        date: o.createdAt,
        customerName: o.shippingAddress?.recipientName || 'Customer',
        state: o.shippingAddress?.state || '',
        subtotal,
        discount,
        taxableValue,
        gstPercent,
        cgst: halfGst,
        sgst: halfGst,
        gstAmount,
        shippingFee,
        codFee,
        grossTotal,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        orderStatus: o.orderStatus
      };
    });

    const round2 = (n) => Math.round(n * 100) / 100;
    const totalHalfGst = round2(totalGstCollected / 2);

    res.json({
      success: true,
      data: {
        summary: {
          orderCount: rows.length,
          totalRevenue: round2(totalRevenue),
          totalTaxableValue: round2(totalTaxableValue),
          totalGstCollected: round2(totalGstCollected),
          cgstTotal: totalHalfGst,
          sgstTotal: totalHalfGst,
          totalDiscounts: round2(totalDiscounts),
          totalShipping: round2(totalShipping),
          gstPercent,
          taxIncluded,
          gstin,
          invoicePrefix
        },
        orders: rows
      }
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getSalesAnalytics,
  getInventoryAnalytics,
  getTaxReport
};
