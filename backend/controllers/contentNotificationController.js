const mongoose = require('mongoose');
const {
  AdminNotification,
  StoreContent,
  NewsletterSubscriber,
  CustomerInquiry
} = require('../models');
const { recordAdminAudit, createAdminNotification } = require('../services/auditHelper');

function escapeRegex(str = '') {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const DEFAULT_CONTENT = {
  heroEyebrow: 'Conscious Essentials',
  heroHeading: 'Wear That\nCares',
  heroDescription:
    'Discover everyday essentials crafted from organic bamboo and heritage hemp — breathable, anti-odor, and built for the Indian climate.',
  heroImage: '/images/home/hero_couple.jpg',
  heroPrimaryCtaLabel: 'Shop T-Shirts',
  heroPrimaryCtaHref: '/category/bamboo-tshirts',
  heroSecondaryCtaLabel: 'Shop Innerwear',
  heroSecondaryCtaHref: '/category/mens-innerwear',
  announcementText:
    '🌿 Free Shipping on Orders Over ₹999  |  Tervana Everyday Essentials  |  100% Skin-Friendly',
  announcementActive: true,
  promoBanners: [],
  featuredProductSlugs: [],
  featuredCategorySlugs: []
};

// ── Notifications ──
const getAdminNotifications = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, data: { notifications: [], unreadCount: 0 } });
    }

    const { unreadOnly, filter: filterMode, type, limit = 50 } = req.query;
    const filter = {};
    if (unreadOnly === 'true' || filterMode === 'unread') filter.isRead = false;
    if (type && type !== 'all') filter.type = type;

    const [notifications, unreadCount] = await Promise.all([
      AdminNotification.find(filter)
        .sort('-createdAt')
        .limit(Math.min(100, Number(limit) || 50))
        .lean(),
      AdminNotification.countDocuments({ isRead: false })
    ]);

    res.json({ success: true, data: { notifications, unreadCount } });
  } catch (err) {
    next(err);
  }
};

const getUnreadNotificationCount = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, data: { unreadCount: 0 } });
    }
    const unreadCount = await AdminNotification.countDocuments({ isRead: false });
    res.json({ success: true, data: { unreadCount } });
  } catch (err) {
    next(err);
  }
};

const markNotificationRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Invalid notification ID.' } });
    }
    const updated = await AdminNotification.findByIdAndUpdate(
      id,
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    ).lean();
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

