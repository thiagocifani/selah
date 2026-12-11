import type { Locale } from '@/i18n';

import raw from './verses.json';

export type Verse = {
  id: string;
  book: number;
  chapter: number;
  verse: number;
  text: Record<Locale, string>;
  ref: Record<Locale, string>;
};

export const VERSES = raw as Verse[];

export function findVerse(id: string): Verse | undefined {
  return VERSES.find((v) => v.id === id);
}
