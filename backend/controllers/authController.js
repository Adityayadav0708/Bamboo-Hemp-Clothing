const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { User } = require('../models');
const store = require('../services/storeService');
const { JWT_SECRET } = require('../middleware/auth');
const { formatAddresses } = require('./customerController');
const { createAdminNotification } = require('../services/auditHelper');
const { sendPasswordResetEmail } = require('../services/emailService');

function hashResetToken(rawToken = '') {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

const signToken = (user) => {
  const id = user._id ? user._id.toString() : user.id;
  return jwt.sign(
    { userId: id, role: user.role || 'customer', email: user.email },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

function formatUserResponse(user) {
  return {
    _id: user._id ? user._id.toString() : user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role || 'customer',
    phone: user.phone || '',
    addresses: formatAddresses(user.addresses || [])
  };
}

const register = async (req, res, next) => {
  try {
    const { fullName, email, password, phone } = req.body;
    if (!fullName || !email || !password) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Full name, email address, and password are required.' }
      });
    }

    if (password.length < 8) {
      return res.status(422).json({
        success: false,
        error: { code: 'WEAK_PASSWORD', message: 'Password must be at least 8 characters in length.' }
      });
    }

    const cleanEmail = email.toLowerCase().trim();

    if (mongoose.connection.readyState === 1) {
      const existing = await User.findOne({ email: cleanEmail });
      if (existing) {
        return res.status(409).json({
          success: false,
          error: { code: 'ACCOUNT_EXISTS', message: 'An account with this email address already exists.' }
        });
      }

      const user = await User.create({
        fullName: fullName.trim(),
        email: cleanEmail,
        password,
        phone: phone || '',
        role: 'customer'
      });

      await createAdminNotification({
        type: 'new_customer',
        title: `New customer registered: ${user.fullName}`,
        message: `${user.email} created an account`,
        severity: 'info',
        resourceType: 'User',
        resourceId: user._id,
        link: '/admin/customers'
      });

      const token = signToken(user);
      return res.status(201).json({
        success: true,
        data: { token, user: formatUserResponse(user) }
      });
    }

    const user = store.createUser({ fullName, email: cleanEmail, password, phone });
    const token = signToken(user);

    return res.status(201).json({
      success: true,
      data: { token, user: formatUserResponse(user) }
    });
  } catch (err) {
    if (err.message && err.message.includes('already exists')) {
      return res.status(409).json({
        success: false,
        error: { code: 'ACCOUNT_EXISTS', message: err.message }
      });
    }
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Email and password are required.' }
      });
    }

    const cleanEmail = email.toLowerCase().trim();

    if (mongoose.connection.readyState === 1) {
      const user = await User.findOne({ email: cleanEmail });
      if (user) {
        const isMatch = await user.comparePassword(password);
        if (isMatch) {
          const token = signToken(user);
          return res.json({
            success: true,
            data: { token, user: formatUserResponse(user) }
          });
        }
      }
    }

    const user = store.getUserByEmail(cleanEmail);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email address or password.' }
      });
    }

    const hash = user.passwordHash || user.password;
    const isMatch = hash ? bcrypt.compareSync(password, hash) : false;
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email address or password.' }
      });
    }

    const token = signToken(user);
    return res.json({
      success: true,
      data: { token, user: formatUserResponse(user) }
    });
  } catch (err) {
    next(err);
  }
};

const getMe = async (req, res) => {
  return res.json({
    success: true,
    data: {
      user: formatUserResponse(req.user)
    }
  });
};

