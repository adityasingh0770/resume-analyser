/**
 * Three permission tiers used across the system.
 *
 *  USER       - can create tickets, view/comment on their own tickets.
 *  MODERATOR  - can view/claim/update tickets routed to them by skill match,
 *               resolve/close tickets.
 *  ADMIN      - full access: manage users, reassign any ticket, view all
 *               tickets, edit moderator skill profiles.
 */
const ROLES = Object.freeze({
  USER: 'user',
  MODERATOR: 'moderator',
  ADMIN: 'admin',
});

// Simple hierarchy so `hasAtLeast` checks are easy (higher number = more access).
const ROLE_RANK = Object.freeze({
  [ROLES.USER]: 1,
  [ROLES.MODERATOR]: 2,
  [ROLES.ADMIN]: 3,
});

function hasAtLeast(role, minRole) {
  return (ROLE_RANK[role] || 0) >= (ROLE_RANK[minRole] || Infinity);
}

module.exports = { ROLES, ROLE_RANK, hasAtLeast };
