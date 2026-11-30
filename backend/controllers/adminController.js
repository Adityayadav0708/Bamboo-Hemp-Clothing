const mongoose = require('mongoose');
const {
  Product,
  Variant,
  Category,
  Order,
  User,
  AuditLog,
  InventoryMovement,
  StoreSettings
} = require('../models');
const store = require('../services/storeService');
const {
  isCloudinaryConfigured,
  getCloudinaryPublicStatus,
  uploadBufferToCloudinary,
  deleteFromCloudinary
} = require('../config/cloudinary');

const { createAdminNotification } = require('../services/auditHelper');

function escapeRegex(str = '') {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toSlug(val = '') {
  return val
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function normalizeOrderedImages(rawImages = [], primaryIndex = undefined, fallbackName = 'Product') {
  const cleaned = rawImages
    .filter((img) => img && (typeof img === 'string' ? img.trim() : img.url?.trim()))
    .map((img, idx) => ({
      url: (typeof img === 'string' ? img : img.url).trim(),
      publicId: typeof img === 'object' ? (img.publicId || '') : '',
      altText:
        typeof img === 'object'
          ? img.altText || `${fallbackName} image ${idx + 1}`
          : `${fallbackName} image ${idx + 1}`,
      isPrimary: typeof img === 'object' ? Boolean(img.isPrimary) : false,
      sortOrder: typeof img === 'object' && img.sortOrder !== undefined ? Number(img.sortOrder) : idx
    }));

  if (
    primaryIndex !== undefined &&
    primaryIndex !== null &&
    Number.isInteger(Number(primaryIndex))
  ) {
    const targetIdx = Number(primaryIndex);
    if (targetIdx > 0 && targetIdx < cleaned.length) {
      const [picked] = cleaned.splice(targetIdx, 1);
      cleaned.unshift(picked);
    }
  }

  return cleaned.map((img, idx) => ({
    url: img.url,
    publicId: img.publicId,
    altText: img.altText || `${fallbackName} image ${idx + 1}`,
    isPrimary: idx === 0,
    sortOrder: idx
  }));
}

async function resolveCategoryObjectIds(inputCategories) {
  if (!Array.isArray(inputCategories) || inputCategories.length === 0) return [];
  const resolved = [];
  for (const raw of inputCategories) {
    const val = typeof raw === 'object' && raw !== null ? raw._id || raw.slug : raw;
    if (!val) continue;
    if (mongoose.Types.ObjectId.isValid(val)) {
      resolved.push(new mongoose.Types.ObjectId(val));
    } else {
      const cat = await Category.findOne({ slug: String(val).trim().toLowerCase() }).lean();
      if (cat) resolved.push(cat._id);
    }
  }
  return resolved;
}

function normalizeFabricComposition(comp = []) {
  if (!Array.isArray(comp)) return [];
  return comp
    .map((c) => ({
      fibre: String(c?.fibre || c?.material || '').trim(),
      percentage: Number(c?.percentage || 0)
    }))
    .filter((c) => c.fibre && c.percentage > 0);
}

async function attachVariantsToProducts(products) {
  if (!products.length) return [];
  const productIds = products.map((p) => p._id);
  const variants = await Variant.find({ productId: { $in: productIds } }).lean();
  const variantMap = new Map();
  for (const v of variants) {
    const pid = v.productId.toString();
    if (!variantMap.has(pid)) variantMap.set(pid, []);
    variantMap.get(pid).push(v);
  }
  return products.map((p) => ({
    ...p,
    images: store.sortImages(p.images || []),
    variants: variantMap.get(p._id.toString()) || []
  }));
}

async function recordAdminAudit({ req, action, resourceType, resourceId, before, after, summary }) {
  const actorEmail = req.user?.email || 'admin';
  const actorRole = req.user?.role || 'admin';
  const msgSummary = summary || `${action} on ${resourceType} (${resourceId})`;

  store.auditLogs.unshift({
    _id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    actorRole,
    actorEmail,
    action,
    resourceType,
    resourceId: resourceId?.toString() || '',
    before: before || {},
    after: after || {},
    summary: msgSummary,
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
      entityType: resourceType,
      entityId: resourceId?.toString() || '',
      details: { before: before || {}, after: after || {}, summary: msgSummary }
    }).catch(() => {});
  }
}

async function getLowStockThresholdValue() {
  if (mongoose.connection.readyState === 1) {
    const dbSettings = await StoreSettings.findOne({}).lean();
    if (dbSettings && typeof dbSettings.lowStockThreshold === 'number') {
      return dbSettings.lowStockThreshold;
    }
  }
  return store.settings.lowStockThreshold || 5;
}

function syncStoreSettingsFromObject(doc = {}) {
  const updated = { ...store.settings, ...doc };
  if (doc.freeShippingThreshold !== undefined) {
    updated.freeShippingThresholdPaise = Math.round(Number(doc.freeShippingThreshold) * 100);
  }
  if (doc.standardShippingFee !== undefined) {
    updated.standardShippingFeePaise = Math.round(Number(doc.standardShippingFee) * 100);
  }
  if (doc.gstPercent !== undefined) {
    updated.taxRatePercentage = Number(doc.gstPercent);
  }
  if (doc.storeName !== undefined) {
    updated.siteName = doc.storeName;
  }
  store.settings = updated;
}

const getDashboardMetrics = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const lowThreshold = await getLowStockThresholdValue();
      const [orders, variants] = await Promise.all([
        Order.find({}).sort('-createdAt').lean(),
        Variant.find({ isActive: true }).populate('productId', 'name slug').lean()
      ]);

      if (orders.length > 0 || variants.length > 0) {
        const nonCancelled = orders.filter((o) => o.orderStatus !== 'Cancelled');
        const grossSalesRupees = nonCancelled.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
        const pendingFulfillmentCount = orders.filter(
          (o) => !['Delivered', 'Cancelled'].includes(o.orderStatus)
        ).length;

        const lowStockVariants = variants
          .filter((v) => (v.inventoryCount ?? 0) <= lowThreshold)
          .map((v) => ({
            productId: v.productId?._id || v.productId,
            productName: v.productId?.name || 'Product',
            variantId: v._id,
            sku: v.sku,
            size: v.size,
            colour: v.color?.name || 'Natural',
            stockQuantity: v.inventoryCount ?? 0,
            pricePaise: Math.round((v.price || 0) * 100)
          }));

        return res.json({
          success: true,
          data: {
            totalOrders: orders.length,
            grossSalesPaise: Math.round(grossSalesRupees * 100),
            grossSalesRupees: grossSalesRupees.toFixed(2),
            pendingFulfillmentCount,
            pendingActionOrders: pendingFulfillmentCount,
            lowStockCount: lowStockVariants.length,
            lowStockVariants,
            recentOrders: orders.slice(0, 5)
          }
        });
      }
    }

    const metrics = store.getDashboardMetrics();
    res.json({ success: true, data: metrics });
  } catch (err) {
    next(err);
  }
};

const getAdminProducts = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const mongoProducts = await Product.find({})
        .populate('categoryIds')
        .sort({ createdAt: -1 })
        .lean();
      if (mongoProducts && mongoProducts.length > 0) {
        const enriched = await attachVariantsToProducts(mongoProducts);
        return res.json({
          success: true,
          data: enriched
        });
      }
    }

    res.json({
      success: true,
      data: store.products.map((p) => ({ ...p, images: store.sortImages(p.images || []) }))
    });
  } catch (err) {
    next(err);
  }
};

const getMediaStatus = (req, res) => {
  res.json({
    success: true,
    data: getCloudinaryPublicStatus()
  });
};

const uploadMediaImages = async (req, res, next) => {
  try {
    if (!isCloudinaryConfigured()) {
      return res.status(503).json({
        success: false,
        error: {
          code: 'CLOUDINARY_NOT_CONFIGURED',
          message:
            'Cloudinary is not configured yet. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env.'
        }
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Please attach at least one image file under the "images" field.' }
      });
    }

    const altPrefix = (req.body?.altPrefix || req.body?.altText || 'Bamboo & Hemp Product').trim();
    const uploaded = await Promise.all(
      req.files.map((file, idx) =>
        uploadBufferToCloudinary(file.buffer, {
          folder: process.env.CLOUDINARY_FOLDER || 'bamboo-hemp/products'
        }).then((asset) => ({
          url: asset.url,
          publicId: asset.publicId,
          altText: `${altPrefix} - ${file.originalname.replace(/\.[^.]+$/, '')}`,
          isPrimary: false,
          sortOrder: idx
        }))
      )
    );

    await recordAdminAudit({
      req,
      action: 'media.cloudinary_upload',
      resourceType: 'Media',
      resourceId: uploaded.map((u) => u.publicId).join(', '),
      before: null,
      after: { count: uploaded.length, urls: uploaded.map((u) => u.url) },
      summary: `Uploaded ${uploaded.length} product photo(s) to Cloudinary`
    });

    res.status(201).json({
      success: true,
      data: { images: uploaded }
    });
  } catch (err) {
    next(err);
  }
};

