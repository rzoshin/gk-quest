import type { FactView } from '../lib/types.ts';

export const fact = (id: string, over: Partial<FactView> = {}): FactView => ({
  id,
  lesson: '1.1',
  module: 1,
  kind: 'date',
  statement: `statement ${id}`,
  prompt: `prompt ${id}`,
  answer: `answer ${id}`,
  accept: [],
  sources: [{ doc: 'D01', page: 1, heading: 'h' }],
  quiz: true,
  flags: [],
  confusableWith: [],
  asked: [],
  ...over,
});
