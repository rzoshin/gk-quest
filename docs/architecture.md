# Architecture (Phase 2 spec, awaiting approval)

## Layers
- **Content**: YAML + MDX in `content/`, one folder per lesson. A build step validates the content and publishes it to Postgres.
- **Database**: Supabase. It holds content tables (source_docs, source_pages, modules, lessons, chunks, fact_cards, fact_sources, fact_flags, relations, entities), question tables (question_items, past_questions, exam_blueprints) and per-user progress (profiles, card_state, review_log), with row-level security on all user tables.
- **Memory Engine**: `packages/memory-engine`. Pure TypeScript functions wrapping ts-fsrs. It has no database access.
- **App**: Next.js (App Router), TypeScript, Tailwind and Radix.

## Confidence to grade

| Answer | Confidence | Grade | Extra rule |
| --- | --- | --- | --- |
| Wrong | any | Again | Re-queued after 3–5 items; goes to the Vault |
| Right | Guessed | Hard | Counts as a lapse for mastery |
| Right | Unsure | Good | Interval capped at 0.7 |
| Right | Sure, over 15 s | Good | |
| Right | Sure, under 15 s | Easy | |

Desired retention is 0.90. In exam mode, intervals are capped at the exam date, and retention rises to 0.95 in the last 14 days.

## Mastery states

| State | Reached when |
| --- | --- |
| Not started | The card has never been shown |
| Learning | The card is seen for the first time |
| Understood | Correct in Quick Recall (Sure or Unsure) |
| Recalling | Correct at least 1 day after the last review |
| Retained | Correct with Sure after an interval of 7 or more days |
| Mastered | Correct with Sure after 21 or more days, 2 or more question types passed, and no lapse in the last 2 reviews |

A wrong or Guessed answer drops the card one state, but never below Learning. A card with 3 or more lapses is a leech: it goes to the Stubborn Facts shelf and gets an alternative explanation.

## Content build rules

The build fails if any of these is missing:

- a source (doc, page and heading) for every fact
- a reference date for every time-sensitive fact
- a fact for every question to point at

Questions on facts with unresolved conflicts are not served. Every build produces a coverage report of uncited PDF pages.
