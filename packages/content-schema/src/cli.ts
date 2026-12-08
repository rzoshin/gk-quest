import { loadContent } from './load.ts';
import { validateContent } from './validate.ts';

const root = process.argv[2] ?? 'content';
const { raw, sources } = loadContent(root);
const { bundle, issues } = validateContent(raw, sources);
const facts = bundle.lessons.reduce((n, l) => n + l.facts.length, 0);
const held = bundle.lessons.reduce((n, l) => n + l.facts.filter((f) => !f.quiz).length, 0);
for (const i of issues) console.error(`✗ ${i.file}: ${i.message}`);
console.log(
  `${bundle.modules.length} modules, ${bundle.lessons.length} lessons, ${facts} facts (${held} held for flags), ` +
    `${bundle.pastQuestions.length} past questions, ${bundle.flags.length} flags. ${issues.length} issues.`,
);
process.exit(issues.length ? 1 : 0);
