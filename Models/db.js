import 'dotenv/config';
import { Sequelize, Op } from 'sequelize';

const DATABASE_URL = process.env.DATABASE_URL || 'postgres://localhost:5432/netcord';
const useSSL = process.env.DB_SSL === 'true' || /neon\.tech|sslmode=require/.test(DATABASE_URL);

export const sequelize = new Sequelize(DATABASE_URL, {
  dialect: 'postgres',
  logging: process.env.DB_LOGGING === 'true' ? console.log : false,
  dialectOptions: {
    keepAlive: true,
    ...(useSSL ? { ssl: { require: true, rejectUnauthorized: false } } : {}),
  },
  pool: {
    max: Number(process.env.DB_POOL_MAX || 5),
    min: Number(process.env.DB_POOL_MIN || 0),
    idle: Number(process.env.DB_POOL_IDLE_MS || 30000),
    acquire: Number(process.env.DB_POOL_ACQUIRE_MS || 60000),
  },
  retry: {
    max: Number(process.env.DB_RETRY_MAX || 3),
    match: [
      /SequelizeConnectionError/,
      /SequelizeConnectionRefusedError/,
      /SequelizeConnectionTimedOutError/,
      /SequelizeHostNotFoundError/,
      /SequelizeHostNotReachableError/,
      /ECONNRESET/,
      /ETIMEDOUT/,
      /timeout expired/i,
    ],
  },
});

export { Sequelize, Op };
