import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/load.ts';
import { parseSourceIndex, validateContent, type RawContent } from '../src/validate.ts';

const sources = parseSourceIndex('D01\t84\ta.pdf\nD26\t200\tb.pdf\n');
const src = (page = 10) => ({ doc: 'D01', page, heading: 'শিরোনাম' });
const fact = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  kind: 'fact',
  statement: 'পুণ্ড্র বাংলার সবচেয়ে প্রাচীন জনপদ।',
  prompt: 'সর্বপ্রাচীন জনপদ?',
  answer: 'পুণ্ড্র',
  sources: [src()],
  ...over,
});
const lesson = (over: Record<string, unknown> = {}) => ({
  id: '1.1',
  module: 1,
  order: 1,
  title: 'পাঠ',
  summary: 'সারাংশ',
  sources: [src()],
  chunks: [{ id: 'c1.1.1', title: 'অংশ', body: 'লেখা', facts: ['f1.1.01'] }],
  quickRecall: [{ fact: 'f1.1.01', prompt: 'প্রশ্ন', answers: ['পুণ্ড্র'] }],
  facts: [fact('f1.1.01')],
  ...over,
});
const moduleFile = { id: 1, slug: 'm1', title: 'মডিউল', titleEn: 'Module', primarySources: ['D01'], lessons: ['1.1'] };
const flags = { flags: [{ code: 'C1', title: 'x', status: 'open', claims: [{ text: 'a', doc: 'D01', page: 3 }] }] };
const raw = (l: unknown = lesson(), extra: Partial<RawContent> = {}): RawContent => ({
  modules: { 'm/module.yaml': moduleFile },
  lessons: { 'l.yaml': l },
  flags: { 'flags.yaml': flags },
  pastQuestions: {},
  ...extra,
});
const messages = (r: RawContent) => validateContent(r, sources).issues.map((i) => i.message);

describe('validateContent', () => {
  it('accepts a minimal valid lesson', () => {
    expect(messages(raw())).toEqual([]);
  });

  it('rejects a fact without a source', () => {
    expect(messages(raw(lesson({ facts: [fact('f1.1.01', { sources: [] })] })))).toContain('f1.1.01 has no source');
  });

  it('rejects pages past the end of the PDF and unknown documents', () => {
    const m = messages(raw(lesson({ facts: [fact('f1.1.01', { sources: [src(85), { doc: 'D99', page: 1, heading: 'x' }] })] })));
    expect(m.some((x) => x.includes('D01 has 84 pages'))).toBe(true);
    expect(m.some((x) => x.includes('unknown source document D99'))).toBe(true);
  });

  it('keeps a fact with an open flag out of quizzes', () => {
    const m = messages(raw(lesson({ facts: [fact('f1.1.01', { flags: ['C1'] })] })));
    expect(m).toContain('f1.1.01 has open flag C1 and must set quiz: false until it is ruled');
    const held = messages(raw(lesson({ facts: [fact('f1.1.01', { flags: ['C1'], quiz: false })] })));
    expect(held).toEqual(['Quick Recall uses f1.1.01, which is held out of quizzes']);
  });

  it('rejects unregistered flags', () => {
    const m = messages(raw(lesson({ facts: [fact('f1.1.01', { flags: ['R99'], quiz: false })] })));
    expect(m).toContain('f1.1.01 uses unregistered flag R99');
  });

  it('requires a reference date on time-sensitive facts', () => {
    expect(messages(raw(lesson({ facts: [fact('f1.1.01', { timeSensitive: true })] })))).toContain(
      'f1.1.01 is time-sensitive and needs referenceDate',
    );
  });

  it('requires the "Supplementary" label on supplementary facts', () => {
    const f = fact('f1.1.01', { sources: [], supplementary: { item: 'S1', citation: 'BBS 2024' } });
    expect(messages(raw(lesson({ facts: [f] })))).toContain('f1.1.01 is supplementary and must be labelled "Supplementary"');
  });

  it('rejects text that is not Unicode NFC', () => {
    // ো (U+09CB) decomposes to ে + া under NFD and recomposes under NFC.
    const decomposed = 'কোটিবর্ষ'.normalize('NFD');
    expect(decomposed).not.toBe('কোটিবর্ষ');
    const m = messages(raw(lesson({ facts: [fact('f1.1.01', { answer: decomposed })] })));
    expect(m.some((x) => x.includes('NFC'))).toBe(true);
  });

  it('finds facts missing from chunks, dangling links and duplicates', () => {
    const l = lesson({
      chunks: [{ id: 'c1.1.1', title: 'অংশ', body: 'লেখা', facts: ['f1.1.01', 'f1.1.09'] }],
      facts: [fact('f1.1.01'), fact('f1.1.02', { confusableWith: ['f9.9.99'] }), fact('f1.1.01')],
    });
    const m = messages(raw(l));
    expect(m).toContain('c1.1.1 lists f1.1.09, which is not a fact of this lesson');
    expect(m).toContain('f1.1.02 is not shown in any chunk');
    expect(m).toContain('f1.1.02 is confusable with unknown fact f9.9.99');
    expect(m.some((x) => x.startsWith('duplicate id f1.1.01'))).toBe(true);
  });

  it('checks past-question links', () => {
    const pq = {
      pastQuestions: [
        { id: 'pq-44-x', exam: { bcs: 44, kind: 'prelim' }, question: 'প্রশ্ন?', source: src(15), lesson: '1.1', facts: ['f1.1.07'] },
      ],
    };
    expect(messages(raw(lesson(), { pastQuestions: { 'pq.yaml': pq } }))).toContain('pq-44-x links unknown fact f1.1.07');
  });
});

describe('repository content', () => {
  it('validates with no issues', () => {
    const root = fileURLToPath(new URL('../../../content', import.meta.url));
    const { raw: r, sources: s } = loadContent(root);
    const { bundle, issues } = validateContent(r, s);
    expect(issues).toEqual([]);
    expect(bundle.lessons.length).toBeGreaterThan(0);
  });
});
