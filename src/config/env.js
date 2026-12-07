// Loads values from the .env file once and exports them in one place,
// so the rest of the code never reads process.env directly.
require('dotenv').config();

const required = ['MONGO_URI', 'REDIS_URL', 'JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing required environment variable: ${key}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
}

module.exports = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || '*',

  mongoUri: process.env.MONGO_URI,
  redisUrl: process.env.REDIS_URL,

  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || 'CreatorHub <no-reply@creatorhub.dev>',
  },

  subscriptionDays: Number(process.env.SUBSCRIPTION_DAYS) || 30,
  platformFeePercent: Number(process.env.PLATFORM_FEE_PERCENT) || 10,
  // All money is stored in paise (1 rupee = 100 paise) to avoid decimal rounding errors.
  minWithdrawalPaise: (Number(process.env.MIN_WITHDRAWAL_RUPEES) || 100) * 100,
};
