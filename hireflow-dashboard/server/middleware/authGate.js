'use strict';

/**
 * Optional local auth gate.
 * If APP_PASSWORD is not set, middleware is a no-op.
 * If set, clients must send:
 *   - header: x-app-password: <value>
 *   OR
 *   - header: authorization: Bearer <value>
 */
function authGate(req, res, next) {
  const required = process.env.APP_PASSWORD;
  if (!required) return next();

  const fromHeader = req.headers['x-app-password'];
  const auth = req.headers.authorization || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const provided = fromHeader || bearer;

  if (provided && provided === required) return next();
  return res.status(401).json({
    error: 'Unauthorized',
    code: 'AUTH_REQUIRED',
  });
}

module.exports = { authGate };

