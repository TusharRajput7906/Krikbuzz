const requestTimestampsByUser = new Map();
const windowMs = 10_000;
const maxRequests = 5;

export const chatRateLimit = (req, res, next) => {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (requestTimestampsByUser.get(req.user.id) ?? []).filter(
    (timestamp) => timestamp > cutoff
  );

  if (timestamps.length >= maxRequests) {
    requestTimestampsByUser.set(req.user.id, timestamps);
    return res.status(429).json({
      error: "Rate limit exceeded: max 5 messages per 10 seconds",
    });
  }

  timestamps.push(now);
  requestTimestampsByUser.set(req.user.id, timestamps);
  next();
};
