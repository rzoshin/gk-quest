import type { z } from 'zod';
import { Figure, Flag, Lesson, Module, PastQuestion, SAFE_PATH, type Basemap, type Source } from './schema.ts';

export interface SourceDoc {
  id: string;
  pages: number;
  file: string;
}

export interface Issue {
  file: string;
  message: string;
}

/** Raw parsed files, keyed by path. Loading them is the caller's job (see load.ts). */
export interface RawContent {
  modules: Record<string, unknown>;
  lessons: Record<string, unknown>;
  flags: Record<string, unknown>;
  pastQuestions: Record<string, unknown>;
  /** modules/<dir>/figures.yaml files. */
  figures?: Record<string, unknown>;
  /** Projected basemaps from content/geo, keyed by name. */
  basemaps?: Record<string, Basemap>;
  /** YAML files the loader did not recognise; each is reported as an issue. */
  unrecognized?: string[];
}

export interface ContentBundle {
  modules: Module[];
  lessons: Lesson[];
  flags: Flag[];
  pastQuestions: PastQuestion[];
  figures: Figure[];
}

/** Parses the source index (tab-separated: id, page count, file name). */
export function parseSourceIndex(tsv: string): SourceDoc[] {
  return tsv
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [id = '', pages = '', file = ''] = l.split('\t');
      return { id, pages: Number(pages), file };
    });
}

function parseAll<T>(schema: z.ZodType<T>, files: Record<string, unknown>, issues: Issue[], pick?: (v: unknown) => unknown[]): T[] {
  const out: T[] = [];
  for (const [file, raw] of Object.entries(files)) {
    const items = pick ? pick(raw) : [raw];
    items.forEach((item, i) => {
      const r = schema.safeParse(item);
      if (r.success) out.push(r.data);
      else for (const e of r.error.issues) issues.push({ file, message: `${pick ? `[${i}] ` : ''}${e.path.join('.') || '(root)'}: ${e.message}` });
    });
  }
  return out;
}

/**
 * Validates every content file and the links between them. Pure: takes parsed
 * data and the source index, returns the typed bundle and a list of issues.
 */
