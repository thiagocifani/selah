import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { MOODS } from '../src/data/moods.ts';

const verses: { id: string }[] = JSON.parse(readFileSync(new URL('../src/data/verses.json', import.meta.url), 'utf8'));
const known = new Set(verses.map((v) => v.id));

test('every mood points only at curated verses, without repeats', () => {
  for (const mood of MOODS) {
    assert.ok(mood.verses.length >= 5, `${mood.id} has too few verses`);
    assert.equal(new Set(mood.verses).size, mood.verses.length, `${mood.id} repeats a verse`);
    for (const id of mood.verses) assert.ok(known.has(id), `${mood.id}: unknown verse ${id}`);
  }
});

test('mood ids are unique', () => {
  assert.equal(new Set(MOODS.map((m) => m.id)).size, MOODS.length);
});
