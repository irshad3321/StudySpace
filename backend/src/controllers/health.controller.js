import mongoose from 'mongoose';

export function getHealthStatus(req, res) {
  const connected = mongoose.connection.readyState === 1;
  return res.status(connected ? 200 : 503).json({
    success: connected,
    database: { status: connected ? 'connected' : 'unavailable' }
  });
}
