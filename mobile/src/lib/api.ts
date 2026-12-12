// Client for the Selah Rails backend. Everything here is optional: with no
// EXPO_PUBLIC_API_URL the app runs fully offline on its bundled content.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import type { Study } from '@/data/studies';
import type { Verse } from '@/data/verses';
import type { Locale } from '@/i18n';

import type { AccountSnapshot, SyncPayload } from './account';

// "same-origin" is what the PWA build uses: it is served by the Rails app itself.
const RAW = process.env.EXPO_PUBLIC_API_URL;
const BASE = RAW === 'same-origin' ? '' : RAW?.replace(/\/$/, '');
const TOKEN_KEY = 'selah.device.v1';

export const apiConfigured = BASE !== undefined;

/** Where the privacy policy is published (the backend's landing site); null with no backend. */
export function privacyUrl(locale: Locale): string | null {
  return BASE === undefined ? null : `${BASE}/${locale}/privacy`;
}

type Device = { token: string; public_id: string };

async function register(locale: Locale): Promise<Device> {
  const res = await fetch(`${BASE}/api/v1/devices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locale, platform: Platform.OS }),
  });
  if (!res.ok) throw new Error(`devices: ${res.status}`);
  const created = (await res.json()) as Device;
  const device = { token: created.token, public_id: created.public_id };
  await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(device));
  return device;
}

let pending: Promise<Device> | null = null;

/** The anonymous account of this install; created on first use. */
function device(locale: Locale): Promise<Device> {
  pending ??= AsyncStorage.getItem(TOKEN_KEY)
    .then((stored) => (stored ? (JSON.parse(stored) as Device) : register(locale)))
    .catch((error) => {
      pending = null;
      throw error;
    });
  return pending;
}

/** The id the store knows this account by (see src/lib/purchases-store.ts). Throws when offline. */
export async function publicId(locale: Locale): Promise<string> {
  if (BASE === undefined) throw new Error('offline');
  return (await device(locale)).public_id;
}

/** An authenticated request. If the server no longer knows this device, registers again once. */
async function request(locale: Locale, path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  if (BASE === undefined) throw new Error('offline');
  const { token } = await device(locale);
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers, Authorization: `Bearer ${token}` },
  });
  if (res.status === 401 && retry) {
    await AsyncStorage.removeItem(TOKEN_KEY);
    pending = null;
    return request(locale, path, init, false);
  }
  return res;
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

const STUDY_WAIT_MS = 3 * 60_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Loads the AI-generated study for a verse the app has no bundled study for. The first reader
 * of a verse waits while the server writes it (it answers 202 until then), so this asks again
 * every few seconds until `cancelled()` or three minutes have passed.
 */
export async function fetchStudy(verse: Verse, locale: Locale, cancelled: () => boolean = () => false): Promise<StudyResult> {
  if (BASE === undefined) return { ok: false, reason: 'offline' };
  const deadline = Date.now() + STUDY_WAIT_MS;
  try {
    for (;;) {
      const res = await request(locale, `/api/v1/studies/${verse.book}/${verse.chapter}/${verse.verse}?locale=${locale}`);
      if (res.status === 402) return { ok: false, reason: 'premium_required' };
      if (res.status === 202) {
        const { retry_after } = (await res.json().catch(() => ({}))) as { retry_after?: number };
        await sleep(Math.min(Math.max(retry_after ?? 3, 1), 15) * 1000);
        if (cancelled() || Date.now() > deadline) return { ok: false, reason: 'unavailable' };
        continue;
      }
      if (!res.ok) return { ok: false, reason: 'unavailable' };
      const body = (await res.json()) as { content: Study };
      return { ok: true, study: body.content };
    }
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

/**
 * Starts the free trial on the server for an install with no store behind it (the web app),
 * so the studies it unlocks can actually be loaded. Asking again never extends it.
 */
export async function claimTrial(
  startedAt: string,
  locale: Locale,
): Promise<{ trial_started_at: string | null; premium_until: string | null }> {
  const res = await request(locale, '/api/v1/trial', { method: 'POST', body: JSON.stringify({ started_at: startedAt }) });
  if (!res.ok) throw new Error(`trial: ${res.status}`);
  return ((await res.json()) as { entitlement: { trial_started_at: string | null; premium_until: string | null } }).entitlement;
}

// ---- Billing in the web app (Stripe) ----
// These use the account already on this phone; `locale` only matters if one has to be created.

export type Billing = {
  /** False when the server sells nothing on the web: the app then keeps its free trial. */
  enabled: boolean;
  /** What is on sale: each price in the currency's smallest unit (cents), with the currency code. */
  plans: { id: 'monthly' | 'annual'; amount: number; currency: string }[];
  trial_available: boolean;
  /** True once this account is a Stripe customer, so there is a subscription to manage. */
  manageable: boolean;
};

export async function fetchBilling(locale: Locale): Promise<Billing> {
  const res = await request(locale, '/api/v1/billing');
  if (!res.ok) throw new Error(`billing: ${res.status}`);
  return (await res.json()) as Billing;
}

/** The address of Stripe's payment page for the subscription, or null when this account already has one. */
export async function startCheckout(plan: 'monthly' | 'annual', locale: Locale): Promise<string | null> {
  const res = await request(locale, '/api/v1/billing/checkout', { method: 'POST', body: JSON.stringify({ plan }) });
  if (res.status === 409) return null;
  if (!res.ok) throw new Error(`checkout: ${res.status}`);
  return ((await res.json()) as { url: string }).url;
}

/** The address of Stripe's page for changing the card or cancelling. */
export async function billingPortal(locale: Locale): Promise<string> {
  const res = await request(locale, '/api/v1/billing/portal', { method: 'POST' });
  if (!res.ok) throw new Error(`portal: ${res.status}`);
  return ((await res.json()) as { url: string }).url;
}

/** Thrown when the server refuses what was written. `reason` is its error code. */
export class Refused extends Error {
  readonly reason: 'blocked_words' | 'banned';

  constructor(reason: 'blocked_words' | 'banned') {
    super(reason);
    this.reason = reason;
  }
}

/** The message to show when `error` is a `Refused`; null for any other failure. */
export function refusalKey(error: unknown): 'words_blocked' | 'community_banned' | null {
  if (!(error instanceof Refused)) return null;
  return error.reason === 'banned' ? 'community_banned' : 'words_blocked';
}

/** Throws: `Refused` when the word filter or a ban said no, a plain Error otherwise. */
async function failed(res: Response, what: string): Promise<never> {
  const { error } = (await res.json().catch(() => ({}))) as { error?: string };
  if (error === 'blocked_words' || error === 'banned') throw new Refused(error);
  throw new Error(`${what}: ${res.status}`);
}

// ---- Community: likes and public comments ----

export type Social = { likes: number; liked: boolean; comments: number };
export type Comment = { id: number; author: string; body: string; mine: boolean; created_at: string };

const versePath = (v: Pick<Verse, 'book' | 'chapter' | 'verse'>) => `/api/v1/verses/${v.book}/${v.chapter}/${v.verse}`;

/** Like and comment counts for up to 100 verses, keyed by verse id. Throws when it cannot load. */
export async function fetchSocial(
  ids: string[],
  locale: Locale,
): Promise<{ verses: Record<string, Social>; unread_messages: number }> {
  const res = await request(locale, `/api/v1/social?ids=${ids.join(',')}&locale=${locale}`);
  if (!res.ok) throw new Error(`social: ${res.status}`);
  return res.json();
}

export async function setLike(verse: Verse, liked: boolean, locale: Locale): Promise<{ likes: number; liked: boolean }> {
  const res = await request(locale, `${versePath(verse)}/like`, { method: liked ? 'PUT' : 'DELETE' });
  if (!res.ok) throw new Error(`like: ${res.status}`);
  return res.json();
}

export async function fetchComments(verse: Verse, locale: Locale): Promise<Comment[]> {
  const res = await request(locale, `${versePath(verse)}/comments?locale=${locale}`);
  if (!res.ok) throw new Error(`comments: ${res.status}`);
  return ((await res.json()) as { comments: Comment[] }).comments;
}

export async function postComment(verse: Verse, body: string, locale: Locale): Promise<Comment> {
  const res = await request(locale, `${versePath(verse)}/comments?locale=${locale}`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
  if (!res.ok) return failed(res, 'comment');
  return ((await res.json()) as { comment: Comment }).comment;
}

export async function deleteComment(id: number, locale: Locale): Promise<void> {
  const res = await request(locale, `/api/v1/comments/${id}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) throw new Error(`delete: ${res.status}`);
}

