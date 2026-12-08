// Central configuration: every environment-dependent value is read here, once.
require('dotenv').config();

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET must be set in production');
}

// Railway supplies MYSQL_URL; locally we use discrete DB_* settings.
const dbUrl = process.env.MYSQL_URL || process.env.DATABASE_URL;

module.exports = {
  isProduction,
  port: Number(process.env.PORT) || 3000,
  sessionSecret: process.env.SESSION_SECRET || 'dev-only-secret',
  allowedOrigin: process.env.ALLOWED_ORIGIN || null,
  bcryptCost: process.env.NODE_ENV === 'test' ? 4 : 12, // low cost only to keep tests fast
  db: dbUrl
    ? {
        uri: dbUrl,
        // MySQL 8 password exchange without TLS needs the server's public key. Enable only when the
        // database is reached over an already-encrypted private network (Railway's internal network).
        allowPublicKeyRetrieval: process.env.DB_ALLOW_KEY_RETRIEVAL === 'true',
      }
    : {
        host: process.env.DB_HOST || '127.0.0.1',
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'projectmanager',
      },
};
