import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Load server/.env regardless of the folder where the command is launched.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

export const env = {
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/bymap_moderation',
  mongoTestUri:
    process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/bymap_moderation_test',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  moderatorEmail: process.env.MODERATOR_EMAIL || '',
  moderatorPassword: process.env.MODERATOR_PASSWORD || ''
};
