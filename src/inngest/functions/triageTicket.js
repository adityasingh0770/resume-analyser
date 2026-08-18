const { inngest } = require('../client');
const db = require('../../config/db');
const { triageTicket } = require('../../services/aiTriage');
const { findBestModerator } = require('../../services/moderatorAssignment');

/**
 * Event-driven triage pipeline.
 *
 * Triggered by "ticket/created" (emitted from the REST layer right after a
 * ticket is inserted, so the client gets an immediate 201 response without
 * waiting on the Gemini call). Each `step.run` is its own retryable,
 * independently-logged unit of work — if Gemini classification fails,
 * Inngest retries just that step; the ticket record is never left partially
 * updated.
 */
const triageAndAssign = inngest.createFunction(
  { id: 'triage-and-assign-ticket', retries: 3 },
  { event: 'ticket/created' },
  async ({ event, step }) => {
    const { ticketId } = event.data;

    // Step 1: mark ticket as actively being triaged.
    await step.run('mark-triaging', async () => {
      db.updateTicket(ticketId, { status: 'triaging' });
    });

    // Step 2: call Gemini (with heuristic fallback) to classify the ticket.
    const triage = await step.run('ai-classify', async () => {
      const ticket = db.getTicket(ticketId);
      if (!ticket) throw new Error(`Ticket ${ticketId} not found`);
      return triageTicket({ subject: ticket.subject, description: ticket.description });
    });

    // Step 3: persist the triage result onto the ticket.
    await step.run('persist-triage', async () => {
      db.updateTicket(ticketId, {
        priority: triage.priority,
        category: triage.category,
        tags: triage.tags,
        requiredSkills: triage.requiredSkills,
        triage,
        status: 'assigning',
      });
    });

    // Step 4: regex-match required skills against moderator profiles.
    const assignment = await step.run('assign-moderator', async () => {
      const ticket = db.getTicket(ticketId);
      const moderator = findBestModerator(ticket);
      if (moderator) {
        db.updateTicket(ticketId, { assignedTo: moderator.userId, status: 'assigned' });
        db.incrementModeratorLoad(moderator.userId, 1);
        return { assigned: true, moderatorId: moderator.userId };
      }
      // No skill match / everyone at capacity — leave it in the unassigned queue.
      db.updateTicket(ticketId, { status: 'unassigned' });
      return { assigned: false };
    });

    // Step 5: emit a follow-up event other functions (notifications, SLA
    // timers, analytics) can subscribe to independently.
    await step.sendEvent('emit-triaged-event', {
      name: 'ticket/triaged',
      data: { ticketId, priority: triage.priority, assignment },
    });

    return { ticketId, triage, assignment };
  }
);

module.exports = { triageAndAssign };
