import app, { applyCors } from '../src/app.js';
import { connectDB } from '../src/config/database.js';
import { validateConfig } from '../src/config/environment.js';

export default function handler(req, res) {
  return applyCors(req, res, async () => {
    try {
      validateConfig();
    } catch (error) {
      console.error('LIFE OS configuration error:', error.message);
      return res.status(503).json({ success: false, message: 'The backend configuration is incomplete.' });
    }
    try {
      await connectDB();
    } catch (error) {
      console.error('LIFE OS database connection failed:', error.name);
      return res.status(503).json({ success: false, message: 'The database is temporarily unavailable.' });
    }
    return app(req, res);
  });
}
