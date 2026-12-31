import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const onVercel = process.env.VERCEL === '1';

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || (onVercel ? 'production' : 'development'),
  frontendUrl: process.env.FRONTEND_URL || (onVercel ? 'https://studyspace-zeta.vercel.app' : 'http://localhost:5173'),
  mongodbUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  mailKey: process.env.RESEND_API_KEY,
  mailFrom: process.env.RESET_EMAIL_FROM,
  groqKey: process.env.GROQ_API_KEY?.trim(),
  groqModel: process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-20b',
  aiKey: process.env.OPENAI_API_KEY,
  aiModel: process.env.OPENAI_MODEL
};

export function validateConfig() {
  if (!config.mongodbUri) throw new Error('MONGODB_URI must be configured.');
  if (!config.jwtSecret || Buffer.byteLength(config.jwtSecret) < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 bytes.');
  }
}
