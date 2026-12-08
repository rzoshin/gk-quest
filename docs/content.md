# Content format

```
content/
  sources/index.tsv          id, page count, PDF file name
  flags.yaml                 C/R/U flag register (open or ruled)
  past-questions/*.yaml      past BCS questions linked to lessons and facts
  modules/01-<slug>/
    module.yaml              module title, primary sources, lesson order
    figures.yaml             maps and timelines for the module (optional)
    lessons/1.1.yaml         one file per lesson
  geo/bd-districts.json      projected district basemap for map figures (see geo/README.md)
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
- Once the owner rules on a flag, mark it `status: ruled` with the ruling, apply it to the card, and keep the slide's original wording in the card's `note`. A card may stay `quiz: false` if the ruling says so.
- Untitled slides cite the deck section in square brackets, for example `[প্রাচীন জনপদ]`.
- Text is Unicode NFC.

## Figures

`figures.yaml` holds the module's illustrations. Each figure names where it appears (`placements`: lesson and the chunk it follows).

- **map**: `regions` colour basemap districts (`style: fill`, or `outline` for a sub-region hatched over another), and `markers` are labelled points given by latitude and longitude.
- **timeline**: `events` in year order (negative years are BCE), each with the date in the slides' wording.

Every region, marker and event links the fact cards it shows, so it carries their sources. A figure adds no claim of its own. Elements whose facts are held out of quizzes are drawn in orange. `packages/figures` renders them.
