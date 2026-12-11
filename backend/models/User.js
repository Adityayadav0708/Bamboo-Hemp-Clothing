const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const addressSchema = new mongoose.Schema({
	recipientName: { type: String, required: true, trim: true },
	addressLine1: { type: String, required: true, trim: true },
	addressLine2: { type: String, trim: true, default: '' },
	city: { type: String, required: true, trim: true },
	state: { type: String, required: true, trim: true },
	postalCode: { type: String, required: true, trim: true },
	country: { type: String, default: 'India', trim: true },
	phone: { type: String, trim: true },
	isDefault: { type: Boolean, default: false }
});

const userSchema = new mongoose.Schema(
	{
		fullName: {
			type: String,
			required: [true, 'Full name is required'],
			trim: true
		},
		email: {
			type: String,
			required: [true, 'Email address is required'],
			unique: true,
			lowercase: true,
			trim: true,
			match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address']
		},
		password: {
			type: String,
			required: [true, 'Password is required'],
			minlength: [8, 'Password must be at least 8 characters']
		},
		phone: {
			type: String,
			trim: true,
			default: ''
		},
		role: {
			type: String,
			enum: ['customer', 'admin', 'staff'],
			default: 'customer'
		},
		addresses: [addressSchema],
		isVerified: {
			type: Boolean,
			default: true
		},
		resetPasswordTokenHash: {
			type: String,
			default: '',
			select: false
		},
		resetPasswordExpires: {
			type: Date,
			default: null,
			select: false
		}
	},
	{
		timestamps: true
	}
);

// Hash password before saving
userSchema.pre('save', async function (next) {
	if (!this.isModified('password')) return next();
	try {
		const salt = await bcrypt.genSalt(10);
		this.password = await bcrypt.hash(this.password, salt);
		next();
	} catch (err) {
		next(err);
	}
});

// Compare password method
userSchema.methods.comparePassword = async function (candidatePassword) {
	return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.models.User || mongoose.model('User', userSchema);

