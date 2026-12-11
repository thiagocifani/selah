// Client for the Selah Rails backend. Everything here is optional: with no
// EXPO_PUBLIC_API_URL the app runs fully offline on its bundled content.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import type { Study } from '@/data/studies';
import type { Verse } from '@/data/verses';
import type { Locale } from '@/i18n';

// "same-origin" is what the PWA build uses: it is served by the Rails app itself.
const RAW = process.env.EXPO_PUBLIC_API_URL;
const BASE = RAW === 'same-origin' ? '' : RAW?.replace(/\/$/, '');
const TOKEN_KEY = 'selah.device.v1';

export const apiConfigured = BASE !== undefined;

type Device = { token: string; public_id: string };

async function device(locale: Locale): Promise<Device> {
  const stored = await AsyncStorage.getItem(TOKEN_KEY);
  if (stored) return JSON.parse(stored) as Device;
  const res = await fetch(`${BASE}/api/v1/devices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locale, platform: Platform.OS }),
  });
  if (!res.ok) throw new Error(`devices: ${res.status}`);
  const created = (await res.json()) as Device;
  await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify({ token: created.token, public_id: created.public_id }));
  return created;
}

const TRANSLATION: Record<Locale, string> = { en: 'kjv', pt: 'livre', es: 'valera' };

export type ChapterVerse = { verse: number; text: string };
const chapterCache = new Map<string, ChapterVerse[]>();

/** Loads one chapter of the Bible in the translation for `locale`. Throws when it cannot. */
export async function fetchChapter(locale: Locale, book: number, chapter: number): Promise<ChapterVerse[]> {
  if (BASE === undefined) throw new Error('offline');
  const key = `${TRANSLATION[locale]}/${book}/${chapter}`;
  const cached = chapterCache.get(key);
  if (cached) return cached;
  const res = await fetch(`${BASE}/api/v1/chapters/${key}`);
  if (!res.ok) throw new Error(`chapters: ${res.status}`);
  const body = (await res.json()) as { verses: ChapterVerse[] };
  chapterCache.set(key, body.verses);
  return body.verses;
}

export type StudyResult =
  | { ok: true; study: Study }
  | { ok: false; reason: 'offline' | 'premium_required' | 'unavailable' };

/** Loads the AI-generated study for a verse the app has no bundled study for. */
export async function fetchStudy(verse: Verse, locale: Locale): Promise<StudyResult> {
  if (BASE === undefined) return { ok: false, reason: 'offline' };
  try {
    const { token } = await device(locale);
    const res = await fetch(
      `${BASE}/api/v1/studies/${verse.book}/${verse.chapter}/${verse.verse}?locale=${locale}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (res.status === 402) return { ok: false, reason: 'premium_required' };
    if (!res.ok) return { ok: false, reason: 'unavailable' };
    const body = (await res.json()) as { content: Study };
    return { ok: true, study: body.content };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}
