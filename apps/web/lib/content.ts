import 'server-only';
import { resolve } from 'node:path';
import { validateContent, type ContentBundle, type Basemap } from '@gk-quest/content-schema';
import { loadContent } from '@gk-quest/content-schema/load';
import { mapLegend, renderMap, renderTimeline } from '@gk-quest/figures';
import { SYLLABUS } from './syllabus.ts';
import type { FactView, FigureView, LessonView, ModuleView } from './types.ts';

interface Course {
  bundle: ContentBundle;
  basemaps: Record<string, Basemap>;
  facts: Map<string, FactView>;
  sources: { id: string; pages: number; file: string }[];
}

let cache: Course | null = null;

/** Loads and validates content/ once per build. Any validation issue fails the build. */
export function course(): Course {
  if (cache) return cache;
  const root = process.env.CONTENT_DIR ?? resolve(process.cwd(), '../../content');
  const { raw, sources } = loadContent(root);
  const { bundle, issues } = validateContent(raw, sources);
  if (issues.length) throw new Error(`Content has ${issues.length} issues:\n${issues.map((i) => `${i.file}: ${i.message}`).join('\n')}`);
  const flags = new Map(bundle.flags.map((f) => [f.code, f]));
  const asked = new Map<string, FactView['asked']>();
  for (const pq of bundle.pastQuestions)
    for (const f of pq.facts) asked.set(f, [...(asked.get(f) ?? []), { bcs: pq.exam.bcs, kind: pq.exam.kind }]);
  const facts = new Map<string, FactView>();
  for (const l of bundle.lessons)
    for (const f of l.facts)
      facts.set(f.id, {
        id: f.id,
        lesson: l.id,
        module: l.module,
        kind: f.kind,
        statement: f.statement,
        prompt: f.prompt,
        answer: f.answer,
        accept: f.accept ?? [],
        sources: f.sources.map((s) => ({ doc: s.doc, page: s.page, ...(s.pageEnd ? { pageEnd: s.pageEnd } : {}), heading: s.heading })),
        quiz: f.quiz !== false,
        flags: (f.flags ?? []).map((code) => {
          const fl = flags.get(code)!;
          return { code, status: fl.status, title: fl.title, ...(fl.ruling ? { ruling: fl.ruling.decision } : {}) };
        }),
        ...(f.note ? { note: f.note } : {}),
        confusableWith: f.confusableWith ?? [],
        asked: (asked.get(f.id) ?? []).sort((a, b) => b.bcs - a.bcs),
      });
  cache = { bundle, basemaps: raw.basemaps ?? {}, facts, sources };
  return cache;
}

export function allFacts(): FactView[] {
  return [...course().facts.values()];
}

function heldIds(): Set<string> {
  return new Set(allFacts().filter((f) => !f.quiz).map((f) => f.id));
}

export function figureViews(lessonId?: string, chunkId?: string): FigureView[] {
  const { bundle, basemaps } = course();
  const disputed = heldIds();
  return bundle.figures
    .filter((g) => lessonId === undefined || g.placements.some((p) => p.lesson === lessonId && p.after === chunkId))
    .map((g) =>
      g.kind === 'map'
        ? {
            id: g.id,
            kind: 'map' as const,
            title: g.title,
            caption: g.caption,
            html: renderMap(g, basemaps[g.basemap]!, { disputed }),
            legend: mapLegend(g, { disputed }).map((r) => ({ name: r.name, fill: r.fill, ink: r.ink, outline: r.style === 'outline' })),
            attribution: basemaps[g.basemap]!.attribution,
          }
        : { id: g.id, kind: 'timeline' as const, title: g.title, caption: g.caption, html: renderTimeline(g, { disputed }), legend: [] },
    );
}

export function modules(): ModuleView[] {
  const { bundle, facts } = course();
  return SYLLABUS.map((s) => {
    const m = bundle.modules.find((x) => x.id === s.id);
    const lessons = m
      ? m.lessons.map((id) => {
          const l = bundle.lessons.find((x) => x.id === id)!;
          const ids = l.facts.map((f) => f.id);
          return { id, title: l.title, summary: l.summary, factIds: ids, asked: new Set(ids.flatMap((f) => facts.get(f)!.asked.map((a) => a.bcs))).size };
        })
      : [];
    return { id: s.id, slug: m?.slug ?? null, title: s.title, plannedLessons: s.lessons, lessons };
  });
}

export function moduleBySlug(slug: string) {
  return modules().find((m) => m.slug === slug) ?? null;
}

export function lessonView(id: string): LessonView | null {
  const { bundle, facts } = course();
  const l = bundle.lessons.find((x) => x.id === id);
  if (!l) return null;
  const m = bundle.modules.find((x) => x.id === l.module)!;
  const idx = m.lessons.indexOf(l.id);
  const nextId = m.lessons[idx + 1];
  const next = nextId ? bundle.lessons.find((x) => x.id === nextId)! : null;
  return {
    id: l.id,
    module: m.id,
    moduleSlug: m.slug,
    moduleTitle: m.title,
    order: l.order,
    title: l.title,
    summary: l.summary,
    sources: l.sources.map((s) => ({ doc: s.doc, page: s.page, ...(s.pageEnd ? { pageEnd: s.pageEnd } : {}), heading: s.heading })),
    chunks: l.chunks.map((c) => ({ id: c.id, title: c.title, body: c.body, facts: c.facts, figures: figureViews(l.id, c.id) })),
    quickRecall: l.quickRecall.map((q) => ({ fact: q.fact, prompt: q.prompt, answers: q.answers })),
    facts: l.facts.map((f) => facts.get(f.id)!),
    next: next ? { id: next.id, title: next.title } : null,
  };
}

export function sourceDocs() {
  const { sources, facts } = course();
  const cited = new Map<string, number>();
  for (const f of facts.values()) for (const s of f.sources) cited.set(s.doc, (cited.get(s.doc) ?? 0) + 1);
  return sources.map((s) => ({ id: s.id, pages: s.pages, file: s.file, citedFacts: cited.get(s.id) ?? 0 }));
}
