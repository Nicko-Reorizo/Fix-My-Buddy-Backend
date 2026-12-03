import process from 'node:process';

export function errorHandler(err, _req, res, _next) {
  const status = err.status || 500;
  if (process.env.NODE_ENV !== 'test') console.error('[API Error]', err.message);
  return res.status(status).json({
    error: status === 500 ? 'Internal server error.' : err.message,
  });
}
