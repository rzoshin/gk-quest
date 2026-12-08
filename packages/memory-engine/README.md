# @gk-quest/memory-engine

The pure scheduling core of GK Quest. It has no I/O, no database access and no content, and every function returns new state without mutating its input.

| Module | Does |
| --- | --- |
| `grading.ts` | Turns an answer plus confidence (Sure/Unsure/Guessed) into an FSRS grade and an interval factor |
| `mastery.ts` | Moves a card between the 6 mastery states |
| `review.ts` | `applyAnswer()`: schedules one answer and updates mastery, lapses, leech flag and Vault outcome. Handles exam mode |
| `scheduler.ts` | The `MemoryScheduler` port |
| `fsrs.ts` | Adapter for [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) |
| `vault.ts` | Memory Vault shelves and confusion pairs |
| `rollup.ts` | Lesson and module mastery |
| `quest.ts` | Daily Quest builder |
| `recommend.ts` | Scores candidate activities to pick "what next" |

All rules and thresholds follow the Phase 2 spec (see `docs/architecture.md`), and each one is exported as a named constant.

```bash
pnpm --filter @gk-quest/memory-engine test
pnpm --filter @gk-quest/memory-engine typecheck
```

ts-fsrs 6 declares Node 24 or later. Tests also pass on Node 22, but deploy on Node 24 (see `.nvmrc`).
