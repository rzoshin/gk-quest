/** Serializable content shapes passed from server pages to client components. */
export interface SourceRef {
  doc: string;
  page: number;
  pageEnd?: number;
  heading: string;
}

export interface FactView {
  id: string;
  lesson: string;
  module: number;
  kind: string;
  statement: string;
  prompt: string;
  answer: string;
  accept: string[];
  sources: SourceRef[];
  /** False while an open flag (or a ruling) keeps the fact out of quizzes. */
  quiz: boolean;
  flags: { code: string; status: 'open' | 'ruled'; title: string; ruling?: string }[];
  note?: string;
  confusableWith: string[];
  /** Past BCS exams that asked this fact, e.g. [{ bcs: 44, kind: 'prelim' }]. */
  asked: { bcs: number; kind: 'prelim' | 'written' }[];
}

export interface ChunkView {
  id: string;
  title: string;
  body: string;
  facts: string[];
  /** Figures placed after this chunk, already rendered. */
  figures: FigureView[];
}

export interface FigureView {
  id: string;
  kind: 'map' | 'timeline';
  title: string;
  caption: string;
  html: string;
  legend: { name: string; fill: string; ink: string; outline: boolean }[];
  attribution?: string;
}

export interface LessonView {
  id: string;
  module: number;
  moduleSlug: string;
  moduleTitle: string;
  order: number;
  title: string;
  summary: string;
  sources: SourceRef[];
  chunks: ChunkView[];
  quickRecall: { fact: string; prompt: string; answers: string[] }[];
  facts: FactView[];
  next: { id: string; title: string } | null;
}

export interface ModuleView {
  id: number;
  slug: string | null;
  title: string;
  plannedLessons: number;
  lessons: { id: string; title: string; summary: string; factIds: string[]; asked: number }[];
}