const updateProfile = async (req, res, next) => {
  try {
    const { fullName, phone } = req.body;
    if (fullName !== undefined && fullName.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_NAME', message: 'Full name must be at least 2 characters.' }
      });
    }

    const userId = req.user._id ? req.user._id.toString() : req.user.id;

    if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(userId)) {
      const updates = {};
      if (fullName !== undefined) updates.fullName = fullName.trim();
      if (phone !== undefined) updates.phone = phone.trim();

      const updatedUser = await User.findByIdAndUpdate(
        userId,
        { $set: updates },
        { new: true, runValidators: true }
      ).select('-password');

      if (updatedUser) {
        return res.json({
          success: true,
          data: { user: formatUserResponse(updatedUser) }
        });
      }
    }

    const updated = store.updateUserProfile(userId, { fullName, phone });
    if (!updated) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'User profile not found.' }
      });
    }

    return res.json({
      success: true,
      data: { user: formatUserResponse(updated) }
    });
  } catch (err) {
    next(err);
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body || {};
    const cleanEmail = String(email || '').toLowerCase().trim();
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Please provide a valid registered email address.' }
      });
    }

    const genericMessage =
      'If an account exists for that email address, we have sent password reset instructions.';
    const clientBase = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const isProd = process.env.NODE_ENV === 'production';

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    let matchedUser = null;
    if (mongoose.connection.readyState === 1) {
      matchedUser = await User.findOneAndUpdate(
        { email: cleanEmail },
        { $set: { resetPasswordTokenHash: tokenHash, resetPasswordExpires: expiresAt } },
        { new: false }
      );
    }

    if (!matchedUser) {
      matchedUser = store.setUserResetToken(cleanEmail, tokenHash, expiresAt);
    }

    let devResetUrl = null;
    let emailSent = false;
    if (matchedUser) {
      const resetUrl = `${clientBase}/reset-password?token=${encodeURIComponent(rawToken)}`;
      const emailRes = await sendPasswordResetEmail({
        to: cleanEmail,
        fullName: matchedUser.fullName || 'Customer',
        resetUrl,
        expiresMinutes: 15
      });
      emailSent = Boolean(emailRes?.sent);

      if (!isProd && !emailSent) {
        devResetUrl = resetUrl;
        console.log(`[Auth] Password reset link (${cleanEmail}): ${resetUrl}`);
      }
    }

    return res.json({
      success: true,
      message: genericMessage,
      data: {
        emailSent,
        ...(!isProd && devResetUrl ? { devResetUrl } : {})
      }
    });
  } catch (err) {
    next(err);
  }
};

const verifyResetToken = async (req, res, next) => {
  try {
    const token = String(req.query.token || '').trim();
    if (!token) {
      return res.json({ success: true, data: { valid: false } });
    }

    const tokenHash = hashResetToken(token);
    const now = new Date();
    let valid = false;

    if (mongoose.connection.readyState === 1) {
      const found = await User.findOne({
        resetPasswordTokenHash: tokenHash,
        resetPasswordExpires: { $gt: now }
      })
        .select('_id')
        .lean();
      if (found) valid = true;
    }

    if (!valid && store.findUserByResetToken(tokenHash)) {
      valid = true;
    }

    return res.json({ success: true, data: { valid } });
  } catch (err) {
    next(err);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body || {};
    const cleanToken = String(token || '').trim();
    if (!cleanToken) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Reset token is required.' }
      });
    }
    if (!password || String(password).length < 8) {
      return res.status(422).json({
        success: false,
        error: { code: 'WEAK_PASSWORD', message: 'New password must be at least 8 characters long.' }
      });
    }

    const tokenHash = hashResetToken(cleanToken);
    let updated = false;

    if (mongoose.connection.readyState === 1) {
      const user = await User.findOne({
        resetPasswordTokenHash: tokenHash,
        resetPasswordExpires: { $gt: new Date() }
      }).select('+resetPasswordTokenHash +resetPasswordExpires');

      if (user) {
        user.password = String(password);
        user.resetPasswordTokenHash = '';
        user.resetPasswordExpires = null;
        await user.save();
        updated = true;
      }
    }

    if (!updated) {
      const storeUser = store.resetUserPasswordByToken(tokenHash, String(password));
      if (storeUser) updated = true;
    }

    if (!updated) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_OR_EXPIRED_TOKEN',
          message: 'This password reset link is invalid or has expired. Please request a new one.'
        }
      });
    }

    return res.json({
      success: true,
      message: 'Your password has been reset successfully. You can now sign in with your new password.'
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  register,
  login,
  getMe,
  updateProfile,
  forgotPassword,
  verifyResetToken,
  resetPassword
};
