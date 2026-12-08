import { z } from 'zod';

/** Bangla text must be stored in Unicode NFC (CLAUDE.md). */
export const text = z
  .string()
  .trim()
  .min(1)
  .refine((s) => s === s.normalize('NFC'), { message: 'text must be Unicode NFC' });

export const DocId = z.string().regex(/^D\d{2}$/, 'doc id like D01');
export const FlagCode = z.string().regex(/^[CRU]\d+$/, 'flag code like C17, R3 or U2');
export const SupplementaryCode = z.string().regex(/^S[1-6]$/, 'supplementary item S1–S6');
export const IsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'date like 2026-12-08')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'not a real calendar date');

export const LessonId = z.string().regex(/^\d{1,2}\.\d{1,2}$/, 'lesson id like 1.3');
export const FactId = z.string().regex(/^f\d{1,2}\.\d{1,2}\.\d{2,3}$/, 'fact id like f1.3.07');
export const ChunkId = z.string().regex(/^c\d{1,2}\.\d{1,2}\.\d{1,2}$/, 'chunk id like c1.3.2');
export const PastQuestionId = z.string().regex(/^pq-\d{1,2}-[a-z0-9-]+$/, 'past question id like pq-44-oldest-janapad');

/**
 * A pointer into a lecture PDF: document, page (range) and the slide's own heading.
 * When a slide has no title, the heading is the deck section it sits in, in square
 * brackets, e.g. "[প্রাচীন জনপদ]".
 */
export const Source = z
  .object({
    doc: DocId,
    page: z.number().int().min(1),
    pageEnd: z.number().int().min(1).optional(),
    heading: text,
  })
  .strict()
  .refine((s) => s.pageEnd === undefined || s.pageEnd >= s.page, { message: 'pageEnd must be ≥ page' });
export type Source = z.infer<typeof Source>;

export const FactKind = z.enum(['fact', 'date', 'person', 'place', 'term', 'list', 'quote']);

export const Fact = z
  .object({
    id: FactId,
    kind: FactKind,
    /** The claim exactly as the source states it (never silently corrected). */
    statement: text,
    /** Question side of the card. */
    prompt: text,
    answer: text,
    /** Other typed answers accepted for recall. */
    accept: z.array(text).optional(),
    sources: z.array(Source),
    flags: z.array(FlagCode).optional(),
    /** False keeps the card out of quizzes; required while a flag is open. */
    quiz: z.boolean().default(true),
    timeSensitive: z.boolean().optional(),
    referenceDate: IsoDate.optional(),
    supplementary: z.object({ item: SupplementaryCode, citation: text }).strict().optional(),
    confusableWith: z.array(FactId).optional(),
    note: text.optional(),
  })
  .strict();
export type Fact = z.infer<typeof Fact>;

export const Chunk = z
  .object({
    id: ChunkId,
    title: text,
    /** Markdown body shown in the lesson. */
    body: text,
    facts: z.array(FactId).min(1),
  })
  .strict();

export const QuickRecall = z
  .object({
    fact: FactId,
    prompt: text,
    answers: z.array(text).min(1),
  })
  .strict();

export const Lesson = z
  .object({
    id: LessonId,
    module: z.number().int().min(1),
    order: z.number().int().min(1),
    title: text,
    summary: text,
    /** Lesson-level page map from the Phase 1 audit. */
    sources: z.array(Source).min(1),
    chunks: z.array(Chunk).min(1),
    quickRecall: z.array(QuickRecall).min(1),
    facts: z.array(Fact).min(1),
  })
  .strict();
export type Lesson = z.infer<typeof Lesson>;

export const Module = z
  .object({
    id: z.number().int().min(1),
    slug: z.string().regex(/^[a-z0-9-]+$/),
    title: text,
    titleEn: text,
    primarySources: z.array(DocId).min(1),
    lessons: z.array(LessonId).min(1),
  })
  .strict();
export type Module = z.infer<typeof Module>;

