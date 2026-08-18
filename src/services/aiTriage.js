const { GoogleGenerativeAI } = require('@google/generative-ai');

const VALID_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

const TRIAGE_PROMPT = `You are a support-ticket triage assistant. Read the ticket below and
respond with ONLY a compact JSON object (no markdown fences, no commentary) with this shape:

{
  "priority": "low" | "medium" | "high" | "urgent",
  "category": string,          // short category e.g. "billing", "auth", "infra", "bug", "feature-request"
  "tags": string[],            // 2-5 short keyword tags describing the issue
  "requiredSkills": string[],  // 1-4 technical/domain skills needed to resolve it, e.g. ["payments","postgres"]
  "summary": string            // one-sentence neutral summary (<160 chars)
}

Ticket subject: {{subject}}
Ticket description: {{description}}`;

let client = null;
function getClient() {
  if (!process.env.GEMINI_API_KEY) return null;
  if (!client) client = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  return client;
}

function safeParseJson(text) {
  const cleaned = text.trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
  return JSON.parse(cleaned);
}

function heuristicFallback(subject, description) {
  // Used when no GEMINI_API_KEY is configured, or the API call fails, so the
  // pipeline degrades gracefully instead of blocking ticket creation.
  const text = `${subject} ${description}`.toLowerCase();

  const urgentWords = ['down', 'outage', 'breach', 'security', 'urgent', 'cannot login', "can't login", 'data loss'];
  const highWords = ['error', 'failing', 'broken', 'blocked', 'payment', 'crash'];

  let priority = 'medium';
  if (urgentWords.some((w) => text.includes(w))) priority = 'urgent';
  else if (highWords.some((w) => text.includes(w))) priority = 'high';
  else if (text.includes('question') || text.includes('how do i')) priority = 'low';

  const skillMap = [
    { skill: 'billing', words: ['invoice', 'payment', 'charge', 'refund', 'billing'] },
    { skill: 'auth', words: ['login', 'password', 'auth', 'sso', 'token'] },
    { skill: 'infra', words: ['down', 'outage', 'server', '500', 'latency', 'infra'] },
    { skill: 'frontend', words: ['ui', 'button', 'display', 'css', 'layout'] },
    { skill: 'api', words: ['api', 'endpoint', 'rest', 'webhook'] },
    { skill: 'security', words: ['breach', 'security', 'vulnerability', 'exploit'] },
  ];
  const requiredSkills = skillMap.filter((s) => s.words.some((w) => text.includes(w))).map((s) => s.skill);

  return {
    priority,
    category: requiredSkills[0] || 'general',
    tags: requiredSkills.length ? requiredSkills : ['general'],
    requiredSkills: requiredSkills.length ? requiredSkills : ['general'],
    summary: `${subject}`.slice(0, 160),
    source: 'heuristic-fallback',
  };
}

/**
 * Classifies a ticket using Gemini. Falls back to a deterministic heuristic
 * classifier if no API key is configured or the call fails, so the
 * event-driven pipeline never gets stuck waiting on an external dependency.
 */
async function triageTicket({ subject, description }) {
  const genAI = getClient();
  if (!genAI) {
    return heuristicFallback(subject, description);
  }

  try {
    const model = genAI.getGenerativeModel({ model: process.env.GEMINI_MODEL || 'gemini-1.5-flash' });
    const prompt = TRIAGE_PROMPT.replace('{{subject}}', subject).replace('{{description}}', description);

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const parsed = safeParseJson(text);

    if (!VALID_PRIORITIES.includes(parsed.priority)) {
      throw new Error(`Model returned invalid priority: ${parsed.priority}`);
    }

    return {
      priority: parsed.priority,
      category: parsed.category || 'general',
      tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 5) : [],
      requiredSkills: Array.isArray(parsed.requiredSkills) ? parsed.requiredSkills.slice(0, 4) : [],
      summary: parsed.summary || subject,
      source: 'gemini',
    };
  } catch (err) {
    // Log and degrade gracefully rather than failing the whole ticket pipeline.
    console.error('[aiTriage] Gemini classification failed, using fallback:', err.message);
    return heuristicFallback(subject, description);
  }
}

module.exports = { triageTicket, VALID_PRIORITIES };