const updateProductImages = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { images, primaryIndex } = req.body;

    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'At least one product image URL is required.' }
      });
    }

    let productDoc = null;
    if (mongoose.connection.readyState === 1) {
      if (mongoose.Types.ObjectId.isValid(id)) {
        productDoc = await Product.findById(id);
      }
      if (!productDoc) {
        productDoc = await Product.findOne({ slug: id });
      }
    }

    const storeProduct =
      store.getProductById(id) || (productDoc ? store.getProductById(productDoc.slug) : null);

    if (!productDoc && !storeProduct) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Product not found.' }
      });
    }

    const existingImages = productDoc ? productDoc.images : storeProduct.images;
    const productName = productDoc?.name || storeProduct?.name || 'Product';
    const orderedImages = normalizeOrderedImages(images, primaryIndex, productName);

    if (orderedImages.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Valid image URLs are required.' }
      });
    }

    const keptPublicIds = new Set(orderedImages.map((img) => img.publicId).filter(Boolean));
    for (const oldImg of existingImages || []) {
      if (oldImg.publicId && !keptPublicIds.has(oldImg.publicId)) {
        deleteFromCloudinary(oldImg.publicId);
      }
    }

    let updatedProduct = null;
    if (productDoc) {
      productDoc.images = orderedImages;
      await productDoc.save();
      const plain = await Product.findById(productDoc._id).populate('categoryIds').lean();
      const [enriched] = await attachVariantsToProducts([plain]);
      updatedProduct = enriched;
    }

    const syncedStore = store.updateProductImages(productDoc?.slug || id, orderedImages);

    await recordAdminAudit({
      req,
      action: 'product.images_update',
      resourceType: 'Product',
      resourceId: productDoc?._id || storeProduct?._id || id,
      before: { imageCount: existingImages?.length || 0, primaryUrl: existingImages?.[0]?.url || '' },
      after: { imageCount: orderedImages.length, primaryUrl: orderedImages[0].url },
      summary: `Updated ${orderedImages.length} photos & slide order for ${productName}`
    });

    res.json({
      success: true,
      data: updatedProduct || syncedStore
    });
  } catch (err) {
    next(err);
  }
};

const createProduct = async (req, res, next) => {
  try {
    const {
      name,
      slug,
      shortDescription,
      description,
      materialDetails,
      categoryId,
      categoryIds,
      fabricType = 'bamboo',
      fabricComposition,
      careInstructions,
      images,
      badge,
      status = 'active',
      price,
      compareAtPrice,
      sku,
      stock,
      variants
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Product name is required.' }
      });
    }

    const newSlug = toSlug(slug || name);
    if (!newSlug) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Valid product name or slug is required.' }
      });
    }

    const orderedImages = normalizeOrderedImages(
      images && images.length ? images : [{ url: '/images/products/heelium-men-tee-black.png', isPrimary: true }],
      0,
      name.trim()
    );

    const composition = normalizeFabricComposition(
      fabricComposition && fabricComposition.length
        ? fabricComposition
        : [{ fibre: fabricType === 'hemp' ? 'Heritage Hemp' : 'Organic Bamboo Viscose', percentage: 100 }]
    );

    const normalizedCare = Array.isArray(careInstructions)
      ? careInstructions.map((s) => String(s).trim()).filter(Boolean)
      : typeof careInstructions === 'string'
      ? careInstructions
          .split(/\r?\n|;/)
          .map((s) => s.trim())
          .filter(Boolean)
      : ['Machine wash cold gentle'];

    const rawCatInput = Array.isArray(categoryIds) && categoryIds.length
      ? categoryIds
      : categoryId
      ? [categoryId]
      : ['bamboo-tshirts'];

    // Build variant definitions
    const defaultPrice = Number(price || 999);
    const defaultMrp = Number(compareAtPrice || Math.max(defaultPrice, Math.round(defaultPrice * 1.4)));
    const defaultStock = stock !== undefined ? Math.max(0, Number(stock)) : 25;
    const rawVariants =
      Array.isArray(variants) && variants.length > 0
        ? variants
        : [
            {
              sku: sku || `BH-${newSlug.slice(0, 6).toUpperCase()}-M`,
              size: 'M',
              color: { name: 'Natural Sand', hex: '#E2DCCE' },
              price: defaultPrice,
              mrp: defaultMrp,
              inventoryCount: defaultStock,
              isActive: true
            }
          ];

    if (mongoose.connection.readyState === 1) {
      const existing = await Product.findOne({ slug: newSlug }).lean();
      if (existing) {
        return res.status(409).json({
          success: false,
          error: { code: 'CONFLICT', message: `A product with slug "${newSlug}" already exists.` }
        });
      }

      const resolvedCategoryIds = await resolveCategoryObjectIds(rawCatInput);
      const prodDoc = await Product.create({
        name: name.trim(),
        slug: newSlug,
        categoryIds: resolvedCategoryIds,
        fabricType,
        fabricComposition: composition,
        shortDescription: shortDescription || '',
        description: description || '',
        materialDetails: materialDetails || '',
        careInstructions: normalizedCare,
        badge: badge || '',
        images: orderedImages,
        status: ['draft', 'active', 'archived'].includes(status) ? status : 'active'
      });

      const createdVariants = [];
      try {
        for (let i = 0; i < rawVariants.length; i++) {
          const v = rawVariants[i];
          const vPrice = Number(v.price ?? (v.pricePaise ? v.pricePaise / 100 : defaultPrice));
          const vMrp = Number(v.mrp ?? (v.compareAtPricePaise ? v.compareAtPricePaise / 100 : Math.max(vPrice, defaultMrp)));
          const colorObj = v.color || v.colour || { name: 'Natural Sand', hex: '#E2DCCE' };
          const cleanSku = String(
            v.sku || `BH-${newSlug.slice(0, 5).toUpperCase()}-${(v.size || 'M').toUpperCase()}-${Date.now().toString().slice(-3)}${i}`
          )
            .trim()
            .toUpperCase();

          const createdVar = await Variant.create({
            productId: prodDoc._id,
            sku: cleanSku,
            size: v.size || 'M',
            color: {
              name: typeof colorObj === 'string' ? colorObj : colorObj.name || 'Natural',
              hex: typeof colorObj === 'object' ? colorObj.hex || '#244B3C' : '#244B3C'
            },
            mrp: vMrp,
            price: vPrice,
            inventoryCount: Number(v.inventoryCount ?? v.stockQuantity ?? defaultStock),
            isActive: v.isActive !== false
          });
          createdVariants.push(createdVar.toObject());
        }
      } catch (varErr) {
        // Rollback product & any partial variants to preserve DB consistency
        await Variant.deleteMany({ productId: prodDoc._id }).catch(() => {});
        await Product.findByIdAndDelete(prodDoc._id).catch(() => {});
        return res.status(422).json({
          success: false,
          error: { code: 'VARIANT_ERROR', message: varErr.message || 'Failed to create product variants.' }
        });
      }

      const plain = await Product.findById(prodDoc._id).populate('categoryIds').lean();
      const fullProduct = { ...plain, variants: createdVariants };

      // Keep storeService cache synchronized
      store.products.unshift({
        ...fullProduct,
        _id: prodDoc._id.toString(),
        categoryIds: resolvedCategoryIds.map((c) => c.toString()),
        variants: createdVariants.map((cv) => ({
          ...cv,
          _id: cv._id.toString(),
          productId: prodDoc._id.toString(),
          pricePaise: Math.round(cv.price * 100),
          compareAtPricePaise: Math.round(cv.mrp * 100),
          stockQuantity: cv.inventoryCount
        }))
      });

      await recordAdminAudit({
        req,
        action: 'product.create',
        resourceType: 'Product',
        resourceId: prodDoc._id,
        before: null,
        after: { name: prodDoc.name, slug: prodDoc.slug, variantsCount: createdVariants.length },
        summary: `Created product "${prodDoc.name}" with ${createdVariants.length} variant(s)`
      });

      return res.status(201).json({
        success: true,
        data: fullProduct
      });
    }

    // Fallback when MongoDB offline
    const newProduct = {
      _id: `prod_${Date.now()}`,
      name: name.trim(),
      slug: newSlug,
      shortDescription: shortDescription || '',
      description: description || '',
      materialDetails: materialDetails || '',
      categoryIds: rawCatInput,
      fabricType,
      fabricComposition: composition,
      careInstructions: normalizedCare,
      badge: badge || '',
      images: orderedImages,
      status: ['draft', 'active', 'archived'].includes(status) ? status : 'active',
      variants: rawVariants.map((v, i) => ({
        _id: `var_${Date.now()}_${i}`,
        sku: v.sku || `BH-${newSlug.slice(0, 4).toUpperCase()}-${v.size || 'M'}-${i}`,
        size: v.size || 'M',
        color: v.color || { name: 'Natural Sand', hex: '#E2DCCE' },
        price: Number(v.price ?? defaultPrice),
        mrp: Number(v.mrp ?? defaultMrp),
        pricePaise: Math.round(Number(v.price ?? defaultPrice) * 100),
        compareAtPricePaise: Math.round(Number(v.mrp ?? defaultMrp) * 100),
        inventoryCount: Number(v.inventoryCount ?? v.stockQuantity ?? defaultStock),
        stockQuantity: Number(v.inventoryCount ?? v.stockQuantity ?? defaultStock),
        reservedQuantity: 0,
        isActive: v.isActive !== false
      }))
    };

    store.products.unshift(newProduct);
    await recordAdminAudit({
      req,
      action: 'product.create',
      resourceType: 'Product',
      resourceId: newProduct._id,
      before: null,
      after: { name: newProduct.name, slug: newProduct.slug },
      summary: `Created product "${newProduct.name}"`
    });

    res.status(201).json({
      success: true,
      data: newProduct
    });
  } catch (err) {
    next(err);
  }
};

const updateProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    let mongoDoc = null;
    if (mongoose.connection.readyState === 1) {
      if (mongoose.Types.ObjectId.isValid(id)) {
        mongoDoc = await Product.findById(id);
      }
      if (!mongoDoc) {
        mongoDoc = await Product.findOne({ slug: id });
      }
    }

    const storeProduct =
      store.getProductById(id) || (mongoDoc ? store.getProductById(mongoDoc.slug) : null);
    if (!mongoDoc && !storeProduct) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Product not found.' }
      });
    }

    const beforeName = mongoDoc?.name || storeProduct?.name;
    const beforeStatus = mongoDoc?.status || storeProduct?.status;
    const body = { ...req.body };

    const productUpdates = {};
    if (body.name !== undefined) productUpdates.name = String(body.name).trim();
    if (body.slug !== undefined) productUpdates.slug = toSlug(body.slug);
    if (body.shortDescription !== undefined) productUpdates.shortDescription = body.shortDescription;
    if (body.description !== undefined) productUpdates.description = body.description;
    if (body.materialDetails !== undefined) productUpdates.materialDetails = body.materialDetails;
    if (body.fabricType !== undefined) productUpdates.fabricType = body.fabricType;
    if (body.badge !== undefined) productUpdates.badge = body.badge;
    if (body.faqs !== undefined) productUpdates.faqs = body.faqs;
    if (body.status !== undefined && ['draft', 'active', 'archived'].includes(body.status)) {
      productUpdates.status = body.status;
    }
    if (body.fabricComposition !== undefined) {
      productUpdates.fabricComposition = normalizeFabricComposition(body.fabricComposition);
    }
    if (body.careInstructions !== undefined) {
      productUpdates.careInstructions = Array.isArray(body.careInstructions)
        ? body.careInstructions.map((s) => String(s).trim()).filter(Boolean)
        : String(body.careInstructions)
            .split(/\r?\n|;/)
            .map((s) => s.trim())
            .filter(Boolean);
    }
    if (Array.isArray(body.images)) {
      productUpdates.images = normalizeOrderedImages(
        body.images,
        body.primaryIndex,
        productUpdates.name || beforeName
      );
    }

    if (mongoose.connection.readyState === 1 && mongoDoc) {
      if (body.categoryIds !== undefined || body.categoryId !== undefined) {
        const rawCats = Array.isArray(body.categoryIds)
          ? body.categoryIds
          : body.categoryId
          ? [body.categoryId]
          : [];
        const resolved = await resolveCategoryObjectIds(rawCats);
        if (resolved.length > 0) {
          productUpdates.categoryIds = resolved;
        }
      }

      Object.assign(mongoDoc, productUpdates);
      await mongoDoc.save();

      // Update variant price shortcut (from inline "Edit Price" action)
      if (body.variantPrice !== undefined && !Number.isNaN(Number(body.variantPrice))) {
        const newRupees = Number(body.variantPrice);
        if (newRupees > 0) {
          const variantUpdate = { price: newRupees };
          if (body.compareAtPrice !== undefined && Number(body.compareAtPrice) > 0) {
            variantUpdate.mrp = Number(body.compareAtPrice);
          }
          await Variant.updateMany({ productId: mongoDoc._id }, { $set: variantUpdate });
        }
      }

      // Full variants array upsert if provided from ProductModal
      if (Array.isArray(body.variants) && body.variants.length > 0) {
        const keptVariantIds = new Set();
        for (const v of body.variants) {
          const vPrice = Number(v.price ?? (v.pricePaise ? v.pricePaise / 100 : 999));
          const vMrp = Number(v.mrp ?? (v.compareAtPricePaise ? v.compareAtPricePaise / 100 : vPrice));
          const colorName = v.color?.name || v.colour?.name || (typeof v.colour === 'string' ? v.colour : 'Natural');
          const colorHex = v.color?.hex || v.colour?.hex || '#244B3C';
          const payload = {
            productId: mongoDoc._id,
            sku: String(v.sku || `BH-${mongoDoc.slug.slice(0, 5).toUpperCase()}-${v.size || 'M'}`).trim().toUpperCase(),
            size: v.size || 'M',
            color: { name: colorName, hex: colorHex },
            price: vPrice,
            mrp: Math.max(vPrice, vMrp),
            inventoryCount: Math.max(0, Number(v.inventoryCount ?? v.stockQuantity ?? 0)),
            isActive: v.isActive !== false
          };

          let savedVariant = null;
          if (v._id && mongoose.Types.ObjectId.isValid(v._id)) {
            savedVariant = await Variant.findByIdAndUpdate(v._id, { $set: payload }, { new: true });
          } else {
            savedVariant = await Variant.findOneAndUpdate(
              { productId: mongoDoc._id, size: payload.size, 'color.name': colorName },
              { $set: payload },
              { upsert: true, new: true }
            );
          }
          if (savedVariant?._id) {
            keptVariantIds.add(savedVariant._id.toString());
          }
        }
        if (keptVariantIds.size > 0) {
          await Variant.updateMany(
            { productId: mongoDoc._id, _id: { $nin: Array.from(keptVariantIds) } },
            { $set: { isActive: false } }
          );
        }
      }
    }

    // Sync storeService fallback cache
    if (storeProduct) {
      Object.assign(storeProduct, productUpdates);
      if (body.variantPrice !== undefined && Number(body.variantPrice) > 0 && Array.isArray(storeProduct.variants)) {
        const newRupees = Number(body.variantPrice);
        storeProduct.variants.forEach((sv) => {
          sv.price = newRupees;
          sv.pricePaise = Math.round(newRupees * 100);
        });
      }
    }

    let responseData = storeProduct;
    if (mongoose.connection.readyState === 1 && mongoDoc) {
      const plain = await Product.findById(mongoDoc._id).populate('categoryIds').lean();
      const [enriched] = await attachVariantsToProducts([plain]);
      responseData = enriched;
    }

    await recordAdminAudit({
      req,
      action: body.variantPrice !== undefined ? 'product.price_update' : 'product.update',
      resourceType: 'Product',
      resourceId: mongoDoc?._id || storeProduct?._id || id,
      before: { name: beforeName, status: beforeStatus },
      after: {
        name: responseData?.name || beforeName,
        status: responseData?.status || beforeStatus,
        ...(body.variantPrice !== undefined ? { variantPrice: Number(body.variantPrice) } : {})
      },
      summary:
        body.variantPrice !== undefined
          ? `Updated price for ${responseData?.name || beforeName} to ₹${body.variantPrice}`
          : `Updated product "${responseData?.name || beforeName}"`
    });

    res.json({
      success: true,
      data: responseData
    });
  } catch (err) {
    next(err);
  }
};

const publishProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    let mongoDoc = null;
    if (mongoose.connection.readyState === 1) {
      mongoDoc = mongoose.Types.ObjectId.isValid(id)
        ? await Product.findByIdAndUpdate(id, { status: 'active' }, { new: true })
        : await Product.findOneAndUpdate({ slug: id }, { status: 'active' }, { new: true });
    }
    const storeProduct =
      store.getProductById(id) || (mongoDoc ? store.getProductById(mongoDoc.slug) : null);
    if (!mongoDoc && !storeProduct) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Product not found.' } });
    }
    if (storeProduct) storeProduct.status = 'active';
    await recordAdminAudit({
      req,
      action: 'product.publish',
      resourceType: 'Product',
      resourceId: mongoDoc?._id || id,
      before: {},
      after: { status: 'active' },
      summary: `Published product "${mongoDoc?.name || storeProduct?.name}"`
    });
    res.json({ success: true, data: { ...(mongoDoc?.toObject() || storeProduct), status: 'active' } });
  } catch (err) {
    next(err);
  }
};

const archiveProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    let mongoDoc = null;
    if (mongoose.connection.readyState === 1) {
      mongoDoc = mongoose.Types.ObjectId.isValid(id)
        ? await Product.findByIdAndUpdate(id, { status: 'archived' }, { new: true })
        : await Product.findOneAndUpdate({ slug: id }, { status: 'archived' }, { new: true });
    }
    const storeProduct =
      store.getProductById(id) || (mongoDoc ? store.getProductById(mongoDoc.slug) : null);
    if (!mongoDoc && !storeProduct) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Product not found.' } });
    }
    if (storeProduct) storeProduct.status = 'archived';
    await recordAdminAudit({
      req,
      action: 'product.archive',
      resourceType: 'Product',
      resourceId: mongoDoc?._id || id,
      before: {},
      after: { status: 'archived' },
      summary: `Archived product "${mongoDoc?.name || storeProduct?.name}"`
    });
    res.json({ success: true, data: { ...(mongoDoc?.toObject() || storeProduct), status: 'archived' } });
  } catch (err) {
    next(err);
  }
};

const bulkUpdateProductStatus = async (req, res, next) => {
  try {
    const { ids, status } = req.body;
    if (!Array.isArray(ids) || ids.length === 0 || !['active', 'draft', 'archived'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Valid product ids array and status (active|draft|archived) are required.' }
      });
    }

    let updatedCount = 0;
    if (mongoose.connection.readyState === 1) {
      const objectIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
      const slugs = ids.filter((id) => !mongoose.Types.ObjectId.isValid(id));
      const filter = {
        $or: [
          ...(objectIds.length ? [{ _id: { $in: objectIds } }] : []),
          ...(slugs.length ? [{ slug: { $in: slugs } }] : [])
        ]
      };
      if (filter.$or.length > 0) {
        const result = await Product.updateMany(filter, { $set: { status } });
        updatedCount = result.modifiedCount || result.matchedCount || 0;
      }
    }

    for (const id of ids) {
      const sp = store.getProductById(id);
      if (sp) sp.status = status;
    }

    await recordAdminAudit({
      req,
      action: 'product.bulk_status_update',
      resourceType: 'Product',
      resourceId: ids.join(','),
      before: {},
      after: { status, count: ids.length },
      summary: `Bulk updated ${ids.length} product(s) to status "${status}"`
    });

    res.json({ success: true, data: { updatedCount: updatedCount || ids.length, status } });
  } catch (err) {
    next(err);
  }
};

const bulkUpdateProductCategory = async (req, res, next) => {
  try {
    const { ids = [], categoryId, categoryIds = [], categorySlug } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Product ids array is required.' }
      });
    }

    let matchedCategories = [];
    if (mongoose.connection.readyState === 1) {
      const rawCatIds = [...(Array.isArray(categoryIds) ? categoryIds : []), ...(categoryId ? [categoryId] : [])]
        .filter((cid) => mongoose.Types.ObjectId.isValid(cid));
      if (rawCatIds.length > 0) {
        matchedCategories = await Category.find({ _id: { $in: rawCatIds } }).lean();
      } else if (categorySlug) {
        const slugCat = await Category.findOne({ slug: toSlug(categorySlug) }).lean();
        if (slugCat) matchedCategories = [slugCat];
      }
    }

    if (matchedCategories.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'At least one valid target category is required.' }
      });
    }

    const resolvedCatIds = matchedCategories.map((c) => c._id);
    const primaryCategory = matchedCategories[0];
    let updatedCount = 0;

    if (mongoose.connection.readyState === 1) {
      const validObjectIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
      const nonObjectIds = ids.filter((id) => !mongoose.Types.ObjectId.isValid(id));
      const orClause = [];
      if (validObjectIds.length > 0) orClause.push({ _id: { $in: validObjectIds } });
      if (nonObjectIds.length > 0) orClause.push({ slug: { $in: nonObjectIds } });

      if (orClause.length > 0) {
        const result = await Product.updateMany(
          orClause.length === 1 ? orClause[0] : { $or: orClause },
          { $set: { categoryIds: resolvedCatIds } }
        );
        updatedCount = result.modifiedCount ?? result.matchedCount ?? 0;
      }
    }

    if (Array.isArray(store.products)) {
      for (const p of store.products) {
        if (ids.includes(p._id) || ids.includes(p.slug)) {
          p.category = primaryCategory.name;
          p.categorySlug = primaryCategory.slug;
        }
      }
      store.persist();
    }

    await recordAdminAudit({
      req,
      action: 'product.bulk_category_update',
      resourceType: 'Product',
      resourceId: ids.join(','),
      before: {},
      after: {
        categoryIds: resolvedCatIds,
        categoryNames: matchedCategories.map((c) => c.name),
        count: ids.length
      },
      summary: `Bulk reassigned ${ids.length} product(s) to "${matchedCategories.map((c) => c.name).join(', ')}"`
    });

    res.json({
      success: true,
      data: {
        updatedCount: updatedCount || ids.length,
        categoryNames: matchedCategories.map((c) => c.name)
      }
    });
  } catch (err) {
    next(err);
  }
};

const getAdminInventory = async (req, res, next) => {
  try {
    const threshold = await getLowStockThresholdValue();

    if (mongoose.connection.readyState === 1) {
      const variants = await Variant.find({})
        .populate({
          path: 'productId',
          select: 'name slug categoryIds status',
          populate: { path: 'categoryIds', select: 'name slug' }
        })
        .sort({ inventoryCount: 1, sku: 1 })
        .lean();

      if (variants.length > 0) {
        const inventoryList = variants.map((v) => {
          const prod = v.productId || {};
          const cat = Array.isArray(prod.categoryIds) ? prod.categoryIds[0] : null;
          const stockQty = v.inventoryCount ?? 0;
          return {
            productId: prod._id || null,
            productName: prod.name || 'Unnamed Product',
            category: cat?.name || cat?.slug || 'Apparel',
            variantId: v._id,
            sku: v.sku,
            size: v.size,
            colour: v.color || { name: 'Natural', hex: '#244B3C' },
            color: v.color || { name: 'Natural', hex: '#244B3C' },
            price: v.price,
            mrp: v.mrp,
            pricePaise: Math.round((v.price || 0) * 100),
            stockQuantity: stockQty,
            inventoryCount: stockQty,
            reservedQuantity: 0,
            availableQuantity: stockQty,
            lowStockThreshold: threshold,
            isLowStock: stockQty <= threshold,
            isActive: v.isActive !== false
          };
        });

        return res.json({
          success: true,
          data: inventoryList,
          lowStockThreshold: threshold
        });
      }
    }

    const inventoryList = [];
    for (const p of store.products) {
      for (const v of p.variants || []) {
        const stock = v.inventoryCount !== undefined ? v.inventoryCount : v.stockQuantity ?? 50;
        const reserved = v.reservedQuantity || 0;
        inventoryList.push({
          productId: p._id,
          productName: p.name,
          category: p.categoryIds?.[0],
          variantId: v._id,
          sku: v.sku,
          size: v.size,
          colour: v.colour || v.color,
          pricePaise: v.pricePaise || Math.round((v.price || 0) * 100),
          stockQuantity: stock,
          reservedQuantity: reserved,
          availableQuantity: Math.max(0, stock - reserved),
          lowStockThreshold: threshold,
          isLowStock: stock <= threshold,
          isActive: v.isActive
        });
      }
    }

    res.json({
      success: true,
      data: inventoryList,
      lowStockThreshold: threshold
    });
  } catch (err) {
    next(err);
  }
};

