import { useSyncExternalStore } from 'react';

import type { Verse } from '@/data/verses';
import type { Locale } from '@/i18n';

import { fetchSocial, setLike, type Social } from './api';

// Like and comment counts per verse id, shared by the feed and the comments sheet.
type Counts = Record<string, Social>;

const EMPTY: Social = { likes: 0, liked: false, comments: 0 };
let counts: Counts = {};
const listeners = new Set<() => void>();

function set(next: Counts) {
  counts = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const snapshot = () => counts;

// Verses friends sent that this person has not opened yet.
let unread = 0;
const unreadSnapshot = () => unread;

export function useUnreadMessages(): number {
  return useSyncExternalStore(subscribe, unreadSnapshot, unreadSnapshot);
}

export function setUnreadMessages(n: number) {
  unread = n;
  listeners.forEach((listener) => listener());
}

export function useSocial(): Counts {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Loads the counts for these verses. Failing is silent: the feed still works without them. */
/** Forgets every like and count: they belong to the account that was in use. */
export function resetSocial() {
  unread = 0;
  set({});
}

export async function loadSocial(ids: string[], locale: Locale): Promise<void> {
  try {
    // The server answers for at most 100 verses a request.
    for (let i = 0; i < ids.length; i += 100) {
      const loaded = await fetchSocial(ids.slice(i, i + 100), locale);
      unread = loaded.unread_messages;
      set({ ...counts, ...loaded.verses });
    }
  } catch {
    // Offline or server down: keep what we have.
  }
}

/** Flips the like at once and puts it back if the server refuses. */
export async function toggleLike(verse: Verse, locale: Locale): Promise<void> {
  const before = counts[verse.id] ?? EMPTY;
  const liked = !before.liked;
  set({ ...counts, [verse.id]: { ...before, liked, likes: Math.max(0, before.likes + (liked ? 1 : -1)) } });
  try {
    const saved = await setLike(verse, liked, locale);
    set({ ...counts, [verse.id]: { ...(counts[verse.id] ?? before), ...saved } });
  } catch {
    set({ ...counts, [verse.id]: { ...(counts[verse.id] ?? before), liked: before.liked, likes: before.likes } });
  }
}

export function setCommentCount(id: string, comments: number) {
  set({ ...counts, [id]: { ...(counts[id] ?? EMPTY), comments: Math.max(0, comments) } });
}

/** 1234 → "1.2k". Zero shows nothing, so a quiet verse stays quiet. */
export function formatCount(n: number): string {
  if (n <= 0) return '';
  if (n < 1000) return String(n);
  return `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace(/\.0$/, '')}k`;
}
