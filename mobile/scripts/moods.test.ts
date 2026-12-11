import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { MOODS } from '../src/data/moods.ts';

type Entry = { id: string; text: Record<string, string>; ref: Record<string, string> };
const load = (name: string): Entry[] => JSON.parse(readFileSync(new URL(`../src/data/${name}`, import.meta.url), 'utf8'));
const feed = load('verses.json');
const extra = load('mood-verses.json');
const known = new Set([...feed, ...extra].map((v) => v.id));

test('every mood points only at curated verses, without repeats', () => {
  for (const mood of MOODS) {
    assert.ok(mood.verses.length >= 15, `${mood.id} has too few verses`);
    assert.equal(new Set(mood.verses).size, mood.verses.length, `${mood.id} repeats a verse`);
    for (const id of mood.verses) assert.ok(known.has(id), `${mood.id}: unknown verse ${id}`);
  }
});

test('the moods draw on at least 100 different verses', () => {
  assert.ok(new Set(MOODS.flatMap((m) => m.verses)).size >= 100);
});

test('mood-verses.json holds exactly the mood verses the feed lacks, in all three languages', () => {
  const inFeed = new Set(feed.map((v) => v.id));
  const wanted = new Set(MOODS.flatMap((m) => m.verses).filter((id) => !inFeed.has(id)));
  assert.deepEqual(new Set(extra.map((v) => v.id)), wanted);
  for (const verse of extra) {
    for (const locale of ['en', 'pt', 'es']) {
      assert.ok(verse.text[locale]?.length > 10, `${verse.id} has no ${locale} text`);
      assert.ok(verse.ref[locale], `${verse.id} has no ${locale} reference`);
    }
  }
});

test('mood ids are unique', () => {
  assert.equal(new Set(MOODS.map((m) => m.id)).size, MOODS.length);
});
