import type { IconName } from '@/components/icon';
import type { Tint } from '@/constants/theme';
import type { Locale, TKey } from '@/i18n';

import { BOOKS, findBook } from './books';

export type Plan = {
  id: string;
  title: TKey;
  body: TKey;
  icon: IconName;
  tint: Tint;
  /** Chapters a day suggested when the reader starts the plan. */
  pace: number;
  /** Every chapter of the plan, in reading order, as "book-chapter". */
  chapters: string[];
};

/** Every chapter of the books numbered `from` to `to`, in order. */
function books(from: number, to: number = from): string[] {
  return BOOKS.filter((b) => b.book >= from && b.book <= to).flatMap((b) =>
    Array.from({ length: b.chapters }, (_, i) => `${b.book}-${i + 1}`),
  );
}

/** Shortest first: a plan someone can finish is the one that teaches them to follow a plan. */
export const PLANS: Plan[] = [
  { id: 'john', title: 'plan_john', body: 'plan_john_body', icon: 'today', tint: 'gold', pace: 1, chapters: books(43) },
  { id: 'proverbs', title: 'plan_proverbs', body: 'plan_proverbs_body', icon: 'bulb', tint: 'orange', pace: 1, chapters: books(20) },
  { id: 'genesis', title: 'plan_genesis', body: 'plan_genesis_body', icon: 'star', tint: 'green', pace: 1, chapters: books(1) },
  { id: 'paul', title: 'plan_paul', body: 'plan_paul_body', icon: 'plane', tint: 'teal', pace: 1, chapters: books(45, 57) },
  { id: 'gospels', title: 'plan_gospels', body: 'plan_gospels_body', icon: 'book', tint: 'blue', pace: 1, chapters: books(40, 43) },
  { id: 'psalms', title: 'plan_psalms', body: 'plan_psalms_body', icon: 'heart', tint: 'coral', pace: 1, chapters: books(19) },
  { id: 'new_testament', title: 'plan_new_testament', body: 'plan_new_testament_body', icon: 'bible', tint: 'purple', pace: 1, chapters: books(40, 66) },
  { id: 'bible', title: 'plan_bible', body: 'plan_bible_body', icon: 'bible', tint: 'gold', pace: 3, chapters: books(1, 66) },
];

export function findPlan(id: string): Plan | undefined {
  return PLANS.find((plan) => plan.id === id);
}

export function planChapters(id: string): readonly string[] | undefined {
  return findPlan(id)?.chapters;
}

/** "book-chapter" as its two numbers. */
export function parseChapter(id: string): { book: number; chapter: number } {
  const [book, chapter] = id.split('-').map(Number);
  return { book, chapter };
}

/** "43-3" as "John 3". */
export function chapterRef(id: string, locale: Locale): string {
  const { book, chapter } = parseChapter(id);
  return `${findBook(book)?.name[locale] ?? book} ${chapter}`;
}
