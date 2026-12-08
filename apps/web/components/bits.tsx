import { bcsName, bn } from '@/lib/bn.ts';
import type { FactView, FigureView, SourceRef } from '@/lib/types.ts';

export function SourceChip({ s }: { s: SourceRef }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-0.5 text-[13px] text-[#4a4335]" title={s.heading}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M6 2h9l5 5v15H6z" />
        <path d="M14 2v6h6" />
      </svg>
      {s.doc} · পৃ. {bn(s.page)}
      {s.pageEnd ? `–${bn(s.pageEnd)}` : ''}
    </span>
  );
}

export function Sources({ sources }: { sources: readonly SourceRef[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {sources.map((s, i) => (
        <SourceChip key={i} s={s} />
      ))}
    </div>
  );
}

export function AskedBadges({ asked }: { asked: FactView['asked'] }) {
  if (!asked.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {asked.map((a, i) => (
        <span key={i} className="rounded-full bg-[#fde7d9] px-2 py-px text-xs font-semibold text-[#9a3412]">
          {bcsName(a.bcs, a.kind)}
        </span>
      ))}
    </span>
  );
}

/** Lesson body text: paragraphs with **bold**. Content is from the repository, not user input. */
export function Prose({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n+/)
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} className="my-1.5 leading-relaxed">
            {p.split(/\*\*(.+?)\*\*/g).map((part, j) => (j % 2 ? <b key={j}>{part}</b> : part))}
          </p>
        ))}
    </>
  );
}

export function FlagNote({ fact }: { fact: FactView }) {
  if (!fact.flags.length && !fact.note) return null;
  return (
    <div className="flex flex-col gap-1 text-[13px]">
      {fact.flags.map((f) =>
        f.status === 'open' ? (
          <div key={f.code} className="rounded-md bg-[#ffedd5] px-2 py-1 text-[#9a3412]">
            <b>বিতর্কিত ({f.code})</b> · উৎসগুলোতে মতভেদ আছে; সিদ্ধান্ত না হওয়া পর্যন্ত কুইজে আসবে না।
          </div>
        ) : !fact.quiz ? (
          <div key={f.code} className="rounded-md bg-[#ffedd5] px-2 py-1 text-[#9a3412]">
            <b>কুইজের বাইরে ({f.code})</b> · {f.ruling}
          </div>
        ) : (
          <div key={f.code} className="rounded-md bg-[#e8f4ee] px-2 py-1 text-[#1d5e3f]">
            <b>সংশোধিত ({f.code})</b> · {f.ruling}
          </div>
        ),
      )}
    </div>
  );
}

export function Figure({ fig }: { fig: FigureView }) {
  return (
    <figure className="m-0 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
      <figcaption className="mb-2 text-[17px] font-bold text-teal">{fig.title}</figcaption>
      {/* Rendered by @gk-quest/figures from repository content; all text is escaped there. */}
      <div className={fig.kind === 'map' ? '[&_svg]:block [&_svg]:h-auto [&_svg]:w-full [&_svg]:rounded-xl' : ''} dangerouslySetInnerHTML={{ __html: fig.html }} />
      {fig.legend.length ? (
        <ul className="mt-2 flex list-none flex-wrap gap-x-3.5 gap-y-1 p-0 text-sm">
          {fig.legend.map((r) => (
            <li key={r.name} className="flex items-center gap-1.5">
              <i
                aria-hidden="true"
                className="inline-block size-3.5 rounded-[3px] border-2"
                style={{ borderColor: r.ink, background: r.outline ? `repeating-linear-gradient(45deg,${r.ink}88 0 2px,transparent 2px 6px)` : r.fill }}
              />
              {r.name}
              {r.outline ? ' (অংশবিশেষ)' : ''}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-2 mb-0 text-[13px] text-muted">{fig.caption}</p>
    </figure>
  );
}