export async function reportComment(id: number, locale: Locale): Promise<void> {
  const res = await request(locale, `/api/v1/comments/${id}/report`, { method: 'POST' });
  if (!res.ok && res.status !== 404) throw new Error(`report: ${res.status}`);
}

/** Sets the public name shown next to this install's comments. Returns the name as the server saved it. */
export async function saveDisplayName(name: string, locale: Locale): Promise<string> {
  const res = await request(locale, '/api/v1/me', { method: 'PATCH', body: JSON.stringify({ display_name: name }) });
  if (!res.ok) return failed(res, 'name');
  return ((await res.json()) as { display_name: string }).display_name;
}

// ---- Verses sent from one person to another ----

export type Person = { username: string; name: string | null };
export type Message = Person & {
  id: number;
  book: number;
  chapter: number;
  verse: number;
  note: string | null;
  read: boolean;
  created_at: string;
};

export type UsernameResult =
  | { ok: true; username: string }
  | { ok: false; reason: 'taken' | 'invalid' | 'blocked' | 'offline' };

/** Claims the unique handle friends use to find this person. */
export async function saveUsername(username: string, locale: Locale): Promise<UsernameResult> {
  try {
    const res = await request(locale, '/api/v1/me', { method: 'PATCH', body: JSON.stringify({ username }) });
    if (res.status === 409) return { ok: false, reason: 'taken' };
    if (!res.ok) {
      const { error } = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, reason: error === 'blocked_words' ? 'blocked' : 'invalid' };
    }
    return { ok: true, username: ((await res.json()) as { username: string }).username };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

export async function searchUsers(query: string, locale: Locale): Promise<Person[]> {
  const res = await request(locale, `/api/v1/users?q=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error(`users: ${res.status}`);
  return ((await res.json()) as { users: Person[] }).users;
}

export async function sendVerse(verse: Verse, to: string, note: string, locale: Locale): Promise<void> {
  const res = await request(locale, '/api/v1/messages', {
    method: 'POST',
    body: JSON.stringify({ to, book: verse.book, chapter: verse.chapter, verse: verse.verse, note }),
  });
  if (!res.ok) return failed(res, 'message');
}

export async function fetchMessages(box: 'inbox' | 'sent', locale: Locale): Promise<Message[]> {
  const res = await request(locale, `/api/v1/messages?box=${box}`);
  if (!res.ok) throw new Error(`messages: ${res.status}`);
  return ((await res.json()) as { messages: Message[] }).messages;
}

export async function markMessagesRead(locale: Locale): Promise<void> {
  await request(locale, '/api/v1/messages/read', { method: 'POST' });
}

/** Stops receiving verses from the sender of this message. */
export async function blockSender(messageId: number, locale: Locale): Promise<void> {
  const res = await request(locale, `/api/v1/messages/${messageId}/block`, { method: 'POST' });
  if (!res.ok && res.status !== 404) throw new Error(`block: ${res.status}`);
}

// ---- Account: an email and password, so progress can move to another phone ----

export type AccountError = 'email_taken' | 'invalid_email' | 'weak_password' | 'invalid_credentials' | 'rate_limited' | 'offline';
export type AccountResult = { ok: true; account: AccountSnapshot } | { ok: false; reason: AccountError };

const ACCOUNT_ERRORS: AccountError[] = ['email_taken', 'invalid_email', 'weak_password', 'invalid_credentials', 'rate_limited'];

async function accountFailure(res: Response): Promise<AccountResult> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  const reason = ACCOUNT_ERRORS.find((known) => known === body.error);
  return { ok: false, reason: reason ?? 'offline' };
}

/** Gives this install an email and password. */
export async function createAccount(email: string, password: string, locale: Locale): Promise<AccountResult> {
  try {
    const res = await request(locale, '/api/v1/account', { method: 'POST', body: JSON.stringify({ email, password }) });
    return res.ok ? { ok: true, account: (await res.json()) as AccountSnapshot } : accountFailure(res);
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

/** Signs in to an existing account. From here on this phone uses the account's token. */
export async function signIn(email: string, password: string): Promise<AccountResult> {
  if (BASE === undefined) return { ok: false, reason: 'offline' };
  try {
    const res = await fetch(`${BASE}/api/v1/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) return accountFailure(res);
    const { token, ...account } = (await res.json()) as AccountSnapshot & { token: string; device: { public_id: string } };
    const signedIn: Device = { token, public_id: account.device.public_id };
    await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(signedIn));
    pending = Promise.resolve(signedIn);
    return { ok: true, account };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

export type EmailRequest = 'sent' | 'verified' | 'unavailable' | 'rate_limited' | 'offline';

function emailOutcome(res: Response): EmailRequest {
  if (res.ok) return 'sent';
  if (res.status === 503) return 'unavailable';
  return res.status === 429 ? 'rate_limited' : 'offline';
}

/** Asks the server to email a link for choosing a new password. It answers the same for any address. */
export async function requestPasswordReset(email: string): Promise<EmailRequest> {
  if (BASE === undefined) return 'offline';
  try {
    const res = await fetch(`${BASE}/api/v1/password/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    return emailOutcome(res);
  } catch {
    return 'offline';
  }
}

/** Sends the "confirm your email" message again. 'verified' when there is nothing left to confirm. */
export async function resendConfirmation(locale: Locale): Promise<EmailRequest> {
  try {
    const res = await request(locale, '/api/v1/account/confirmation', { method: 'POST' });
    if (res.ok && ((await res.json().catch(() => ({}))) as { verified?: boolean }).verified) return 'verified';
    return emailOutcome(res);
  } catch {
    return 'offline';
  }
}

/** Where pushes for this install go: a phone's Expo token, or a browser's subscription (endpoint and keys). */
export type PushAddress = { token: string; keys?: { p256dh: string; auth: string } };
/** A reminder the server delivers to a browser at `at` (ms since epoch). A phone schedules its own. */
export type PushReminder = { at: number; title: string; body: string; url: string };

/** The key a browser subscribes to this server's pushes with. Throws when it cannot be read. */
export async function fetchPushKey(locale: Locale): Promise<string> {
  const res = await request(locale, '/api/v1/push_key');
  if (!res.ok) throw new Error(`push_key: ${res.status}`);
  return ((await res.json()) as { key: string }).key;
}

/**
 * Tells the server this install wants push notifications for the account it is signed in to.
 * `reminders`, when given, replaces the reminders the server holds for this browser.
 */
export async function registerPushToken(address: PushAddress, locale: Locale, reminders?: PushReminder[]): Promise<void> {
  const res = await request(locale, '/api/v1/push_token', {
    method: 'PUT',
    body: JSON.stringify({ ...address, platform: Platform.OS, ...(reminders ? { reminders } : {}) }),
  });
  if (!res.ok) throw new Error(`push_token: ${res.status}`);
}

/** Stops push notifications to this phone. Uses the stored account only: it never creates one. */
export async function unregisterPushToken(token: string): Promise<void> {
  if (BASE === undefined || !(await AsyncStorage.getItem(TOKEN_KEY))) return;
  await request('en', '/api/v1/push_token', { method: 'DELETE', body: JSON.stringify({ token }) }, false);
}

/** Forgets the account on this phone. The next request starts a new anonymous install. */
export async function signOut(): Promise<void> {
  await AsyncStorage.removeItem(TOKEN_KEY);
  pending = null;
}

/** Deletes the account and everything it wrote on the server. Throws when it cannot. */
export async function deleteAccount(locale: Locale): Promise<void> {
  const res = await request(locale, '/api/v1/account', { method: 'DELETE' }, false);
  if (!res.ok && res.status !== 401) throw new Error(`account: ${res.status}`);
  await signOut();
}

/** The account as the server has it. Throws when it cannot be read. */
export async function fetchAccount(locale: Locale): Promise<AccountSnapshot> {
  const res = await request(locale, '/api/v1/me');
  if (!res.ok) throw new Error(`me: ${res.status}`);
  return (await res.json()) as AccountSnapshot;
}

/** Sends this phone's state and returns the account after the server merged it. Throws when it cannot. */
export async function syncAccount(payload: SyncPayload, locale: Locale): Promise<AccountSnapshot> {
  const res = await request(locale, '/api/v1/sync', { method: 'PUT', body: JSON.stringify(payload) });
  if (!res.ok) throw new Error(`sync: ${res.status}`);
  return (await res.json()) as AccountSnapshot;
}
