# GK Quest

A BCS-focused learning platform for Bangladesh Affairs (বাংলাদেশ বিষয়াবলি), built around the GK Memory Engine: spaced repetition with confidence ratings, a Memory Vault, Daily Quests, and six mastery states.

## Status

| Phase | State |
| --- | --- |
| 1. Source analysis (audit, syllabus, plan) | Approved 2026-12-08 |
| 2. Product architecture | Approved 2026-12-08 |
| 3. UX/UI | Clickable mockups approved 2026-12-08 |
| 4. Learning engine | Done: `packages/memory-engine` |
| 5. Content | Module 1 pilot done (with map and timeline); modules 2–16 to follow |
| 6. Full application | Not started |
| 7. QA and launch | Not started |

The web app comes in Phase 6. Content format: [docs/content.md](docs/content.md).

## Ground rules

- The uploaded lecture PDFs (D01–D31) are the sole curriculum authority. See [content/sources/index.tsv](content/sources/index.tsv).
- Every fact cites its source PDF, page and original slide heading.
- Supplementary material is labelled as such and needs owner approval.
- Flagged facts keep the PDF's wording and show a "Flagged" tag until the owner rules on them.
- Time-sensitive facts carry a reference date.

## Planned layout

```
apps/web/                 Next.js app
packages/memory-engine/   scheduler (ts-fsrs), mastery, Daily Quest, recommender
packages/content-schema/  content types and validators
content/                  lessons, facts, questions, past BCS questions (YAML + MDX)
supabase/                 migrations and row-level security
scripts/                  OCR, page-image export, publish, coverage report
docs/                     specs and decisions
```

See [docs/architecture.md](docs/architecture.md) and [docs/syllabus.md](docs/syllabus.md).
