# Content format

```
content/
  sources/index.tsv          id, page count, PDF file name
  flags.yaml                 C/R/U flag register (open or ruled)
  past-questions/*.yaml      past BCS questions linked to lessons and facts
  modules/01-<slug>/
    module.yaml              module title, primary sources, lesson order
    lessons/1.1.yaml         one file per lesson
```

A lesson file has four parts:

- **sources**: the lesson-level page map from the Phase 1 audit.
- **chunks**: the short reading blocks shown in the lesson. Each one lists the fact cards it teaches.
- **quickRecall**: one or more typed-answer checks at the end of the lesson. Passing one moves a card to "understood".
- **facts**: the fact cards. Each card has:
  - `statement`: the claim as the slide states it
  - `prompt` and `answer`: the card's question and answer
  - `sources`: document, page and slide heading
  - optional fields: `flags`, `quiz`, `confusableWith`, `timeSensitive` and `referenceDate`, and `supplementary`

Rules (also enforced by the validator):

- Never correct a slide silently. If a claim looks wrong or two slides disagree, keep the slide's wording, add a flag code, set `quiz: false`, and register the flag in `flags.yaml` for the owner to rule on.
- Untitled slides cite the deck section in square brackets, for example `[প্রাচীন জনপদ]`.
- Text is Unicode NFC.
