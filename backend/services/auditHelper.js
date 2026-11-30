const mongoose = require('mongoose');
const { AuditLog, AdminNotification } = require('../models');
const store = require('../services/storeService');

async function recordAdminAudit({ req, action, resourceType, resourceId, before, after, summary }) {
  const actorEmail = req?.user?.email || 'admin';
  const actorRole = req?.user?.role || 'admin';
  const msgSummary = summary || `${action} on ${resourceType} (${resourceId || ''})`;

  store.auditLogs.unshift({
    _id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    actorRole,
    actorEmail,
    action,
    resourceType,
    resourceId: resourceId ? resourceId.toString() : '',
    before: before || {},
    after: after || {},
    summary: msgSummary,
    createdAt: new Date()
  });
  store.persist();

  if (mongoose.connection.readyState === 1) {
    await AuditLog.create({
      actor: {
        userId: req?.user && mongoose.Types.ObjectId.isValid(req.user._id) ? req.user._id : undefined,
        email: actorEmail,
        role: actorRole
      },
      action,
      entityType: resourceType,
      entityId: resourceId ? resourceId.toString() : '',
      details: { before: before || {}, after: after || {}, summary: msgSummary }
    }).catch(() => {});
  }
}

async function createAdminNotification({
  type,
  title,
  message,
  severity = 'info',
  resourceType = '',
  resourceId = '',
  link = '/admin',
  dedupeKey = ''
}) {
  if (mongoose.connection.readyState !== 1) return null;
  try {
    const cleanResourceId = resourceId ? String(resourceId) : '';
    const payload = {
      type,
      title,
      message,
      severity,
      resourceType,
      resourceId: cleanResourceId,
      link
    };

    if (dedupeKey && String(dedupeKey).trim()) {
      const cleanKey = String(dedupeKey).trim();
      return await AdminNotification.findOneAndUpdate(
        { dedupeKey: cleanKey },
        { $setOnInsert: { ...payload, dedupeKey: cleanKey } },
        { upsert: true, new: true }
      );
    }

    // Prevent spammy duplicate unread stock alerts for the same SKU before admin reviews them
    if ((type === 'low_stock' || type === 'out_of_stock') && cleanResourceId) {
      const existingUnread = await AdminNotification.findOne({
        type,
        resourceId: cleanResourceId,
        isRead: false
      });
      if (existingUnread) {
        existingUnread.message = message;
        return await existingUnread.save();
      }
    }

    return await AdminNotification.create(payload);
  } catch {
    return null;
  }
}

module.exports = { recordAdminAudit, createAdminNotification };
