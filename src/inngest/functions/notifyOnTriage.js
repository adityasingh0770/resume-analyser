const { inngest } = require('../client');
const db = require('../../config/db');

/**
 * Demonstrates decoupled fan-out: this function does nothing to do with AI
 * or assignment logic, it just reacts to "ticket/triaged" independently
 * (e.g. to notify a moderator, ping Slack, log SLA start time, etc.). Add as
 * many subscribers as you like to the same event without touching the
 * triage pipeline itself.
 */
const notifyOnTriage = inngest.createFunction(
  { id: 'notify-on-ticket-triaged', retries: 2 },
  { event: 'ticket/triaged' },
  async ({ event, step }) => {
    await step.run('log-notification', async () => {
      const { ticketId, priority, assignment } = event.data;
      const ticket = db.getTicket(ticketId);
      if (!ticket) return;

      if (assignment?.assigned) {
        console.log(
          `[notify] Ticket ${ticketId} ("${ticket.subject}") — priority ${priority} — assigned to moderator ${assignment.moderatorId}`
        );
      } else {
        console.log(
          `[notify] Ticket ${ticketId} ("${ticket.subject}") — priority ${priority} — NO moderator match, needs manual triage`
        );
      }
    });

    return { notified: true };
  }
);

module.exports = { notifyOnTriage };
