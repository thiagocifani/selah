// Builds src/data/verses.json: a curated feed of well-known verses in three
// freely distributable translations: KJV (en), Bíblia Livre (pt, CC BY 3.0 BR)
// and Reina-Valera 1909 (es).
// Source: api.getbible.net. Run: node scripts/build-verses.mjs
import { writeFileSync } from 'node:fs';

const REFS = `43:3:16 19:23:1 50:4:13 45:8:28 24:29:11 20:3:5 23:41:10 6:1:9 40:11:28 19:46:1
19:119:105 45:12:2 55:1:7 46:13:4 48:5:22 58:11:1 59:1:5 60:5:7 62:4:19 40:6:33
19:27:1 23:40:31 25:3:22 33:6:8 43:14:6 43:8:32 45:5:8 49:2:8 50:4:6 50:4:7
51:3:23 19:34:8 19:37:4 19:51:10 19:91:1 19:121:1 19:121:2 20:16:3 20:18:10 21:3:1
23:26:3 23:53:5 40:5:14 40:5:16 40:28:20 41:10:27 42:1:37 43:1:1 43:10:10 43:15:5
43:16:33 45:10:9 45:15:13 46:10:13 47:5:17 47:12:9 48:2:20 49:3:20 58:4:16 58:12:2
58:13:8 59:4:8 62:1:9 66:21:4 1:1:1 5:31:6 36:3:17 34:1:7 19:139:14 4:6:24`.split(/\s+/);

const TRANSLATIONS = { en: 'kjv', pt: 'livre', es: 'valera' };
const cache = new Map();

async function chapter(tr, book, ch) {
  const key = `${tr}/${book}/${ch}`;
  if (!cache.has(key)) {
    const res = await fetch(`https://api.getbible.net/v2/${key}.json`);
    if (!res.ok) throw new Error(`${key}: ${res.status}`);
    cache.set(key, await res.json());
  }
  return cache.get(key);
}

// Some sources set the first word of a chapter in capitals ("JEHOVÁ es mi pastor").
const clean = (s) =>
  s.replace(/\s+/g, ' ').trim().replace(/^\p{Lu}{2,}(?!\p{L})/u, (w) => w[0] + w.slice(1).toLowerCase());

const out = [];
for (const ref of REFS) {
  const [book, ch, verse] = ref.split(':').map(Number);
  const entry = { id: `${book}-${ch}-${verse}`, book, chapter: ch, verse, text: {}, ref: {} };
  for (const [locale, tr] of Object.entries(TRANSLATIONS)) {
    const data = await chapter(tr, book, ch);
    const v = data.verses.find((x) => x.verse === verse);
    if (!v) throw new Error(`missing ${tr} ${ref}`);
    // Psalm 119 is an acrostic; some sources prefix the Hebrew letter name ("Nun. ...").
    const raw = book === 19 && ch === 119 ? v.text.replace(/^\s*\p{Lu}\p{L}+\s*[.:]\s*/u, '') : v.text;
    entry.text[locale] = clean(raw);
    entry.ref[locale] = `${clean(data.book_name)} ${ch}:${verse}`;
  }
  out.push(entry);
}
writeFileSync(new URL('../src/data/verses.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(`wrote ${out.length} verses`);
