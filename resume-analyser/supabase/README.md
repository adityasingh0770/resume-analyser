# Supabase setup

The app only needs Supabase Auth for Google OAuth; resume text is not stored by default.

In Supabase Dashboard:
- Authentication → Providers → Google → Enable.
- Add your Google OAuth client ID/secret.
- Add `http://localhost:5173` as a redirect URL for local development.
- For production, add the deployed origin and use that origin in `signInWithOAuth`.

The application intentionally keeps resume parsing client-side. This makes the default flow privacy-friendly and avoids storing resumes in a database.
