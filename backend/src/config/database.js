import mongoose from 'mongoose';
import { config } from './environment.js';

let connecting;

export async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose;
  connecting ||= mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 8000 })
    .finally(() => { connecting = undefined; });
  return connecting;
}
