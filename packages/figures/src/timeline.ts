import type { TimelineFigure } from '@gk-quest/content-schema';
import type { RenderOptions } from './map.ts';
import { DISPUTED, esc } from './palette.ts';

/** Era bands the timeline is split into, by year. */
const ERAS: { until: number; name: string }[] = [
  { until: -1, name: 'খ্রিস্টপূর্ব যুগ' },
  { until: 1200, name: 'প্রাচীন ও আদি মধ্যযুগ' },
  { until: 1538, name: 'সুলতানি যুগ (বাংলায় ১৫৩৮ পর্যন্ত)' },
  { until: 1756, name: 'আফগান ও মোগল যুগ' },
  { until: 1857, name: 'কোম্পানি শাসন (১৭৫৭-১৮৫৭)' },
  { until: 1947, name: 'ব্রিটিশ রাজ (১৮৫৮-১৯৪৭)' },
  { until: 1970, name: 'পাকিস্তান আমল (১৯৪৮-১৯৭০)' },
  { until: Infinity, name: 'স্বাধীনতা ও পরবর্তী যুগ' },
];

/**
 * Draws a timeline figure as an HTML fragment (an ordered list), styled inline so it
 * works in any page. Each event links its fact ids through data-facts.
 */
export function renderTimeline(fig: TimelineFigure, opts: RenderOptions = {}): string {
  let era = -1;
  const items: string[] = [];
  for (const e of fig.events) {
    const eIdx = ERAS.findIndex((x) => e.year <= x.until);
    if (eIdx !== era) {
      era = eIdx;
      items.push(
        `<li style="list-style:none;margin:14px 0 6px -22px;font-size:12px;font-weight:700;letter-spacing:.04em;color:#6b665d">${esc(ERAS[eIdx]!.name)}</li>`,
      );
    }
    const dispute = e.facts.some((f) => opts.disputed?.has(f));
    const dot = dispute ? DISPUTED : '#1f6f5c';
    items.push(
      `<li data-facts="${e.facts.join(' ')}" style="list-style:none;position:relative;padding:0 0 12px 0">` +
        `<span style="position:absolute;left:-38px;top:3px;width:12px;height:12px;border-radius:50%;background:#fff;border:3px solid ${dot}${dispute ? ';border-style:dashed' : ''}"></span>` +
        `<div style="font-size:13px;font-weight:700;color:${dot}">${esc(e.when)}${dispute ? ' · মতভেদ আছে' : ''}</div>` +
        `<div style="font-size:15px;line-height:1.45">${esc(e.label)}</div></li>`,
    );
  }
  return `<ol aria-label="${esc(fig.title)}" style="margin:0;padding:0 0 0 30px;border-left:3px solid #d9d3c7;margin-left:8px">${items.join('')}</ol>`;
}