export function validateContent(raw: RawContent, sources: SourceDoc[]): { bundle: ContentBundle; issues: Issue[] } {
  const issues: Issue[] = [];
  const list = (key: string) => (v: unknown) => {
    const arr = (v as Record<string, unknown> | null)?.[key];
    return Array.isArray(arr) ? arr : [v];
  };
  const bundle: ContentBundle = {
    modules: parseAll(Module, raw.modules, issues),
    lessons: parseAll(Lesson, raw.lessons, issues),
    flags: parseAll(Flag, raw.flags, issues, list('flags')),
    pastQuestions: parseAll(PastQuestion, raw.pastQuestions, issues, list('pastQuestions')),
    figures: parseAll(Figure, raw.figures ?? {}, issues, list('figures')),
  };

  for (const f of raw.unrecognized ?? []) issues.push({ file: f, message: 'YAML file in an unrecognised place; it was not validated' });

  const docs = new Map<string, SourceDoc>();
  for (const s of sources) {
    if (!/^D\d{2}$/.test(s.id)) issues.push({ file: 'sources/index.tsv', message: `bad document id "${s.id}"` });
    if (!Number.isInteger(s.pages) || s.pages < 1) issues.push({ file: 'sources/index.tsv', message: `${s.id}: page count must be a positive whole number` });
    if (docs.has(s.id)) issues.push({ file: 'sources/index.tsv', message: `duplicate document id ${s.id}` });
    docs.set(s.id, s);
  }
  const checkSource = (file: string, where: string, s: { doc: string; page?: number | undefined; pageEnd?: number | undefined }) => {
    const doc = docs.get(s.doc);
    if (!doc) return issues.push({ file, message: `${where}: unknown source document ${s.doc}` });
    for (const p of [s.page, s.pageEnd]) {
      if (p !== undefined && !(p <= doc.pages)) issues.push({ file, message: `${where}: ${s.doc} has ${doc.pages} pages, cited page ${p}` });
    }
  };

  const flagCodes = new Map<string, Flag>();
  for (const f of bundle.flags) {
    if (flagCodes.has(f.code)) issues.push({ file: 'flags', message: `duplicate flag ${f.code}` });
    flagCodes.set(f.code, f);
    f.claims.forEach((c, i) => checkSource('flags', `${f.code} claim ${i}`, c));
  }

  const seen = new Map<string, string>();
  const unique = (id: string, file: string) => {
    const prev = seen.get(id);
    if (prev) issues.push({ file, message: `duplicate id ${id} (also in ${prev})` });
    else seen.set(id, file);
  };

  const factLesson = new Map<string, string>();
  const lessonsById = new Map<string, Lesson>();
  for (const lesson of bundle.lessons) {
    const file = `lesson ${lesson.id}`;
    unique(lesson.id, file);
    lessonsById.set(lesson.id, lesson);
    lesson.sources.forEach((s, i) => checkSource(file, `sources[${i}]`, s));
    for (const fact of lesson.facts) {
      unique(fact.id, file);
      factLesson.set(fact.id, lesson.id);
      if (!fact.id.startsWith(`f${lesson.id}.`)) issues.push({ file, message: `${fact.id} does not belong to lesson ${lesson.id}` });
    }
  }

  for (const lesson of bundle.lessons) {
    const file = `lesson ${lesson.id}`;
    const own = new Set(lesson.facts.map((f) => f.id));
    const inChunks = new Set<string>();
    for (const chunk of lesson.chunks) {
      unique(chunk.id, file);
      if (!chunk.id.startsWith(`c${lesson.id}.`)) issues.push({ file, message: `${chunk.id} does not belong to lesson ${lesson.id}` });
      for (const id of chunk.facts) {
        if (!own.has(id)) issues.push({ file, message: `${chunk.id} lists ${id}, which is not a fact of this lesson` });
        inChunks.add(id);
      }
    }
    for (const qr of lesson.quickRecall) {
      const fact = lesson.facts.find((f) => f.id === qr.fact);
      if (!fact) issues.push({ file, message: `Quick Recall points at unknown fact ${qr.fact}` });
      else if (!fact.quiz) issues.push({ file, message: `Quick Recall uses ${qr.fact}, which is held out of quizzes` });
    }
    for (const fact of lesson.facts) {
      const where = fact.id;
      if (!inChunks.has(fact.id)) issues.push({ file, message: `${where} is not shown in any chunk` });
      if (fact.sources.length === 0 && !fact.supplementary) issues.push({ file, message: `${where} has no source` });
      fact.sources.forEach((s: Source, i) => checkSource(file, `${where} sources[${i}]`, s));
      if (fact.supplementary && !fact.statement.includes('Supplementary') && !fact.note?.includes('Supplementary'))
        issues.push({ file, message: `${where} is supplementary and must be labelled "Supplementary"` });
      if (fact.timeSensitive && !fact.referenceDate) issues.push({ file, message: `${where} is time-sensitive and needs referenceDate` });
      for (const code of fact.flags ?? []) {
        const flag = flagCodes.get(code);
        if (!flag) issues.push({ file, message: `${where} uses unregistered flag ${code}` });
        else if (flag.status === 'open' && fact.quiz) issues.push({ file, message: `${where} has open flag ${code} and must set quiz: false until it is ruled` });
      }
      for (const other of fact.confusableWith ?? []) {
        if (!factLesson.has(other)) issues.push({ file, message: `${where} is confusable with unknown fact ${other}` });
      }
    }
  }

  const moduleIds = new Set<number>();
  const slugs = new Set<string>();
  for (const m of bundle.modules) {
    const file = `module ${m.id}`;
    if (moduleIds.has(m.id)) issues.push({ file, message: `duplicate module id ${m.id}` });
    if (slugs.has(m.slug)) issues.push({ file, message: `duplicate module slug ${m.slug}` });
    moduleIds.add(m.id);
    slugs.add(m.slug);
    m.primarySources.forEach((d) => checkSource(file, 'primarySources', { doc: d }));
    m.lessons.forEach((id, i) => {
      const l = lessonsById.get(id);
      if (!l) issues.push({ file, message: `lists unknown lesson ${id}` });
      else {
        if (l.module !== m.id) issues.push({ file, message: `lesson ${id} says module ${l.module}` });
        if (l.order !== i + 1) issues.push({ file, message: `lesson ${id} has order ${l.order}, expected ${i + 1}` });
      }
    });
  }
  for (const l of bundle.lessons) {
    if (!bundle.modules.some((m) => m.lessons.includes(l.id))) issues.push({ file: `lesson ${l.id}`, message: 'not listed in any module' });
  }

  for (const pq of bundle.pastQuestions) {
    const file = 'past-questions';
    unique(pq.id, file);
    checkSource(file, pq.id, pq.source);
    if (!lessonsById.has(pq.lesson)) issues.push({ file, message: `${pq.id} links unknown lesson ${pq.lesson}` });
    for (const f of pq.facts) {
      if (factLesson.get(f) === undefined) issues.push({ file, message: `${pq.id} links unknown fact ${f}` });
      else if (factLesson.get(f) !== pq.lesson) issues.push({ file, message: `${pq.id} links ${f}, which is not in lesson ${pq.lesson}` });
    }
  }

  for (const fig of bundle.figures) {
    const file = `figure ${fig.id}`;
    unique(fig.id, file);
    for (const p of fig.placements) {
      const l = lessonsById.get(p.lesson);
      if (!l) issues.push({ file, message: `placed in unknown lesson ${p.lesson}` });
      else if (!l.chunks.some((c) => c.id === p.after)) issues.push({ file, message: `placed after ${p.after}, which is not a chunk of lesson ${p.lesson}` });
    }
    const elements: { name: string; facts: string[] }[] = fig.kind === 'map' ? [...fig.regions, ...fig.markers] : fig.events.map((e) => ({ name: e.label, facts: e.facts }));
    for (const el of elements) {
      for (const f of el.facts) if (factLesson.get(f) === undefined) issues.push({ file, message: `"${el.name}" links unknown fact ${f}` });
    }
    if (fig.kind === 'map') {
      const base = raw.basemaps?.[fig.basemap];
      if (!base) issues.push({ file, message: `unknown basemap ${fig.basemap}` });
      else {
        const paths: [string, string][] = [['(country)', base.country], ...Object.entries(base.districts).map(([k, v]): [string, string] => [k, v.d])];
        for (const [name, d] of paths)
          if (!SAFE_PATH.test(d)) issues.push({ file, message: `basemap ${fig.basemap}: path for ${name} has characters other than M, L, Z and numbers` });
        for (const r of fig.regions)
          for (const d of [...r.districts, ...(r.labelAt ? [r.labelAt] : [])]) if (!base.districts[d]) issues.push({ file, message: `"${r.name}": district ${d} is not in basemap ${fig.basemap}` });
      }
    } else {
      fig.events.forEach((e, i) => {
        const prev = fig.events[i - 1];
        if (prev && e.year < prev.year) issues.push({ file, message: `"${e.label}" (${e.year}) is out of order` });
      });
    }
  }

  return { bundle, issues };
}
