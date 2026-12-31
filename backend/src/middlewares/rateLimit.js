// Per-process limits protect the app in development and single-instance deployments.
export function rateLimit({ limit, windowMs, key = (req) => req.ip }) {
  const buckets = new Map();
  let sweepAt = 0;

  return (req, res, next) => {
    const now = Date.now();
    if (now >= sweepAt) {
      for (const [id, bucket] of buckets) if (bucket.until <= now) buckets.delete(id);
      sweepAt = now + windowMs;
    }
    const id = String(key(req));
    let bucket = buckets.get(id);
    if (!bucket || bucket.until <= now) {
      bucket = { until: now + windowMs, count: 0 };
      buckets.set(id, bucket);
    }
    if (bucket.count >= limit) {
      res.set('Retry-After', String(Math.ceil((bucket.until - now) / 1000)));
      return res.status(429).json({ success: false, message: 'Too many requests. Try again later.' });
    }
    bucket.count += 1;
    next();
  };
}
