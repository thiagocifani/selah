// Builds src/data/books.json: the 66 books with their names in each app
// language and their chapter counts. Run: node scripts/build-books.mjs
import { writeFileSync } from 'node:fs';

const CHAPTERS = [
  50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150, 31, 12, 8, 66, 52, 5, 48, 12, 14, 3, 9,
  1, 4, 7, 3, 3, 3, 2, 14, 4, 28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22,
];
if (CHAPTERS.length !== 66 || CHAPTERS.reduce((a, b) => a + b) !== 1189) throw new Error('bad chapter table');

const TRANSLATIONS = { en: 'kjv', pt: 'livre', es: 'valera' };
const names = {};
for (const [locale, tr] of Object.entries(TRANSLATIONS)) {
  const res = await fetch(`https://api.getbible.net/v2/${tr}/books.json`);
  if (!res.ok) throw new Error(`${tr}: ${res.status}`);
  names[locale] = await res.json();
}

const books = CHAPTERS.map((chapters, i) => {
  const book = i + 1;
  const name = {};
  for (const locale of Object.keys(TRANSLATIONS)) name[locale] = names[locale][book].name.replace(/\s+/g, ' ').trim().replace(/^Revelation of John$/, 'Revelation');
  return { book, chapters, name };
});
writeFileSync(new URL('../src/data/books.json', import.meta.url), JSON.stringify(books) + '\n');
console.log(books.map((b) => `${b.name.pt}/${b.name.es}/${b.name.en}`).join(' | '));
