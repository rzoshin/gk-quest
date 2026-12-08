# @gk-quest/web

The GK Quest app: Next.js (App Router), React and Tailwind. Every page is prerendered from `content/` at build time, and the build fails if the content validator reports any issue.

| Path | Page |
| --- | --- |
| `/` | Landing |
| `/start` | Onboarding: goal, exam date, daily minutes |
| `/today` | Daily Quest from the memory engine, module mastery, Memory Vault counts |
| `/learn`, `/learn/:module`, `/learn/:module/:lesson` | Course, lesson list, lesson player with figures and Quick Recall |
| `/review`, `/review/vault` | Review session (`?mode=due|new|vault|practice`), Vault shelves |
| `/exam` | 30-question mock (18 min, 0.5 negative marking, optional) and a 10-question drill |
| `/practice/chronology` | Order events from the module timelines |
| `/explore` | All maps and timelines |
| `/progress`, `/settings`, `/sources` | Mastery and results, profile and data export, source list |

## How it works

- **Questions**: 4-option MCQs whose wrong options are other facts' answers with the same answer shape (a year or period, Latin script, or other text). Facts of the same kind come first, and other kinds of the same shape only fill in when a kind has too few answers (`lib/questions.ts`), so no option is invented. Facts held out of quizzes never appear. Without three wrong options a card falls back to typed recall.
- **Scheduling**: every answer goes through `@gk-quest/memory-engine` (`lib/progress.ts`). Wrong answers return after 4 items; only the first answer in a session moves the schedule.
- **Storage**: progress lives in the browser (`localStorage`), with export and import in Settings.
- **Accounts and sync** (optional): sign in by email link in Settings, and progress is kept in Supabase and merged across devices (`lib/account.ts` for the network part, `lib/sync.ts` for the pure merge). See `supabase/README.md`. Visitors who never sign in never download the account code.

## Commands

```bash
pnpm dev
pnpm build                 # STATIC_EXPORT=1 BASE_PATH=/gk-quest for a static site
pnpm test                  # unit tests (vitest)
pnpm typecheck
pnpm e2e --trace off       # Playwright + axe; set PW_CHROMIUM_PATH to use a local Chromium
```
