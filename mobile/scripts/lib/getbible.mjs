// Verse text in three freely distributable translations: KJV (en), Bíblia Livre (pt, CC BY 3.0 BR)
// and Reina-Valera 1909 (es). Source: api.getbible.net.
const TRANSLATIONS = { en: 'kjv', pt: 'livre', es: 'valera' };
const cache = new Map();

function chapter(tr, book, ch) {
  const key = `${tr}/${book}/${ch}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      fetch(`https://api.getbible.net/v2/${key}.json`).then((res) => {
        if (!res.ok) throw new Error(`${key}: ${res.status}`);
        return res.json();
      }),
    );
  }
  return cache.get(key);
}

// Some sources set the first word of a chapter in capitals ("JEHOVÁ es mi pastor").
// The sources also carry stray spacing ("ti , SENHOR", "dá- la", "vestes.Convertei") and the odd
// verse wrapped in parentheses.
const clean = (s) =>
  s
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\((.*)\)([.;:]?)$/u, '$1$2')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/(\p{L})-\s+(?=\p{Ll})/gu, '$1-')
    .replace(/([,.;:])(?=\p{L})/gu, '$1 ')
    .replace(/^\p{Lu}{2,}(?!\p{L})/u, (w) => w[0] + w.slice(1).toLowerCase());

/** One feed entry for a "book:chapter:verse" reference. */
export async function entryFor(ref) {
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
  return entry;
}

/** Entries for many references, a few chapters at a time. */
export async function entriesFor(refs, batch = 6) {
  const out = [];
  for (let i = 0; i < refs.length; i += batch) {
    out.push(...(await Promise.all(refs.slice(i, i + batch).map(entryFor))));
  }
  return out;
}
