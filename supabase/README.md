# Supabase

Accounts and progress sync for the web app. Signing in is optional: progress always lives in the
learner's browser, and a signed-in learner's progress is also kept here and merged across devices.

- `migrations/0001_progress.sql` creates `profiles`, `card_state` and `review_log`, with row-level
  security so each user can read and write only their own rows.
- The app uses the project URL and the **publishable** key (`apps/web/lib/account.ts`; override with
  `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). The publishable key is meant
  to be public. Never put the secret (service role) key in this repository.
- Sign-in is by email link (implicit flow, so the link also works when a mail app opens it in its
  own browser).

## How sync works

`apps/web/lib/sync.ts` (pure, unit-tested) merges two copies of progress: each card keeps its most
recent state, answer logs and lists are joined, and the newer settings win. A reset or import gives
progress a new `epoch`; a copy with a newer epoch replaces older copies instead of merging with them,
so "delete all progress" also clears the server and other devices.

The app syncs when a learner signs in, a few seconds after each change, when the tab comes back into
view, and when the device comes back online.

## Setup (once per Supabase project)

1. **SQL Editor** → New query → paste `migrations/0001_progress.sql` → Run.
2. **Authentication → URL Configuration**: Site URL `https://rzoshin.github.io/gk-quest/`; add
   redirect URLs `https://rzoshin.github.io/gk-quest/**` and `http://localhost:3000/**`.
3. Supabase's built-in email sender allows only a few sign-in emails per hour. For real use, set up
   custom SMTP under **Authentication → Emails**.
