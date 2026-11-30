// Runs against isolated copies of the pinned language sources, read from Git.
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';

const root = process.argv[2];
const load = (domain, name) => import(pathToFileURL(join(root, domain, name)).href);
const he = await load('hebrew', 'build.mjs');
const heLex = await load('hebrew', 'lexicon.mjs');
const heLanguage = await load('hebrew', 'language.mjs');
const enLex = await load('english', 'lexicon.mjs');
const enEx = await load('english', 'exercises.mjs');
process.stdout.write(JSON.stringify({
  hebrew: {specs: he.specifications(), letterNames: heLex.letterNames,
    links: heLanguage.links, rhymes: heLanguage.rhymes},
  english: {lexicon: enLex.lexicon, labels: enLex.TOPIC_LABELS, exercises: enEx.exercises}
}));
