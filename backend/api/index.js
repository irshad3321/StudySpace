import app, { applyCors } from '../src/app.js';
import { connectDB } from '../src/config/database.js';
import { validateConfig } from '../src/config/environment.js';

export default function handler(req, res) {
  return applyCors(req, res, async () => {
    try {
      validateConfig();
      await connectDB();
    } catch {
      return res.status(503).json({ success: false, message: 'The database is temporarily unavailable.' });
    }
    return app(req, res);
  });
}