export const PastQuestion = z
  .object({
    id: PastQuestionId,
    exam: z.object({ bcs: z.number().int().min(1).max(99), kind: z.enum(['prelim', 'written']), special: z.boolean().optional() }).strict(),
    question: text,
    source: Source,
    lesson: LessonId,
    facts: z.array(FactId).min(1),
  })
  .strict();
export type PastQuestion = z.infer<typeof PastQuestion>;

export const FlagClaim = z
  .object({ text, doc: DocId, page: z.number().int().min(1).optional(), pageEnd: z.number().int().min(1).optional() })
  .strict()
  .refine((c) => c.pageEnd === undefined || (c.page !== undefined && c.pageEnd >= c.page), {
    message: 'pageEnd needs page and must be ≥ page',
  });

export const Flag = z
  .object({
    code: FlagCode,
    title: text,
    claims: z.array(FlagClaim).min(1),
    /** For R flags: what standard references say instead. */
    reference: text.optional(),
    status: z.enum(['open', 'ruled']),
    ruling: z.object({ decision: text, date: IsoDate }).strict().optional(),
  })
  .strict()
  .refine((f) => (f.status === 'ruled') === (f.ruling !== undefined), { message: 'a ruled flag needs a ruling, an open one must not have one' });
export type Flag = z.infer<typeof Flag>;

export const FlagFile = z.object({ flags: z.array(Flag) }).strict();
export const PastQuestionFile = z.object({ pastQuestions: z.array(PastQuestion) }).strict();

/** Illustrations. Every drawn element links the facts it shows, so it inherits their sources and flags. */
export const FigureId = z.string().regex(/^fig\d+\.\d+$/, 'figure id like fig1.1');
const Placement = z.object({ lesson: LessonId, after: ChunkId }).strict();
const FigureBase = {
  id: FigureId,
  title: text,
  caption: text,
  placements: z.array(Placement).min(1),
};
const facts = z.array(FactId).min(1);

export const MapRegion = z
  .object({
    name: text,
    facts,
    /** District names as in the basemap (English). */
    districts: z.array(z.string().min(1)).min(1),
    /** fill: a janapad; outline: a sub-region drawn over another one. */
    style: z.enum(['fill', 'outline']).default('fill'),
    color: z.number().int().min(1).max(8),
    /** District to place the label in; defaults to the middle of the region's districts. */
    labelAt: z.string().min(1).optional(),
  })
  .strict();
export const MapMarker = z
  .object({
    name: text,
    facts,
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    /** Short line under the name, e.g. the present-day place. */
    note: text.optional(),
    color: z.number().int().min(1).max(8).optional(),
    /** Which side of the dot the name goes. */
    labelSide: z.enum(['left', 'right']).default('right'),
  })
  .strict();
export const MapFigure = z
  .object({ ...FigureBase, kind: z.literal('map'), basemap: z.string().regex(/^[a-z0-9-]+$/), regions: z.array(MapRegion), markers: z.array(MapMarker) })
  .strict();

export const TimelineEvent = z
  .object({
    /** Year used for ordering; negative for BCE. */
    year: z.number().int(),
    /** How the date is shown, in the slides' wording (e.g. "খ্রিস্টপূর্ব ১৫০০"). */
    when: text,
    label: text,
    facts,
  })
  .strict();
export const TimelineFigure = z
  .object({ ...FigureBase, kind: z.literal('timeline'), events: z.array(TimelineEvent).min(2) })
  .strict();

export const Figure = z.discriminatedUnion('kind', [MapFigure, TimelineFigure]);
export type Figure = z.infer<typeof Figure>;
export type MapFigure = z.infer<typeof MapFigure>;
export type TimelineFigure = z.infer<typeof TimelineFigure>;
export const FigureFile = z.object({ figures: z.array(Figure) }).strict();

/** SVG path data a basemap may hold: absolute move/line/close commands and numbers only. */
export const SAFE_PATH = /^[MLZ0-9.,\- ]+$/;

/** A projected basemap (content/geo/<name>.json). */
export interface Basemap {
  attribution: string;
  projection: { lon0: number; lat1: number; k: number; scale: number };
  width: number;
  height: number;
  country: string;
  districts: Record<string, { bn: string; d: string; c: [number, number] }>;
}
