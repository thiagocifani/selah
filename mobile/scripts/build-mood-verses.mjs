// Builds src/data/mood-verses.json: the verses src/data/moods.ts points at that are not
// already in the feed (verses.json). Run: node scripts/build-mood-verses.mjs
import { readFileSync, writeFileSync } from 'node:fs';

import { MOODS } from '../src/data/moods.ts';
import { entriesFor } from './lib/getbible.mjs';

const feed = new Set(JSON.parse(readFileSync(new URL('../src/data/verses.json', import.meta.url), 'utf8')).map((v) => v.id));
const ids = [...new Set(MOODS.flatMap((m) => m.verses))].filter((id) => !feed.has(id));
const out = await entriesFor(ids.map((id) => id.replaceAll('-', ':')));
writeFileSync(new URL('../src/data/mood-verses.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(`wrote ${out.length} mood verses (${feed.size} more come from the feed)`);
