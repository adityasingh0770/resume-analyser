const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { ROLES } = require('../config/roles');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  });
}

/**
 * POST /api/auth/register
 * body: { name, email, password, role? }
 * `role` defaults to "user" and can only be escalated by an admin via
 * PATCH /api/users/:id/role (see routes/users.js) — you can't self-assign
 * admin at signup.
 */
router.post('/register', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'name, email, and password are required' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'password must be at least 8 characters' });
  }
  if (db.findUserByEmail(email)) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  // Bootstrap convenience: the very first account created on a fresh instance
  // becomes an admin (there's otherwise no way to promote anyone). Every
  // subsequent registration defaults to the lowest tier, "user".
  const isFirstAccount = db.listUsers().length === 0;

  const passwordHash = await bcrypt.hash(password, 10);
  const user = db.createUser({
    name,
    email,
    passwordHash,
    role: isFirstAccount ? ROLES.ADMIN : ROLES.USER,
  });

  const token = signToken(user);
  return res.status(201).json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
});

/**
 * POST /api/auth/login
 * body: { email, password }
 */
router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  const user = db.findUserByEmail(email);
  if (!user) return res.status(401).json({ error: 'Invalid email or password' });

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return res.status(401).json({ error: 'Invalid email or password' });

  const token = signToken(user);
  return res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
});

/** GET /api/auth/me — returns the authenticated user's profile. */
router.get('/me', authenticate, (req, res) => {
  return res.json({ user: req.user });
});

module.exports = router;