const markAllNotificationsRead = async (req, res, next) => {
  try {
    await AdminNotification.updateMany(
      { isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    res.json({ success: true, message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
};

// ── Storefront Content / CMS ──
async function fetchStoreContentDoc() {
  if (mongoose.connection.readyState !== 1) return DEFAULT_CONTENT;
  const doc = await StoreContent.findOne({}).lean();
  return doc ? { ...DEFAULT_CONTENT, ...doc } : DEFAULT_CONTENT;
}

const getPublicContent = async (req, res, next) => {
  try {
    const content = await fetchStoreContentDoc();
    res.json({ success: true, data: content });
  } catch (err) {
    next(err);
  }
};

const getAdminContent = async (req, res, next) => {
  try {
    const content = await fetchStoreContentDoc();
    res.json({ success: true, data: content });
  } catch (err) {
    next(err);
  }
};

const updateAdminContent = async (req, res, next) => {
  try {
    const allowed = [
      'heroEyebrow',
      'heroHeading',
      'heroDescription',
      'heroImage',
      'heroPrimaryCtaLabel',
      'heroPrimaryCtaHref',
      'heroSecondaryCtaLabel',
      'heroSecondaryCtaHref',
      'announcementText',
      'announcementActive',
      'promoBanners',
      'featuredProductSlugs',
      'featuredCategorySlugs'
    ];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    let saved = { ...DEFAULT_CONTENT, ...updates };
    if (mongoose.connection.readyState === 1) {
      saved = await StoreContent.findOneAndUpdate(
        {},
        { $set: updates },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();
    }

    await recordAdminAudit({
      req,
      action: 'content.update',
      resourceType: 'StoreContent',
      resourceId: 'singleton',
      before: {},
      after: updates,
      summary: `Updated homepage hero / announcement CMS content`
    });

    res.json({ success: true, data: saved });
  } catch (err) {
    next(err);
  }
};

// ── Newsletter Subscribers ──
const subscribeNewsletter = async (req, res, next) => {
  try {
    const { email, source = 'homepage' } = req.body;
    const cleanEmail = String(email || '').toLowerCase().trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_EMAIL', message: 'Please provide a valid email address.' }
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(201).json({
        success: true,
        data: { email: cleanEmail, status: 'active', offline: true }
      });
    }

    const sub = await NewsletterSubscriber.findOneAndUpdate(
      { email: cleanEmail },
      { $set: { email: cleanEmail, status: 'active', source } },
      { upsert: true, new: true }
    ).lean();

    res.status(201).json({ success: true, data: sub });
  } catch (err) {
    next(err);
  }
};

const getAdminSubscribers = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, data: [] });
    }
    const { search } = req.query;
    const filter = {};
    if (search && search.trim()) {
      filter.email = new RegExp(escapeRegex(search.trim()), 'i');
    }
    const subs = await NewsletterSubscriber.find(filter).sort('-createdAt').limit(500).lean();
    res.json({ success: true, data: subs });
  } catch (err) {
    next(err);
  }
};

// ── Customer Inquiries ──
const submitInquiry = async (req, res, next) => {
  try {
    const { name, email, subject, message } = req.body;
    if (!name || !email || !message) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Name, email, and message are required.' }
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(201).json({
        success: true,
        data: { name, email, subject: subject || 'General Inquiry', message, status: 'new' }
      });
    }

    const inquiry = await CustomerInquiry.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      subject: String(subject || 'General Inquiry').trim(),
      message: String(message).trim()
    });

    await createAdminNotification({
      type: 'customer_inquiry',
      title: `New inquiry: ${inquiry.subject}`,
      message: `From ${inquiry.name} (${inquiry.email})`,
      severity: 'info',
      resourceType: 'CustomerInquiry',
      resourceId: inquiry._id,
      link: '/admin/content'
    });

    res.status(201).json({ success: true, data: inquiry });
  } catch (err) {
    next(err);
  }
};

const getAdminInquiries = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, data: [] });
    }
    const { status, search } = req.query;
    const filter = {};
    if (status && status !== 'all') filter.status = status;
    if (search && search.trim()) {
      const q = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: q }, { email: q }, { subject: q }, { message: q }];
    }
    const inquiries = await CustomerInquiry.find(filter).sort('-createdAt').limit(200).lean();
    res.json({ success: true, data: inquiries });
  } catch (err) {
    next(err);
  }
};

const updateInquiryStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, adminNotes } = req.body;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Invalid inquiry ID.' } });
    }

    const updates = {};
    if (status && ['new', 'in_progress', 'resolved'].includes(status)) {
      updates.status = status;
      if (status === 'resolved') updates.resolvedAt = new Date();
    }
    if (adminNotes !== undefined) updates.adminNotes = adminNotes;

    const updated = await CustomerInquiry.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true }
    ).lean();
    if (!updated) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Inquiry not found.' } });
    }

    await recordAdminAudit({
      req,
      action: 'inquiry.update',
      resourceType: 'CustomerInquiry',
      resourceId: updated._id,
      before: {},
      after: updates,
      summary: `Updated inquiry "${updated.subject}" status to ${updated.status}`
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getAdminNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
  getPublicContent,
  getAdminContent,
  updateAdminContent,
  subscribeNewsletter,
  getAdminSubscribers,
  submitInquiry,
  getAdminInquiries,
  updateInquiryStatus
};
