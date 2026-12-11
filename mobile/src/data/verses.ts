import type { Locale } from '@/i18n';

import moodRaw from './mood-verses.json';
import raw from './verses.json';

export type Verse = {
  id: string;
  book: number;
  chapter: number;
  verse: number;
  text: Record<Locale, string>;
  ref: Record<Locale, string>;
};

/** The daily feed. */
export const VERSES = raw as Verse[];

/** Every verse the app carries text for: the feed plus the ones only the mood lists use. */
export const ALL_VERSES = [...VERSES, ...(moodRaw as Verse[])];

const byId = new Map(ALL_VERSES.map((v) => [v.id, v]));

export function findVerse(id: string): Verse | undefined {
  return byId.get(id);
}
