# @gk-quest/content-schema

Schema and validator for everything under `content/`. The validator is pure (`validateContent`), and `load.ts` does the file reading.

Run it with `pnpm --filter @gk-quest/content-schema validate`. The test suite also validates the real content, so CI fails on any broken fact.

The validator checks the following:

- Every fact has at least one source (document, page and slide heading). The document must exist in `content/sources/index.tsv`, and the page must exist in that PDF.
- Text is Unicode NFC.
- Flags are registered in `content/flags.yaml`, and a fact with an open flag sets `quiz: false` until the owner rules on it.
- Time-sensitive facts carry `referenceDate`.
- Supplementary facts name their S-item and citation, and are labelled "Supplementary".
- Ids are unique, and fact and chunk ids carry their lesson number.
- Every fact appears in a chunk, and Quick Recall, confusable pairs, modules and past questions all point at things that exist.