async function applySingleVariantAdjustment({ variantId, changeAmount, reason, req }) {
  if (!variantId || changeAmount === undefined || !reason) {
    const err = new Error('variantId, changeAmount, and reason are required for inventory adjustments.');
    err.status = 400;
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const delta = parseInt(changeAmount, 10);
  if (Number.isNaN(delta)) {
    const err = new Error('changeAmount must be a valid integer.');
    err.status = 400;
    err.code = 'BAD_REQUEST';
    throw err;
  }

  let mongoVariant = null;
  let mongoMovement = null;
  let beforeStock = 0;
  let afterStock = 0;

  if (mongoose.connection.readyState === 1) {
    const variantDoc = mongoose.Types.ObjectId.isValid(variantId)
      ? await Variant.findById(variantId)
      : await Variant.findOne({ sku: String(variantId).toUpperCase() });

    if (variantDoc) {
      beforeStock = variantDoc.inventoryCount ?? 0;
      afterStock = Math.max(0, beforeStock + delta);
      variantDoc.inventoryCount = afterStock;
      await variantDoc.save();
      mongoVariant = variantDoc.toObject();

      const movementType = reason === 'purchase_receipt' ? 'Restock' : 'ManualAdjustment';
      mongoMovement = await InventoryMovement.create({
        variantId: variantDoc._id,
        productId: variantDoc.productId,
        changeQuantity: delta,
        type: movementType,
        referenceId: String(reason),
        notes: `Admin adjustment (${reason}) by ${req.user?.email || 'admin'}: ${beforeStock} -> ${afterStock}`
      });
    }
  }

  let storeResult = null;
  try {
    storeResult = store.adjustStock({
      variantId: mongoVariant?.sku || variantId,
      changeAmount: delta,
      reason,
      actor: req.user ? req.user.email : 'admin'
    });
  } catch (_) {
    if (!mongoVariant) {
      const err = new Error(`Variant not found: ${variantId}`);
      err.status = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
  }

  await recordAdminAudit({
    req,
    action: 'inventory.adjust',
    resourceType: 'Variant',
    resourceId: mongoVariant?.sku || variantId,
    before: { inventoryCount: beforeStock },
    after: { inventoryCount: afterStock || storeResult?.variant?.stockQuantity, changeAmount: delta, reason },
    summary: `Adjusted stock for ${mongoVariant?.sku || variantId} by ${delta >= 0 ? '+' + delta : delta} (reason: ${reason})`
  });

  if (mongoVariant) {
    const thresh = await getLowStockThresholdValue();
    if (afterStock <= thresh) {
      await createAdminNotification({
        type: afterStock <= 0 ? 'out_of_stock' : 'low_stock',
        title: afterStock <= 0 ? `Out of stock: ${mongoVariant.sku}` : `Low stock: ${mongoVariant.sku}`,
        message: `SKU ${mongoVariant.sku} adjusted to ${afterStock} units`,
        severity: afterStock <= 0 ? 'urgent' : 'warning',
        resourceType: 'Variant',
        resourceId: mongoVariant.sku,
        link: '/admin/inventory'
      });
    }
  }

  return {
    variant: mongoVariant || storeResult?.variant,
    movement: mongoMovement || storeResult?.movement
  };
}

const adjustStock = async (req, res, next) => {
  try {
    const { variantId, changeAmount, reason } = req.body;
    const data = await applySingleVariantAdjustment({ variantId, changeAmount, reason, req });
    res.json({ success: true, data });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        error: { code: err.code || 'BAD_REQUEST', message: err.message }
      });
    }
    next(err);
  }
};

const bulkAdjustStock = async (req, res, next) => {
  try {
    const { items = [], reason: defaultReason = 'bulk_adjustment' } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'items array is required for bulk stock adjustment.' }
      });
    }
    if (items.length > 100) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Maximum 100 variants can be adjusted per bulk request.' }
      });
    }

    const normalized = [];
    for (const entry of items) {
      const vid = entry?.variantId || entry?.sku;
      const delta = parseInt(entry?.changeAmount, 10);
      const itemReason = entry?.reason || defaultReason;
      if (!vid || Number.isNaN(delta) || !itemReason) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'BAD_REQUEST',
            message: 'Every item requires variantId/sku, integer changeAmount, and reason.'
          }
        });
      }
      if (mongoose.connection.readyState === 1) {
        const exists = mongoose.Types.ObjectId.isValid(vid)
          ? await Variant.exists({ _id: vid })
          : await Variant.exists({ sku: String(vid).toUpperCase() });
        const existsInStore = (store.products || []).some((p) =>
          (p.variants || []).some((v) => v._id === vid || v.sku === String(vid).toUpperCase())
        );
        if (!exists && !existsInStore) {
          return res.status(404).json({
            success: false,
            error: { code: 'NOT_FOUND', message: `Variant not found: ${vid}` }
          });
        }
      }
      normalized.push({ variantId: vid, changeAmount: delta, reason: itemReason });
    }

    const results = [];
    for (const item of normalized) {
      const outcome = await applySingleVariantAdjustment({ ...item, req });
      results.push(outcome);
    }

    res.json({
      success: true,
      data: {
        adjustedCount: results.length,
        results
      }
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        error: { code: err.code || 'BAD_REQUEST', message: err.message }
      });
    }
    next(err);
  }
};

function normalizeOrderStatusQuery(status = '') {
  const s = status.trim().toLowerCase();
  if (s === 'confirmed' || s === 'placed') return 'Placed';
  if (s === 'processing') return 'Processing';
  if (s === 'shipped') return 'Shipped';
  if (s === 'delivered') return 'Delivered';
  if (s === 'cancelled') return 'Cancelled';
  return status;
}

const VALID_ORDER_TRANSITIONS = {
  Placed: ['Processing', 'Shipped', 'Cancelled'],
  Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Delivered', 'Cancelled'],
  Delivered: [],
  Cancelled: []
};

const getAdminOrders = async (req, res, next) => {
  try {
    const { status, search, paymentStatus, dateFrom, dateTo, customerId, page = 1, limit = 50 } = req.query;

    if (mongoose.connection.readyState === 1) {
      const filter = {};
      if (status && status !== 'all') {
        const normalized = normalizeOrderStatusQuery(status);
        filter.orderStatus = new RegExp(`^${escapeRegex(normalized)}$`, 'i');
      }
      if (paymentStatus && paymentStatus !== 'all') {
        filter.paymentStatus = new RegExp(`^${escapeRegex(paymentStatus)}$`, 'i');
      }
      if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
        filter.userId = customerId;
      }
      if (dateFrom || dateTo) {
        filter.createdAt = {};
        if (dateFrom) filter.createdAt.$gte = new Date(dateFrom);
        if (dateTo) filter.createdAt.$lte = new Date(`${dateTo}T23:59:59.999Z`);
      }
      if (search) {
        const q = new RegExp(escapeRegex(search.trim()), 'i');
        filter.$or = [
          { orderNumber: q },
          { guestEmail: q },
          { 'shippingAddress.recipientName': q },
          { 'shippingAddress.phone': q }
        ];
      }

      const skip = (Number(page) - 1) * Number(limit);
      const [orders, total] = await Promise.all([
        Order.find(filter).sort('-createdAt').skip(skip).limit(Number(limit)).lean(),
        Order.countDocuments(filter)
      ]);

      return res.json({ success: true, data: orders, total, page: Number(page), limit: Number(limit) });
    }

    let list = [...store.orders];
    if (status && status !== 'all') {
      list = list.filter((o) => (o.orderStatus || '').toLowerCase() === status.toLowerCase());
    }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (o) =>
          o.orderNumber?.toLowerCase().includes(q) ||
          o.guestEmail?.toLowerCase().includes(q) ||
          o.addressSnapshot?.recipientName?.toLowerCase().includes(q)
      );
    }
    res.json({ success: true, data: list, total: list.length });
  } catch (err) {
    next(err);
  }
};

const getAdminOrderById = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const id = req.params.id;
      const order = mongoose.Types.ObjectId.isValid(id)
        ? await Order.findById(id).lean()
        : await Order.findOne({ orderNumber: id }).lean();
      if (order) return res.json({ success: true, data: order });
    }
    const order = store.getOrderById(req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Order not found.' } });
    }
    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
};

