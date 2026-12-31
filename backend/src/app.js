import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config/environment.js';
import apiRoutes from './routes/api.routes.js';
import authRoutes from './routes/auth.routes.js';
import taskRoutes from './routes/task.routes.js';
import noteRoutes from './routes/note.routes.js';
import assistantRoutes from './routes/assistant.routes.js';
import goalAccessRoutes from './routes/goalAccess.routes.js';
import workspaceRoutes from './routes/workspace.routes.js';
import { notFoundHandler } from './middlewares/notFound.middleware.js';
import { errorHandler } from './middlewares/error.middleware.js';

const app = express();
app.disable('x-powered-by');
if (process.env.VERCEL === '1') app.set('trust proxy', 1);

const origins = new Set([new URL(config.frontendUrl).origin]);
if (config.nodeEnv !== 'production') {
  origins.add('http://localhost:5173');
  origins.add('http://127.0.0.1:5173');
}

export const applyCors = cors({
  origin: (origin, send) => send(null, Boolean(origin && origins.has(origin))),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-File-Name', 'X-Goals-Access']
});
app.use(applyCors);
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, no-store');
  const origin = req.get('Origin');
  if (origin && !origins.has(origin) && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return res.status(403).json({ success: false, message: 'This origin cannot modify workspace data.' });
  }
  return next();
});
app.use(cookieParser());
app.use(express.json({ limit: '256kb' }));

app.get('/', (req, res) => res.json({ success: true, message: 'LIFE OS API' }));
app.use('/api', apiRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/notes', noteRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/goals/access', goalAccessRoutes);
app.use('/api', workspaceRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
