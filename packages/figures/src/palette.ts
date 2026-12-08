/** Eight region colours: a light fill and a darker ink for borders and labels. */
export const PALETTE: Record<number, { fill: string; ink: string }> = {
  1: { fill: '#f3d68f', ink: '#8a6410' },
  2: { fill: '#a9d6b9', ink: '#22663f' },
  3: { fill: '#f2b6a6', ink: '#9c3f28' },
  4: { fill: '#b8c8f0', ink: '#2f4f9e' },
  5: { fill: '#d9c2ec', ink: '#6b3f94' },
  6: { fill: '#e7c98a', ink: '#7a5a12' },
  7: { fill: '#9fd8dc', ink: '#0b6b76' },
  8: { fill: '#d9cfc4', ink: '#5e5145' },
};
export const DISPUTED = '#d9662b';

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