const updateAdminOrderStatus = async (req, res, next) => {
  try {
    const { status, note } = req.body;
    if (!status) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Target status is required.' }
      });
    }

    if (mongoose.connection.readyState === 1) {
      const id = req.params.id;
      const order = mongoose.Types.ObjectId.isValid(id)
        ? await Order.findById(id)
        : await Order.findOne({ orderNumber: id });

      if (order) {
        const targetStatus = normalizeOrderStatusQuery(status);
        const currentStatus = order.orderStatus;
        if (currentStatus !== targetStatus) {
          const allowed = VALID_ORDER_TRANSITIONS[currentStatus] || [];
          if (!allowed.includes(targetStatus)) {
            return res.status(422).json({
              success: false,
              error: {
                code: 'INVALID_STATE_TRANSITION',
                message: `Cannot transition order from "${currentStatus}" to "${targetStatus}".`
              }
            });
          }

          // Restore variant stock if cancelling an active order
          if (targetStatus === 'Cancelled') {
            for (const item of order.items || []) {
              if (item.variantId && mongoose.Types.ObjectId.isValid(item.variantId)) {
                await Variant.updateOne(
                  { _id: item.variantId },
                  { $inc: { inventoryCount: item.quantity } }
                ).catch(() => {});
                await InventoryMovement.create({
                  variantId: item.variantId,
                  productId: item.productId,
                  changeQuantity: item.quantity,
                  type: 'OrderCancelled',
                  referenceId: order.orderNumber,
                  notes: `Stock restored on order ${order.orderNumber} cancellation`
                }).catch(() => {});
              }
            }
          }

          order.orderStatus = targetStatus;
          if (targetStatus === 'Delivered' && order.paymentStatus === 'Pending') {
            order.paymentStatus = 'Paid';
          }
          await order.save();
        }

        try {
          store.updateOrderStatus(req.params.id, status.toLowerCase(), {
            actor: req.user?.email || 'admin',
            note: note || ''
          });
        } catch (_) {}

        await recordAdminAudit({
          req,
          action: 'order.status_update',
          resourceType: 'Order',
          resourceId: order.orderNumber || order._id,
          before: { status: currentStatus },
          after: { status: targetStatus, note: note || '' },
          summary: `Order ${order.orderNumber} transitioned from ${currentStatus} to ${targetStatus}`
        });

        if (currentStatus !== targetStatus && ['Shipped', 'Delivered', 'Cancelled'].includes(targetStatus)) {
          await createAdminNotification({
            type: 'order_status',
            title: `Order #${order.orderNumber} marked ${targetStatus}`,
            message: `${order.shippingAddress?.recipientName || 'Customer'} · ₹${order.totalAmount || 0}`,
            severity: targetStatus === 'Cancelled' ? 'warning' : 'info',
            resourceType: 'Order',
            resourceId: order.orderNumber,
            link: `/admin/orders?search=${encodeURIComponent(order.orderNumber)}`,
            dedupeKey: `order_status:${order.orderNumber}:${targetStatus}`
          });
        }

        return res.json({ success: true, data: order });
      }
    }

    const updated = store.updateOrderStatus(req.params.id, status, {
      actor: req.user ? req.user.email : 'admin',
      actorRole: req.user ? req.user.role : 'order_manager',
      note: note || ''
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

const updateOrderTracking = async (req, res, next) => {
  try {
    const { courierName, trackingNumber, trackingUrl } = req.body;
    const id = req.params.id;

    if (!courierName || !String(courierName).trim() || !trackingNumber || !String(trackingNumber).trim()) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'courierName and trackingNumber are required.' }
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database not available.' }
      });
    }

    const order = mongoose.Types.ObjectId.isValid(id)
      ? await Order.findById(id)
      : await Order.findOne({ orderNumber: id });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Order not found.' }
      });
    }

    if (order.orderStatus === 'Cancelled' || order.orderStatus === 'Delivered') {
      return res.status(422).json({
        success: false,
        error: {
          code: 'INVALID_STATE',
          message: `Cannot update shipment tracking for an order already marked ${order.orderStatus}.`
        }
      });
    }

    order.trackingInfo = {
      courierName: String(courierName).trim(),
      trackingNumber: String(trackingNumber).trim(),
      trackingUrl: trackingUrl ? String(trackingUrl).trim() : '',
      shippedAt: new Date()
    };
    if (order.orderStatus !== 'Shipped') {
      order.orderStatus = 'Shipped';
    }
    await order.save();

    await recordAdminAudit({
      req,
      action: 'order.tracking_update',
      resourceType: 'Order',
      resourceId: order.orderNumber || order._id,
      before: {},
      after: order.trackingInfo,
      summary: `Saved ${order.trackingInfo.courierName} tracking (${order.trackingInfo.trackingNumber}) for ${order.orderNumber}`
    });

    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
};

function classifyCustomerSegment(user, stats) {
  const orderCount = Number(stats?.orderCount || 0);
  const lifetimeSpend = Number(stats?.lifetimeSpend || 0);
  if (lifetimeSpend >= 5000 || orderCount >= 3) return 'High-Value';
  if (orderCount >= 2) return 'Returning';
  const now = Date.now();
  const daysSinceCreated = user?.createdAt
    ? (now - new Date(user.createdAt).getTime()) / 86400000
    : 0;
  const daysSinceLastOrder = stats?.lastOrderDate
    ? (now - new Date(stats.lastOrderDate).getTime()) / 86400000
    : null;
  if ((orderCount === 0 && daysSinceCreated > 30) || (daysSinceLastOrder !== null && daysSinceLastOrder > 60)) {
    return 'Inactive';
  }
  return 'New';
}

const getAdminCustomers = async (req, res, next) => {
  try {
    const { search, segment = 'all', page = 1, limit = 20 } = req.query;
    if (mongoose.connection.readyState !== 1) {
      return res.json({
        success: true,
        data: [],
        total: 0,
        segmentCounts: { All: 0, 'High-Value': 0, Returning: 0, New: 0, Inactive: 0 }
      });
    }

    const filter = { role: 'customer' };
    if (search) {
      const q = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ fullName: q }, { email: q }, { phone: q }];
    }

    const allUsers = await User.find(filter).select('-password').sort('-createdAt').lean();
    const userIds = allUsers.map((u) => u._id);

    const orderStats = await Order.aggregate([
      { $match: { userId: { $in: userIds }, orderStatus: { $ne: 'Cancelled' } } },
      {
        $group: {
          _id: '$userId',
          orderCount: { $sum: 1 },
          lifetimeSpend: { $sum: '$totalAmount' },
          lastOrderDate: { $max: '$createdAt' }
        }
      }
    ]);
    const statsMap = new Map(orderStats.map((s) => [s._id.toString(), s]));

    const segmentCounts = { All: allUsers.length, 'High-Value': 0, Returning: 0, New: 0, Inactive: 0 };
    const enrichedAll = allUsers.map((u) => {
      const stats = statsMap.get(u._id.toString()) || { orderCount: 0, lifetimeSpend: 0, lastOrderDate: null };
      const seg = classifyCustomerSegment(u, stats);
      segmentCounts[seg] = (segmentCounts[seg] || 0) + 1;
      return {
        ...u,
        orderCount: stats.orderCount,
        lifetimeSpend: stats.lifetimeSpend,
        lastOrderDate: stats.lastOrderDate || null,
        segment: seg
      };
    });

    const normSeg = String(segment || 'all').trim().toLowerCase();
    const filtered =
      normSeg && normSeg !== 'all'
        ? enrichedAll.filter((u) => u.segment.toLowerCase() === normSeg)
        : enrichedAll;

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.max(1, Math.min(500, Number(limit) || 20));
    const skip = (pageNum - 1) * limitNum;
    const paginated = filtered.slice(skip, skip + limitNum);

    res.json({
      success: true,
      data: paginated,
      total: filtered.length,
      segmentCounts,
      page: pageNum,
      limit: limitNum
    });
  } catch (err) {
    next(err);
  }
};

const getAdminCustomerById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Invalid customer ID.' }
      });
    }

    const [user, orders] = await Promise.all([
      User.findById(id).select('-password').lean(),
      Order.find({ userId: id }).sort('-createdAt').limit(50).lean()
    ]);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Customer not found.' }
      });
    }

    const lifetimeSpend = orders
      .filter((o) => o.orderStatus !== 'Cancelled')
      .reduce((sum, o) => sum + (o.totalAmount || 0), 0);

    res.json({
      success: true,
      data: { ...user, orders, orderCount: orders.length, lifetimeSpend }
    });
  } catch (err) {
    next(err);
  }
};

const getAdminAuditLogs = async (req, res, next) => {
  try {
    const {
      search = '',
      actor = '',
      action = '',
      resourceType = '',
      dateFrom = '',
      dateTo = '',
      page = 1,
      limit = 100
    } = req.query;

    const hasFilter = Boolean(
      search.trim() ||
        actor.trim() ||
        (action && action !== 'all') ||
        (resourceType && resourceType !== 'all') ||
        dateFrom ||
        dateTo
    );

    if (mongoose.connection.readyState === 1) {
      const filter = {};
      if (actor && actor.trim()) {
        filter['actor.email'] = new RegExp(escapeRegex(actor.trim()), 'i');
      }
      if (action && action !== 'all') {
        filter.action = new RegExp(escapeRegex(action.trim()), 'i');
      }
      if (resourceType && resourceType !== 'all') {
        filter.entityType = new RegExp('^' + escapeRegex(resourceType.trim()) + '$', 'i');
      }
      if (dateFrom || dateTo) {
        filter.createdAt = {};
        if (dateFrom) {
          const fromDate = new Date(dateFrom);
          if (!Number.isNaN(fromDate.getTime())) filter.createdAt.$gte = fromDate;
        }
        if (dateTo) {
          const toDate = new Date(dateTo);
          if (!Number.isNaN(toDate.getTime())) {
            toDate.setHours(23, 59, 59, 999);
            filter.createdAt.$lte = toDate;
          }
        }
        if (Object.keys(filter.createdAt).length === 0) delete filter.createdAt;
      }
      if (search && search.trim()) {
        const q = new RegExp(escapeRegex(search.trim()), 'i');
        filter.$or = [
          { 'actor.email': q },
          { action: q },
          { entityType: q },
          { entityId: q },
          { 'details.summary': q }
        ];
      }

      const limitNum = Math.max(1, Math.min(500, Number(limit) || 100));
      const pageNum = Math.max(1, Number(page) || 1);
      const skip = (pageNum - 1) * limitNum;

      const [logs, total, totalUnfiltered] = await Promise.all([
        AuditLog.find(filter).sort('-createdAt').skip(skip).limit(limitNum).lean(),
        AuditLog.countDocuments(filter),
        hasFilter ? AuditLog.estimatedDocumentCount() : Promise.resolve(1)
      ]);

      if (logs.length > 0 || hasFilter || totalUnfiltered > 0) {
        const formatted = logs.map((l) => ({
          _id: l._id,
          id: l._id,
          timestamp: l.createdAt,
          createdAt: l.createdAt,
          actorRole: l.actor?.role || 'admin',
          actorEmail: l.actor?.email || 'admin',
          action: l.action,
          resourceType: l.entityType,
          resourceId: l.entityId,
          summary: l.details?.summary || `${l.action} on ${l.entityType} (${l.entityId})`,
          details: l.details
        }));
        return res.json({ success: true, data: formatted, total, page: pageNum, limit: limitNum });
      }
    }

    res.json({
      success: true,
      data: store.auditLogs,
      total: store.auditLogs.length
    });
  } catch (err) {
    next(err);
  }
};

