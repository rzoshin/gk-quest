# GK Quest: working rules

- Curriculum authority: the lecture PDFs listed in `content/sources/index.tsv`. Never add topics or facts from outside them unless they are approved supplementary items (S1–S6), which must be labelled "Supplementary" and cite their own source.
- Every fact needs `sources` (doc, page, original heading). Never silently change a PDF claim. Use a flag (C/R/U codes from the Phase 1 audit) and wait for the owner's ruling.
- Time-sensitive facts need `reference_date`.
- Do not commit slide images, OCR dumps or PDFs. This repository is public, so they stay in project files.
- Bangla text is stored in Unicode NFC.
- The memory engine stays pure (no I/O) and fully unit-tested.
- Work proceeds phase by phase. Each phase needs owner approval before the next one starts.
