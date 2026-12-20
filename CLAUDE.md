# Ota: instructions for Claude Code

## Every session
1. Read `ota-spec-2026-11-12.md` section 15.1 (Current Status) first. Work only on the phase it names.
2. Build phases in order (spec §15). Finish and verify one phase before starting the next.
3. At the end of the session, update §15.1: phase, what's done, next action, blockers.

## Where things are
- Product spec: `ota-spec-2026-11-12.md`
- Look and feel: `design-system/MASTER.md`. Screens: `design-system/frames/` (index `frames/FRAMES.md`). Logo: `design-system/logo/`
- AI prompt templates: `docs/ai-prompts.md`
- Content format + samples: `design-system/content/`

## Stack (don't swap without asking Godwin)
Next.js 16 App Router + TypeScript, Tailwind + shadcn/ui, Supabase (Postgres, Auth, RLS), Vercel. PWA manifest + service worker. Transcription: Groq Whisper, Gladia fallback. AI: Gemini 2.5 Flash, Groq Llama fallback.

## Hard rules
- **Right or wrong is decided by code**, never by AI. Word Hunt checks the answer against `accepted_answers` (lowercase, trimmed, punctuation stripped). One-letter-off on words over 5 letters = "close". Voice answers are transcribed then checked the same way.
- **Fillers, WPM and word counts are computed by code** from the transcript. AI only gives structure score, grammar notes (max 3), a rewrite and one tip.
- **AI output is strict JSON**, validated with zod. Invalid → retry once → friendly fallback text. Never show raw model errors.
- **Never give accent feedback.**
- **API keys server-side only** (route handlers / server actions). Nothing secret in client components.
- **Audio is not stored.** Transcribe, then discard. (An adult-only opt-in comes later.)
- **RLS on every user table**: `user_id = auth.uid()`. Content tables (`words`, `clues`, `prompts`) are read-only for users.
- **Content is never generated live for games.** Clues and prompts come from the database (`reviewed = true`). AI content generation is an admin script only.
- Rate limit AI routes per user. On quota errors switch to the fallback model silently.
- Age bands exist in the schema and content tags but only `adult` is enabled. Don't build kids' flows until the spec's §6 blockers are done.
- Phone first. Every screen must work at 390px. Bottom bar hidden during game rounds.
- Ask Godwin before adding paid services, new dependencies beyond the stack, or changing the data model in §7.

## Definition of done for any phase
`npm run lint` and `npm run build` pass, the phase's "done when" in the spec is true, tested at 390px and desktop, and §15.1 is updated.
