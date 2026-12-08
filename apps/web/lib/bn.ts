const DIGITS = '০১২৩৪৫৬৭৮৯';

/** Western digits to Bangla digits. */
export const bn = (v: number | string) => String(v).replace(/\d/g, (d) => DIGITS[Number(d)]!);

/** "৪৪তম বিসিএস" label for a past exam. */
export const bcsName = (n: number, kind: 'prelim' | 'written' = 'prelim') => `${bn(n)}তম বিসিএস${kind === 'written' ? ' (লিখিত)' : ''}`;

/** Normalises a typed answer for comparison: NFC, lower case, no spaces or punctuation. */
export const normAnswer = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s\-–—_.,;:'"()[\]{}!?।]/g, '')
    .replace(/খ্রিষ্ট/g, 'খ্রিস্ট');

export const MASTERY_LABEL: Record<string, string> = {
  not_started: 'শুরু হয়নি',
  learning: 'শিখছেন',
  understood: 'বুঝেছেন',
  recalling: 'স্মরণ করছেন',
  retained: 'স্মরণে আছে',
  mastered: 'আয়ত্তে',
};

export const minutesLabel = (seconds: number) => `${bn(Math.max(1, Math.round(seconds / 60)))} মি.`;
