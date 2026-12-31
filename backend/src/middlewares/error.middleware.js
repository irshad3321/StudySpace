export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = error.statusCode || error.status ||
    (error.name === 'ValidationError' || error.name === 'CastError' ? 400 : error.code === 11000 ? 409 : 500);
  const message = status >= 500 ? 'The service could not complete this request.' :
    error.code === 11000 ? 'An item with this name already exists.' :
    error.type === 'entity.too.large' ? 'The upload is too large.' :
    error.name === 'ValidationError' ? Object.values(error.errors).map((item) => item.message).join(' ') : error.message;
  if (status >= 500) console.error('LIFE OS API error:', error.name, error.code || '');
  return res.status(status).json({ success: false, message });
}
