const db = require('../config/db');

/**
 * Turns a moderator's skill string (e.g. "billing, refunds") into a single
 * case-insensitive regex that matches any of those skills as whole words,
 * tolerating hyphens/spaces (e.g. "auth" matches "auth", "Auth-flow", "OAuth"
 * partial-boundary cases are intentionally excluded via \b word boundaries).
 */
function buildSkillRegex(skills) {
  const escaped = skills
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return null;
  return new RegExp(`\\b(${escaped.join('|')})\\b`, 'i');
}

/**
 * Scores every moderator against a ticket's required skills / tags / category
 * using regex matching, and returns the best available candidate — preferring
 * more skill matches, then lower current load (simple round-robin tiebreak).
 */
function findBestModerator(ticket) {
  const candidates = db.listModeratorProfiles();
  if (!candidates.length) return null;

  const haystackParts = [
    ...(ticket.requiredSkills || []),
    ...(ticket.tags || []),
    ticket.category || '',
  ].filter(Boolean);
  const haystack = haystackParts.join(' ');

  let best = null;
  let bestScore = -1;

  for (const mod of candidates) {
    const regex = buildSkillRegex(mod.skills);
    if (!regex) continue;

    let matches = 0;
    for (const part of haystackParts) {
      if (regex.test(part)) matches += 1;
    }
    // Also credit a match against the combined haystack (covers multi-word skills).
    if (matches === 0 && regex.test(haystack)) matches = 1;

    if (matches === 0) continue;
    if (mod.activeTickets >= mod.maxLoad) continue; // at capacity, skip

    // Score favors more matches, then penalizes current load.
    const score = matches * 100 - mod.activeTickets;
    if (score > bestScore) {
      bestScore = score;
      best = mod;
    }
  }

  return best; // null if nobody matches / everyone is at capacity
}

module.exports = { buildSkillRegex, findBestModerator };
