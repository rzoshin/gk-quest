import { fileURLToPath } from 'node:url';
import { validateContent, type MapFigure, type TimelineFigure } from '@gk-quest/content-schema';
import { loadContent } from '@gk-quest/content-schema/load';
import { describe, expect, it } from 'vitest';
import { mapLegend, project, renderMap, renderTimeline } from '../src/index.ts';

const root = fileURLToPath(new URL('../../../content', import.meta.url));
const { raw, sources } = loadContent(root);
const { bundle } = validateContent(raw, sources);
const base = raw.basemaps!['bd-districts']!;
const map = bundle.figures.find((f): f is MapFigure => f.kind === 'map')!;
const timeline = bundle.figures.find((f): f is TimelineFigure => f.kind === 'timeline')!;

describe('renderMap', () => {
  it('draws every district, the region labels and the attribution', () => {
    const svg = renderMap(map, base);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.match(/<path /g)!.length).toBeGreaterThanOrEqual(Object.keys(base.districts).length + 1);
    for (const r of map.regions) expect(svg).toContain(`>${r.name}<`);
    for (const m of map.markers) expect(svg).toContain(`>${m.name}<`);
    expect(svg).toContain('geoBoundaries');
  });

  it('marks regions that show a disputed fact', () => {
    const r = map.regions[0]!;
    const svg = renderMap(map, base, { disputed: new Set([r.facts[0]!]) });
    expect(svg).toContain(`${r.name} ⚑`);
    expect(mapLegend(map, { disputed: new Set([r.facts[0]!]) })[0]!.disputed).toBe(true);
  });

  it('projects places to the right side of the country', () => {
    const [xDhaka] = project(base, 90.4, 23.8);
    const [xTamluk] = project(base, 87.92, 22.3);
    expect(xTamluk).toBeLessThan(xDhaka);
  });

  it('refuses basemap path data that could carry markup', () => {
    const [name, d] = Object.entries(base.districts)[0]!;
    const bad = { ...base, districts: { ...base.districts, [name]: { ...d, d: 'M0 0"/><script>alert(1)</script><path d="' } } };
    expect(() => renderMap(map, bad)).toThrow(/unexpected characters/);
    const { issues } = validateContent({ ...raw, basemaps: { 'bd-districts': bad } }, sources);
    expect(issues.some((i) => i.message.includes('characters other than'))).toBe(true);
  });

  it('escapes text', () => {
    const svg = renderMap({ ...map, title: 'a<b>&"' }, base);
    expect(svg).toContain('a&lt;b&gt;&amp;&quot;');
  });
});

describe('renderTimeline', () => {
  it('lists every event in order with era headings', () => {
    const html = renderTimeline(timeline);
    const pos = timeline.events.map((e) => html.indexOf(e.label.replace(/"/g, '&quot;')));
    expect(pos.every((p) => p > 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    expect(html).toContain('খ্রিস্টপূর্ব যুগ');
  });

  it('puts Mughal-period years under their own era heading', () => {
    const html = renderTimeline({ ...timeline, events: [{ year: 1610, when: '১৬১০', label: 'x', facts: [] }] });
    expect(html).toContain('আফগান ও মোগল যুগ');
    expect(html).not.toContain('সুলতানি যুগ');
  });

  it('splits the British Raj (to 1947) from the Pakistan period (1948-1970)', () => {
    const html = renderTimeline({
      ...timeline,
      events: [
        { year: 1947, when: '১৯৪৭', label: 'a', facts: [] },
        { year: 1948, when: '১৯৪৮', label: 'b', facts: [] },
        { year: 1970, when: '১৯৭০', label: 'c', facts: [] },
        { year: 1971, when: '১৯৭১', label: 'd', facts: [] },
      ],
    });
    expect(html.indexOf('ব্রিটিশ রাজ (১৮৫৮-১৯৪৭)')).toBeLessThan(html.indexOf('>a<'));
    expect(html.indexOf('পাকিস্তান আমল (১৯৪৮-১৯৭০)')).toBeGreaterThan(html.indexOf('>a<'));
    expect(html.indexOf('পাকিস্তান আমল (১৯৪৮-১৯৭০)')).toBeLessThan(html.indexOf('>b<'));
    expect(html.indexOf('স্বাধীনতা ও পরবর্তী যুগ')).toBeGreaterThan(html.indexOf('>c<'));
    expect(html.indexOf('স্বাধীনতা ও পরবর্তী যুগ')).toBeLessThan(html.indexOf('>d<'));
  });

  it('splits company rule (1757-1857) from the British Raj', () => {
    const html = renderTimeline({
      ...timeline,
      events: [
        { year: 1757, when: '১৭৫৭', label: 'a', facts: [] },
        { year: 1857, when: '১৮৫৭', label: 'b', facts: [] },
        { year: 1858, when: '১৮৫৮', label: 'c', facts: [] },
      ],
    });
    expect(html).toContain('কোম্পানি শাসন (১৭৫৭-১৮৫৭)');
    expect(html).toContain('ব্রিটিশ রাজ (১৮৫৮-১৯৪৭)');
    expect(html).not.toContain('আফগান ও মোগল যুগ');
    expect(html.indexOf('কোম্পানি শাসন')).toBeLessThan(html.indexOf('>a<'));
    expect(html.indexOf('ব্রিটিশ রাজ')).toBeGreaterThan(html.indexOf('>b<'));
  });

  it('marks disputed events', () => {
    const e = timeline.events[0]!;
    expect(renderTimeline(timeline, { disputed: new Set(e.facts) })).toContain('মতভেদ আছে');
    expect(renderTimeline(timeline)).not.toContain('মতভেদ আছে');
  });
});
