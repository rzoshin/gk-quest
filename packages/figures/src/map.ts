import { SAFE_PATH, type Basemap, type MapFigure } from '@gk-quest/content-schema';
import { DISPUTED, PALETTE, esc } from './palette.ts';

export interface RenderOptions {
  /** Facts with an open flag; elements that show them are drawn as disputed. */
  disputed?: ReadonlySet<string>;
}

/** Path data goes into markup unescaped, so anything but M/L/Z commands and numbers is refused. */
function safePath(d: string): string {
  if (!SAFE_PATH.test(d)) throw new Error('basemap path data has unexpected characters');
  return d;
}

export function project(base: Basemap, lon: number, lat: number): [number, number] {
  const { lon0, lat1, k, scale } = base.projection;
  return [Math.round((lon - lon0) * k * scale * 10) / 10, Math.round((lat1 - lat) * scale * 10) / 10];
}

const centre = (pts: [number, number][]): [number, number] => [
  pts.reduce((a, p) => a + p[0], 0) / pts.length,
  pts.reduce((a, p) => a + p[1], 0) / pts.length,
];

/**
 * Draws a map figure as a standalone SVG string. Pure: everything it needs is passed in.
 * Regions are drawn district by district; "outline" regions are hatched over the fills.
 */
export function renderMap(fig: MapFigure, base: Basemap, opts: RenderOptions = {}): string {
  const disputed = (facts: string[]) => facts.some((f) => opts.disputed?.has(f));
  // Frame: Bangladesh plus every marker, with a margin.
  const pts = fig.markers.map((m) => project(base, m.lon, m.lat));
  // Rough label extents (about 10 units per character) so names stay inside the frame.
  const reach = fig.markers.map((m, i) => {
    const w = 16 + 13 * Math.max(m.name.length, (m.note ?? '').length * 0.75);
    return [pts[i]![0] + (m.labelSide === 'left' ? -w : w), pts[i]![1]] as [number, number];
  });
  const nums = (base.country.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const outline = nums.flatMap((v, i) => (i % 2 ? [] : [[v, nums[i + 1] ?? 0] as [number, number]]));
  const all = [...outline, ...pts, ...reach];
  const pad = 40;
  const x0 = Math.max(0, Math.min(...all.map((p) => p[0])) - pad);
  const y0 = Math.max(0, Math.min(...all.map((p) => p[1])) - pad);
  const x1 = Math.min(base.width, Math.max(...all.map((p) => p[0])) + pad);
  const y1 = Math.min(base.height, Math.max(...all.map((p) => p[1])) + pad);
  const vb = `${x0} ${y0} ${Math.round(x1 - x0)} ${Math.round(y1 - y0)}`;

  const owner = new Map<string, number>();
  for (const r of fig.regions) if (r.style === 'fill') for (const d of r.districts) owner.set(d, r.color);

  const defs: string[] = [];
  const layers: string[] = [];
  // Base districts.
  for (const [name, d] of Object.entries(base.districts)) {
    const c = owner.get(name);
    const fill = c ? PALETTE[c]!.fill : '#f4f1ea';
    layers.push(`<path d="${safePath(d.d)}" fill="${fill}" stroke="#ffffff" stroke-width="1.2"><title>${esc(d.bn)}</title></path>`);
  }
  layers.push(`<path d="${safePath(base.country)}" fill="none" stroke="#5f5a50" stroke-width="1.6"/>`);
  // Outline regions as hatching.
  for (const r of fig.regions.filter((r) => r.style === 'outline')) {
    const ink = PALETTE[r.color]!.ink;
    const id = `hatch-${fig.id.replace('.', '-')}-${r.color}`;
    defs.push(
      `<pattern id="${id}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="${ink}" stroke-width="2.2" opacity="0.55"/></pattern>`,
    );
    for (const d of r.districts) layers.push(`<path d="${safePath(base.districts[d]!.d)}" fill="url(#${id})" stroke="${ink}" stroke-width="1.4" stroke-dasharray="5 4"/>`);
  }
  // Region labels.
  const labels: string[] = [];
  const label = (x: number, y: number, text: string, ink: string, size: number, dispute: boolean) =>
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="${size}" font-weight="700" fill="${dispute ? DISPUTED : ink}" stroke="#fff" stroke-width="4" paint-order="stroke" stroke-linejoin="round">${esc(text)}${dispute ? ' ⚑' : ''}</text>`;
  for (const r of fig.regions) {
    const at = r.labelAt ? base.districts[r.labelAt]!.c : centre(r.districts.map((d) => base.districts[d]!.c));
    labels.push(label(at[0], at[1] + 8, r.name, PALETTE[r.color]!.ink, r.style === 'outline' ? 28 : 36, disputed(r.facts)));
  }
  // Markers.
  fig.markers.forEach((m, i) => {
    const [x, y] = pts[i]!;
    const ink = PALETTE[m.color ?? 8]!.ink;
    const dispute = disputed(m.facts);
    const anchor = m.labelSide === 'left' ? 'end' : 'start';
    const tx = m.labelSide === 'left' ? x - 12 : x + 12;
    labels.push(
      `<g><circle cx="${x}" cy="${y}" r="7" fill="#fff" stroke="${dispute ? DISPUTED : ink}" stroke-width="3"/><circle cx="${x}" cy="${y}" r="2.6" fill="${ink}"/>` +
        `<text x="${tx}" y="${y - 2}" text-anchor="${anchor}" font-size="24" font-weight="700" fill="${ink}" stroke="#fff" stroke-width="4" paint-order="stroke">${esc(m.name)}</text>` +
        (m.note ? `<text x="${tx}" y="${y + 22}" text-anchor="${anchor}" font-size="18" fill="#4a463f" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(m.note)}</text>` : '') +
        `</g>`,
    );
  });
  const credit = `<text x="${x1 - 8}" y="${y1 - 10}" text-anchor="end" font-size="11" fill="#77726a">${esc(base.attribution)}</text>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${esc(fig.title)}" font-family="'Noto Sans Bengali','Hind Siliguri',system-ui,sans-serif">` +
    `<title>${esc(fig.title)}</title><defs>${defs.join('')}</defs>` +
    `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="#e8f1f5"/>` +
    layers.join('') +
    labels.join('') +
    credit +
    `</svg>`
  );
}

/** Legend entries in drawing order, for the page to show under the map. */
export function mapLegend(fig: MapFigure, opts: RenderOptions = {}) {
  return fig.regions.map((r) => ({
    name: r.name,
    style: r.style,
    fill: PALETTE[r.color]!.fill,
    ink: PALETTE[r.color]!.ink,
    facts: r.facts,
    disputed: r.facts.some((f) => opts.disputed?.has(f)),
  }));
}
