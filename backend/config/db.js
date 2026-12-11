const dns = require('dns');
const mongoose = require('mongoose');

const CONNECT_OPTIONS = {
	serverSelectionTimeoutMS: 5000,
};

const connectDB = async () => {
	const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/bamboo_hemp';

	try {
		const conn = await mongoose.connect(uri, CONNECT_OPTIONS);
		console.log(`[MongoDB] Successfully connected to database: ${conn.connection.host}/${conn.connection.name}`);
		return conn;
	} catch (error) {
		const isSrvDnsError =
			uri.startsWith('mongodb+srv://') &&
			/querySrv|ECONNREFUSED|ETIMEOUT|ESERVFAIL/i.test(error.message || '');

		if (isSrvDnsError) {
			try {
				dns.setServers(['8.8.8.8', '1.1.1.1']);
				const conn = await mongoose.connect(uri, CONNECT_OPTIONS);
				console.log(`[MongoDB] Connected via public DNS fallback: ${conn.connection.host}/${conn.connection.name}`);
				return conn;
			} catch (retryError) {
				error = retryError;
			}
		}

		console.warn(`[MongoDB Warning] Could not connect to MongoDB at ${uri}: ${error.message}`);
		console.warn(`[MongoDB Info] Make sure your MongoDB service is running, or set MONGODB_URI in backend/.env`);
		return null;
	}
};

module.exports = connectDB;
