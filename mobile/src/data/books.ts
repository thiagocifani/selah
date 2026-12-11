import type { Locale } from '@/i18n';

import raw from './books.json';

export type Book = { book: number; chapters: number; name: Record<Locale, string> };

export const BOOKS = raw as Book[];
/** Matthew is book 40; everything before it is the Old Testament. */
export const FIRST_NEW_TESTAMENT_BOOK = 40;

export function findBook(book: number): Book | undefined {
  return BOOKS[book - 1];
}
