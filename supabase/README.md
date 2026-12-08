# Supabase

Accounts and progress sync for the web app. Signing in is optional: progress always lives in the
learner's browser, and a signed-in learner's progress is also kept here and merged across devices.

- `migrations/0001_progress.sql` creates `profiles`, `card_state` and `review_log`, with row-level
  security so each user can read and write only their own rows, and `sync_push()`, which applies a
  whole sync in one transaction and refuses it if another device wrote since it was read.
- `test/` runs the migration on plain Postgres with a stand-in auth schema (CI job `database`).
- The app uses the project URL and the **publishable** key (`apps/web/lib/account.ts`; override with
  `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). The publishable key is meant
  to be public. Never put the secret (service role) key in this repository.
- Sign-in is by email (PKCE): the link only completes in the browser that asked for it, so a
  crafted link cannot sign a visitor into someone else's account. If the link opens in another
  browser or app, the learner types the 6-digit code from the same email instead.

## How sync works

`apps/web/lib/sync.ts` (pure, unit-tested) decides what both sides should hold, without comparing
device clocks:

- Copies of the same run of progress are merged: each card keeps its most advanced state, answers
  and confusions are joined by their ids, and the more recently changed settings win.
- Reset and import start a new run (`epoch`) and mark it pending. The next sync replaces the server
  copy, and other devices then follow the server's run instead of merging their old one.
- A browser that has never synced adds its progress to the account. A browser last synced with a
  different account takes the server copy, so one account's progress never flows into another.

Each sync reads the server copy with its `version`, then writes through `sync_push()`. If another
device wrote in between, the write is refused and the app reads, merges and tries again. The app
syncs on sign-in, a few seconds after each change, when the tab comes back into view and when the
device comes back online; failed syncs retry with growing delays, and each request times out after
20 seconds.

The server keeps every answer in `review_log` as the learner's full history; the app downloads only
the most recent 2000.

## Setup (once per Supabase project)

1. **SQL Editor** → New query → paste `migrations/0001_progress.sql` → Run.
2. **Authentication → URL Configuration**: Site URL `https://rzoshin.github.io/gk-quest/`; add
   redirect URLs `https://rzoshin.github.io/gk-quest/**` and `http://localhost:3000/**`.
3. Optional, needs custom SMTP (step 4): in the **Magic Link** email template add
   `Your code: {{ .Token }}`, so a link opened in another browser or app can be replaced by the code.
   Until then, learners open the link in the browser where they asked for it.
4. Supabase's built-in email sender allows only a few sign-in emails per hour. For real use, set up
   custom SMTP under **Authentication → Emails**.