async function fetchMergedSettings() {
  const defaults = {
    storeName: store.settings.storeName || store.settings.siteName || 'Bamboo & Hemp Everyday Essentials',
    storeEmail: store.settings.storeEmail || 'hello@bamboohemp.in',
    contactPhone: store.settings.contactPhone || '+91 98765 43210',
    storeAddress: store.settings.storeAddress || 'Eco Hub, Indiranagar, Bengaluru, Karnataka 560038',
    currency: store.settings.currency || 'INR',
    storeStatus: store.settings.storeStatus || 'open',
    freeShippingThreshold:
      store.settings.freeShippingThreshold ??
      (store.settings.freeShippingThresholdPaise ? store.settings.freeShippingThresholdPaise / 100 : 999),
    standardShippingFee:
      store.settings.standardShippingFee ??
      (store.settings.standardShippingFeePaise ? store.settings.standardShippingFeePaise / 100 : 99),
    expressShippingFee: store.settings.expressShippingFee ?? 149,
    codAvailable: store.settings.codAvailable !== false,
    codFee: store.settings.codFee ?? 49,
    estimatedDeliveryDays: store.settings.estimatedDeliveryDays || '3-5 business days',
    gstPercent: store.settings.gstPercent ?? store.settings.taxRatePercentage ?? 5,
    taxIncluded: store.settings.taxIncluded !== false,
    gstin: store.settings.gstin || '',
    invoicePrefix: store.settings.invoicePrefix || 'BH-INV',
    lowStockThreshold: store.settings.lowStockThreshold ?? 5,
    outOfStockMessage: store.settings.outOfStockMessage || 'Out of stock',
    allowBackorders: Boolean(store.settings.allowBackorders),
    maxCartQuantityPerLine: store.settings.maxCartQuantityPerLine ?? 10,
    orderCancellationWindow: store.settings.orderCancellationWindow ?? 24,
    autoProcessOrders: Boolean(store.settings.autoProcessOrders)
  };

  if (mongoose.connection.readyState === 1) {
    const dbSettings = await StoreSettings.findOne({}).lean();
    if (dbSettings) {
      return { ...defaults, ...dbSettings };
    }
  }
  return defaults;
}

const getAdminSettings = async (req, res, next) => {
  try {
    const settings = await fetchMergedSettings();
    res.json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
};

const getPublicStoreSettings = async (req, res, next) => {
  try {
    const s = await fetchMergedSettings();
    res.json({
      success: true,
      data: {
        storeName: s.storeName,
        currency: s.currency,
        storeStatus: s.storeStatus,
        freeShippingThreshold: s.freeShippingThreshold,
        standardShippingFee: s.standardShippingFee,
        expressShippingFee: s.expressShippingFee,
        codAvailable: s.codAvailable,
        codFee: s.codFee,
        estimatedDeliveryDays: s.estimatedDeliveryDays,
        gstPercent: s.gstPercent,
        taxIncluded: s.taxIncluded,
        maxCartQuantityPerLine: s.maxCartQuantityPerLine,
        orderCancellationWindow: s.orderCancellationWindow
      }
    });
  } catch (err) {
    next(err);
  }
};

const updateAdminSettings = async (req, res, next) => {
  try {
    const allowedFields = [
      'storeName', 'storeEmail', 'contactPhone', 'storeAddress', 'currency', 'storeStatus',
      'freeShippingThreshold', 'standardShippingFee', 'expressShippingFee',
      'codAvailable', 'codFee', 'estimatedDeliveryDays',
      'gstPercent', 'taxIncluded', 'gstin', 'invoicePrefix',
      'lowStockThreshold', 'outOfStockMessage', 'allowBackorders', 'maxCartQuantityPerLine',
      'orderCancellationWindow', 'autoProcessOrders'
    ];

    const updates = {};
    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    let savedSettings = updates;
    if (mongoose.connection.readyState === 1) {
      const doc = await StoreSettings.findOneAndUpdate(
        {},
        { $set: updates },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();
      savedSettings = doc;
    }

    syncStoreSettingsFromObject(updates);

    await recordAdminAudit({
      req,
      action: 'settings.update',
      resourceType: 'StoreSettings',
      resourceId: 'singleton',
      before: {},
      after: updates,
      summary: `Updated store configuration settings`
    });

    res.json({ success: true, data: savedSettings });
  } catch (err) {
    next(err);
  }
};

// ── Phase 8: Categories CRUD & Admin Users / Roles ──

const getAdminCategories = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, data: store.categories || [] });
    }
    const [categories, productCounts] = await Promise.all([
      Category.find({}).sort({ displayOrder: 1, name: 1 }).lean(),
      Product.aggregate([
        { $unwind: '$categoryIds' },
        { $group: { _id: '$categoryIds', count: { $sum: 1 } } }
      ])
    ]);
    const countMap = new Map(productCounts.map((c) => [c._id.toString(), c.count]));
    const enriched = categories.map((cat) => ({
      ...cat,
      productCount: countMap.get(cat._id.toString()) || 0
    }));
    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
};

const createCategory = async (req, res, next) => {
  try {
    const {
      name,
      slug,
      description = '',
      bannerImage = '',
      cardImage = '',
      displayOrder = 0,
      isActive = true
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Category name is required.' }
      });
    }

    const finalSlug = toSlug(slug || name);
    if (!finalSlug) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Valid category slug could not be generated.' }
      });
    }

    const existing = await Category.findOne({ slug: finalSlug }).lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        error: { code: 'SLUG_EXISTS', message: `Category slug "${finalSlug}" already exists.` }
      });
    }

    const created = await Category.create({
      name: String(name).trim(),
      slug: finalSlug,
      description: String(description || ''),
      bannerImage: String(bannerImage || ''),
      cardImage: String(cardImage || ''),
      displayOrder: Number(displayOrder) || 0,
      isActive: isActive !== false
    });

    await recordAdminAudit({
      req,
      action: 'category.create',
      resourceType: 'Category',
      resourceId: created._id.toString(),
      before: {},
      after: { name: created.name, slug: created.slug, isActive: created.isActive },
      summary: `Created category "${created.name}" (/${created.slug})`
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
};

const updateCategory = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Invalid category ID.' }
      });
    }

    const existing = await Category.findById(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Category not found.' }
      });
    }

    const beforeSnap = {
      name: existing.name,
      slug: existing.slug,
      displayOrder: existing.displayOrder,
      isActive: existing.isActive
    };

    const { name, slug, description, bannerImage, cardImage, displayOrder, isActive } = req.body;
    if (name !== undefined && String(name).trim()) existing.name = String(name).trim();
    if (slug !== undefined && String(slug).trim()) {
      const nextSlug = toSlug(slug);
      if (nextSlug && nextSlug !== existing.slug) {
        const collision = await Category.findOne({ slug: nextSlug, _id: { $ne: existing._id } }).lean();
        if (collision) {
          return res.status(409).json({
            success: false,
            error: { code: 'SLUG_EXISTS', message: `Category slug "${nextSlug}" is already in use.` }
          });
        }
        existing.slug = nextSlug;
      }
    }
    if (description !== undefined) existing.description = String(description || '');
    if (bannerImage !== undefined) existing.bannerImage = String(bannerImage || '');
    if (cardImage !== undefined) existing.cardImage = String(cardImage || '');
    if (displayOrder !== undefined) existing.displayOrder = Number(displayOrder) || 0;
    if (isActive !== undefined) existing.isActive = Boolean(isActive);

    await existing.save();

    await recordAdminAudit({
      req,
      action: 'category.update',
      resourceType: 'Category',
      resourceId: existing._id.toString(),
      before: beforeSnap,
      after: {
        name: existing.name,
        slug: existing.slug,
        displayOrder: existing.displayOrder,
        isActive: existing.isActive
      },
      summary: `Updated category "${existing.name}" (/${existing.slug})`
    });

    res.json({ success: true, data: existing });
  } catch (err) {
    next(err);
  }
};

