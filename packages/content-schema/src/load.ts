import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { parse } from 'yaml';
import type { Basemap } from './schema.ts';
import { parseSourceIndex, type RawContent, type SourceDoc } from './validate.ts';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/**
 * Reads content/ from disk. Layout:
 *   sources/index.tsv, flags.yaml, past-questions/*.yaml,
 *   modules/<nn>-<slug>/module.yaml, modules/<nn>-<slug>/figures.yaml,
 *   modules/<nn>-<slug>/lessons/*.yaml, geo/<basemap>.json
 */
export function loadContent(root: string): { raw: RawContent; sources: SourceDoc[] } {
  const raw: RawContent = { modules: {}, lessons: {}, flags: {}, pastQuestions: {}, figures: {}, basemaps: {}, unrecognized: [] };
  for (const path of walk(root)) {
    const rel = relative(root, path).split(sep).join('/');
    const geo = /^geo\/([a-z0-9-]+)\.json$/.exec(rel);
    if (geo?.[1] && raw.basemaps) raw.basemaps[geo[1]] = JSON.parse(readFileSync(path, 'utf8')) as Basemap;
    if (!path.endsWith('.yaml')) continue;
    const data: unknown = parse(readFileSync(path, 'utf8'));
    if (rel === 'flags.yaml') raw.flags[rel] = data;
    else if (rel.startsWith('past-questions/')) raw.pastQuestions[rel] = data;
    else if (rel.endsWith('/module.yaml')) raw.modules[rel] = data;
    else if (/^modules\/[^/]+\/figures\.yaml$/.test(rel) && raw.figures) raw.figures[rel] = data;
    else if (/^modules\/[^/]+\/lessons\/[^/]+\.yaml$/.test(rel)) raw.lessons[rel] = data;
    else raw.unrecognized?.push(rel);
  }
  return { raw, sources: parseSourceIndex(readFileSync(join(root, 'sources/index.tsv'), 'utf8')) };
}
