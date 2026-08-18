# Resume Analyser

A production-style resume analysis project matching the Resume Analyser self-project described in the supplied reference:

- ATS scoring with `wink-nlp` stemming + weighted keyword matching.
- Four-step React + TypeScript analysis pipeline.
- PDF/DOCX/TXT resume parsing with 15–20 keyword extraction.
- Optional AI keyword/section extraction through the backend OpenAI-compatible endpoint.
- Supabase Google OAuth.
- Resume export to PDF/DOCX and email delivery through a Node/Nodemailer API.
- Works locally without credentials using a deterministic local parser/scorer fallback.

## Run

```bash
npm install
cp .env.example .env
npm run dev
```

In another terminal, for email export:

```bash
npm run server
```

The Vite app runs at http://localhost:5173 and the API at http://localhost:8787.

## Supabase Google OAuth

1. Create a Supabase project.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env`.
3. In Supabase Auth → Providers → Google, enable Google and add the local/deployed redirect URL.
4. The app uses `signInWithOAuth({ provider: 'google' })` and falls back to guest mode if Supabase is not configured.

## Email

Configure SMTP variables in `.env`. The UI sends the generated resume as a base64 PDF attachment to `/api/email-resume`.

## AI

If `OPENAI_API_KEY` is present, `/api/ai-analyse` requests structured JSON with 15–20 skills and a short profile. If it is absent or unavailable, the app uses its local extraction engine so the demo still works.

## Build

```bash
npm run build
npm run preview
```
