const express = require('express');
const db = require('../config/db');
const { ROLES } = require('../config/roles');
const { authenticate, requireRole, requireOwnerOrRole } = require('../middleware/auth');
const { inngest } = require('../inngest/client');

const router = express.Router();
router.use(authenticate);

/**
 * POST /api/tickets — any authenticated user.
 * Inserts the ticket, responds immediately (201), then fires the
 * "ticket/created" event so Inngest runs AI triage + moderator assignment
 * asynchronously — the requester never waits on the Gemini round-trip.
 * body: { subject, description }
 */
router.post('/', async (req, res) => {
  const { subject, description } = req.body || {};
  if (!subject || !description) {
    return res.status(400).json({ error: 'subject and description are required' });
  }

  const ticket = db.createTicket({
    subject,
    description,
    requesterId: req.user.id,
    requesterEmail: req.user.email,
  });

  // Fire the event that kicks off async AI triage + assignment. This is
  // intentionally non-blocking for the caller: if the Inngest dev
  // server/cloud isn't reachable (e.g. running this API standalone without
  // `npx inngest-cli dev`), ticket creation still succeeds — it just stays
  // "open" until triage runs. See README "Quickstart" to wire up the
  // pipeline locally.
  try {
    await inngest.send({ name: 'ticket/created', data: { ticketId: ticket.id } });
  } catch (err) {
    console.warn(
      `[tickets] Could not publish ticket/created for ${ticket.id} (is the Inngest dev server running?): ${err.message}`
    );
  }

  return res.status(201).json({ ticket });
});

/**
 * GET /api/tickets — list tickets.
 * - users: only see their own tickets
 * - moderators: see tickets assigned to them (or all, via ?scope=all if they pass the role check on that query)
 * - admins: see everything, with optional filters
 * query: status, priority, assignedTo, scope=mine|assigned|all
 */
router.get('/', (req, res) => {
  const { status, priority } = req.query;
  const filters = { status, priority };

  if (req.user.role === ROLES.USER) {
    filters.requesterId = req.user.id;
  } else if (req.user.role === ROLES.MODERATOR && req.query.scope !== 'all') {
    filters.assignedTo = req.user.id;
  }
  // admins (or moderators explicitly requesting scope=all) get unrestricted results

  const tickets = db.listTickets(filters);
  return res.json({ tickets, count: tickets.length });
});

/** GET /api/tickets/:id — owner, assigned moderator, or admin. */
router.get('/:id', (req, res) => {
  const ticket = db.getTicket(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  const isOwner = ticket.requesterId === req.user.id;
  const isAssignee = ticket.assignedTo === req.user.id;
  const isPrivileged = req.user.role === ROLES.ADMIN;
  if (!isOwner && !isAssignee && !isPrivileged) {
    return res.status(403).json({ error: 'Insufficient permissions for this action' });
  }
  return res.json({ ticket });
});

/**
 * PATCH /api/tickets/:id/status — assigned moderator or admin only.
 * body: { status: "in_progress" | "resolved" | "closed" }
 */
router.patch(
  '/:id/status',
  requireOwnerOrRole((req) => db.getTicket(req.params.id)?.assignedTo, ROLES.ADMIN),
  (req, res) => {
    const ALLOWED = ['in_progress', 'resolved', 'closed'];
    const { status } = req.body || {};
    if (!ALLOWED.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${ALLOWED.join(', ')}` });
    }
    const ticket = db.getTicket(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const updated = db.updateTicket(ticket.id, { status });
    if (status === 'resolved' || status === 'closed') {
      if (updated.assignedTo) db.incrementModeratorLoad(updated.assignedTo, -1);
    }
    return res.json({ ticket: updated });
  }
);

/**
 * PATCH /api/tickets/:id/reassign — admin only: manually override the
 * AI/regex assignment (e.g. a moderator is on leave).
 * body: { moderatorId }
 */
router.patch('/:id/reassign', requireRole(ROLES.ADMIN), (req, res) => {
  const { moderatorId } = req.body || {};
  const ticket = db.getTicket(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  const moderator = db.findUserById(moderatorId);
  if (!moderator || moderator.role === ROLES.USER) {
    return res.status(400).json({ error: 'moderatorId must reference a moderator or admin account' });
  }

  if (ticket.assignedTo) db.incrementModeratorLoad(ticket.assignedTo, -1);
  db.incrementModeratorLoad(moderatorId, 1);
  const updated = db.updateTicket(ticket.id, { assignedTo: moderatorId, status: 'assigned' });
  return res.json({ ticket: updated });
});

module.exports = router;
