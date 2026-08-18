/**
 * Optional convenience script — since the DB is in-memory, this only
 * documents the shape of a typical setup call sequence. Prefer calling the
 * live HTTP API (see README "Quickstart") so data lives in the same process
 * your server is running. This file is safe to ignore / delete.
 */
console.log(`
This project uses an in-memory store, so seed data must be created through
the running server (in-memory state can't be shared across processes).

Quick setup via curl, after "npm run dev":

  1) Register an admin, then promote yourself via a second admin account,
     OR for local testing just register a user and manually flip its role
     in src/config/db.js's initial state, OR use the /api/users/:id/role
     endpoint from an existing admin.

  2) Register a moderator account, then (as admin) set their skills:
     PUT /api/users/:id/skills   { "skills": ["billing","refunds"], "maxLoad": 5 }

  3) Register a normal user and POST /api/tickets to see the pipeline run.

See README.md for the full walkthrough.
`);
