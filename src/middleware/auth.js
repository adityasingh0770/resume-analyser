const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { hasAtLeast } = require('../config/roles');

/**
 * Verifies the Bearer JWT on the request, attaches the decoded user to
 * `req.user`, and rejects the request otherwise.
 */
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = db.findUserById(payload.sub);
    if (!user) return res.status(401).json({ error: 'User no longer exists' });

    req.user = { id: user.id, email: user.email, role: user.role, name: user.name };
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * RBAC guard. Usage: requireRole('moderator') allows moderator + admin
 * (rank-based), or requireRole(['admin']) for an exact allow-list when you
 * pass an array.
 */
function requireRole(minRoleOrList) {
  const isList = Array.isArray(minRoleOrList);

  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });

    const allowed = isList
      ? minRoleOrList.includes(req.user.role)
      : hasAtLeast(req.user.role, minRoleOrList);

    if (!allowed) {
      return res.status(403).json({ error: 'Insufficient permissions for this action' });
    }
    return next();
  };
}

/** Allows access if the requester owns the resource OR meets the min role. */
function requireOwnerOrRole(getOwnerId, minRole) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    const ownerId = getOwnerId(req);
    if (req.user.id === ownerId || hasAtLeast(req.user.role, minRole)) return next();
    return res.status(403).json({ error: 'Insufficient permissions for this action' });
  };
}

module.exports = { authenticate, requireRole, requireOwnerOrRole };
