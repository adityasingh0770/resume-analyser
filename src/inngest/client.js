const { Inngest } = require('inngest');

// The Inngest client is what the rest of the app uses to *send* events
// (e.g. "ticket/created"). The functions in ./functions *receive* them.
// This decouples ticket ingestion (the REST endpoint) from AI triage and
// moderator assignment, which can be slow / rate-limited / retried
// independently without blocking the HTTP response.
const inngest = new Inngest({ id: 'ai-ticket-system' });

module.exports = { inngest };