const getAdminUsers = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({
        success: true,
        data: [],
        roleCounts: { total: 0, admin: 0, staff: 0, customer: 0 }
      });
    }

    const { search = '', role = '' } = req.query;
    const filter = {};
    if (role && role !== 'all' && ['admin', 'staff', 'customer'].includes(role)) {
      filter.role = role;
    }
    if (search && search.trim()) {
      const q = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ fullName: q }, { email: q }, { phone: q }];
    }

    const [users, groupedRoles] = await Promise.all([
      User.find(filter).select('-password').sort({ role: 1, createdAt: -1 }).limit(200).lean(),
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }])
    ]);

    const roleCounts = { total: 0, admin: 0, staff: 0, customer: 0 };
    for (const row of groupedRoles) {
      if (row._id && roleCounts[row._id] !== undefined) {
        roleCounts[row._id] = row.count;
      }
      roleCounts.total += row.count;
    }

    res.json({ success: true, data: users, roleCounts });
  } catch (err) {
    next(err);
  }
};

const updateAdminUserRole = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    const allowedRoles = ['customer', 'staff', 'admin'];

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Invalid user ID.' }
      });
    }
    if (!allowedRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: `Invalid role. Allowed roles: ${allowedRoles.join(', ')}.` }
      });
    }

    const target = await User.findById(id).select('-password');
    if (!target) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'User account not found.' }
      });
    }

    if (req.user?._id && target._id.toString() === req.user._id.toString() && role !== 'admin') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'SELF_DEMOTION_FORBIDDEN',
          message: 'You cannot demote your own administrator account.'
        }
      });
    }

    if (target.role === 'admin' && role !== 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin' });
      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'LAST_ADMIN_PROTECTED',
            message: 'Cannot remove the last remaining administrator account.'
          }
        });
      }
    }

    const previousRole = target.role;
    if (previousRole !== role) {
      target.role = role;
      await target.save();

      await recordAdminAudit({
        req,
        action: 'user.role_update',
        resourceType: 'User',
        resourceId: target._id.toString(),
        before: { email: target.email, role: previousRole },
        after: { email: target.email, role },
        summary: `Changed role for ${target.email} from "${previousRole}" to "${role}"`
      });

      await createAdminNotification({
        type: 'system',
        title: `User role updated: ${target.email}`,
        message: `${req.user?.email || 'Admin'} changed ${target.email} from ${previousRole} to ${role}.`,
        severity: 'warning',
        resourceType: 'User',
        resourceId: target._id.toString(),
        link: '/admin/users'
      });
    }

    res.json({ success: true, data: target });
  } catch (err) {
    next(err);
  }
};

// ── Phase 2: Admin Global Search ──

const globalAdminSearch = async (req, res, next) => {
  try {
    const qRaw = String(req.query.q || '').trim();
    if (!qRaw) {
      return res.json({
        success: true,
        data: { products: [], orders: [], customers: [], inventory: [] }
      });
    }

    const limitNum = Math.min(10, Math.max(1, parseInt(req.query.limit, 10) || 5));
    const qRegex = new RegExp(escapeRegex(qRaw), 'i');

    if (mongoose.connection.readyState === 1) {
      const [matchedProducts, matchedOrders, matchedCustomers, matchedVariantsDirect] = await Promise.all([
        Product.find({
          $or: [{ name: qRegex }, { slug: qRegex }, { fabricType: qRegex }, { description: qRegex }]
        })
          .select('name slug fabricType status images categoryIds')
          .populate('categoryIds', 'name slug')
          .sort('-createdAt')
          .limit(limitNum)
          .lean(),
        Order.find({
          $or: [
            { orderNumber: qRegex },
            { guestEmail: qRegex },
            { 'shippingAddress.recipientName': qRegex },
            { 'shippingAddress.phone': qRegex },
            { orderStatus: qRegex }
          ]
        })
          .select('orderNumber shippingAddress.recipientName orderStatus paymentStatus totalAmount createdAt')
          .sort('-createdAt')
          .limit(limitNum)
          .lean(),
        User.find({
          role: 'customer',
          $or: [{ fullName: qRegex }, { email: qRegex }, { phone: qRegex }]
        })
          .select('fullName email phone createdAt')
          .sort('-createdAt')
          .limit(limitNum)
          .lean(),
        Variant.find({
          $or: [{ sku: qRegex }, { size: qRegex }, { 'color.name': qRegex }]
        })
          .populate('productId', 'name slug images')
          .limit(limitNum)
          .lean()
      ]);

      const prodIds = matchedProducts.map((p) => p._id);
      const prodVariants = prodIds.length
        ? await Variant.find({ productId: { $in: prodIds } })
            .select('productId sku size color price inventoryCount')
            .lean()
        : [];

      const firstVarMap = new Map();
      for (const pv of prodVariants) {
        const k = pv.productId?.toString();
        if (k && !firstVarMap.has(k)) firstVarMap.set(k, pv);
      }

      const seenVarIds = new Set();
      const inventory = [];
      const pushVariant = (v, fallbackProd = null) => {
        const vid = v._id?.toString();
        if (!vid || seenVarIds.has(vid) || inventory.length >= limitNum) return;
        seenVarIds.add(vid);
        const prodObj = (v.productId && typeof v.productId === 'object' ? v.productId : fallbackProd) || {};
        const firstImg = prodObj.images?.[0];
        inventory.push({
          _id: v._id,
          sku: v.sku,
          productName: prodObj.name || 'Product',
          productSlug: prodObj.slug || '',
          size: v.size || '',
          color: v.color?.name || 'Natural',
          availableStock: v.inventoryCount ?? 0,
          price: v.price ?? 0,
          image: typeof firstImg === 'string' ? firstImg : firstImg?.url || ''
        });
      };

      for (const v of matchedVariantsDirect) pushVariant(v);
      const prodLookup = new Map(matchedProducts.map((p) => [p._id.toString(), p]));
      for (const pv of prodVariants) {
        if (inventory.length >= limitNum) break;
        pushVariant(pv, prodLookup.get(pv.productId?.toString()));
      }

      const products = matchedProducts.map((p) => {
        const pv = firstVarMap.get(p._id.toString());
        const firstImg = p.images?.[0];
        return {
          _id: p._id,
          name: p.name,
          slug: p.slug,
          sku: pv?.sku || '',
          price: pv?.price ?? 0,
          status: p.status || 'active',
          categoryName: p.categoryIds?.[0]?.name || '',
          image: typeof firstImg === 'string' ? firstImg : firstImg?.url || ''
        };
      });

      const orders = matchedOrders.map((o) => ({
        _id: o._id,
        orderNumber: o.orderNumber,
        customerName: o.shippingAddress?.recipientName || 'Customer',
        orderStatus: o.orderStatus || 'Placed',
        paymentStatus: o.paymentStatus || 'Pending',
        totalAmount: o.totalAmount || 0,
        createdAt: o.createdAt
      }));

      return res.json({
        success: true,
        data: {
          products,
          orders,
          customers: matchedCustomers,
          inventory
        }
      });
    }

    const qLower = qRaw.toLowerCase();
    const products = (store.products || [])
      .filter((p) => p.name?.toLowerCase().includes(qLower) || p.slug?.toLowerCase().includes(qLower))
      .slice(0, limitNum)
      .map((p) => ({
        _id: p._id || p.id,
        name: p.name,
        slug: p.slug,
        sku: p.variants?.[0]?.sku || '',
        price: Math.round((p.pricePaise || 0) / 100),
        status: p.status || 'active',
        image: p.images?.[0]?.url || p.images?.[0] || ''
      }));
    const orders = (store.orders || [])
      .filter(
        (o) =>
          o.orderNumber?.toLowerCase().includes(qLower) ||
          o.customerName?.toLowerCase().includes(qLower)
      )
      .slice(0, limitNum)
      .map((o) => ({
        _id: o._id || o.id,
        orderNumber: o.orderNumber,
        customerName: o.customerName || 'Customer',
        orderStatus: o.orderStatus || 'Placed',
        totalAmount: Math.round((o.totalPaise || 0) / 100)
      }));
    const customers = (store.users || [])
      .filter(
        (u) =>
          u.role === 'customer' &&
          (u.fullName?.toLowerCase().includes(qLower) || u.email?.toLowerCase().includes(qLower))
      )
      .slice(0, limitNum)
      .map((u) => ({ _id: u._id || u.id, fullName: u.fullName, email: u.email, phone: u.phone || '' }));

    res.json({ success: true, data: { products, orders, customers, inventory: [] } });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getDashboardMetrics,
  globalAdminSearch,
  getAdminProducts,
  getMediaStatus,
  uploadMediaImages,
  updateProductImages,
  createProduct,
  updateProduct,
  publishProduct,
  archiveProduct,
  bulkUpdateProductStatus,
  bulkUpdateProductCategory,
  getAdminInventory,
  adjustStock,
  bulkAdjustStock,
  getAdminOrders,
  getAdminOrderById,
  updateAdminOrderStatus,
  updateOrderTracking,
  getAdminCustomers,
  getAdminCustomerById,
  getAdminAuditLogs,
  getAdminSettings,
  getPublicStoreSettings,
  updateAdminSettings,
  getAdminCategories,
  createCategory,
  updateCategory,
  getAdminUsers,
  updateAdminUserRole
};
