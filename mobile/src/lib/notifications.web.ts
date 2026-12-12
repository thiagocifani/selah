// Notifications in the web app (Web Push). See notifications.ts for the phone.
//
// A browser cannot schedule a notification for later, so nothing is planned here: the store
// sends the reminders to the server (`remindersOnServer`), which pushes each one at its time.
// The service worker (public/sw.js) shows what arrives and handles taps.
//
// An iPhone only allows this once Selah is on the Home Screen; in a Safari tab the Push API
// does not exist, and `notificationsNeedInstall` says so.

import { useEffect } from 'react';

import type { PushAddress } from './api';

const hasWindow = typeof window !== 'undefined' && typeof navigator !== 'undefined';

export const notificationsSupported =
  hasWindow && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const isApplePhone = hasWindow && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const installed = hasWindow && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);

export const notificationsNeedInstall = !notificationsSupported && isApplePhone && !installed;
export const remindersOnServer = true;

export type LocalReminder = { at: number; title: string; body: string; url: string };

function bytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function sameKey(current: ArrayBuffer | null, wanted: Uint8Array): boolean {
  if (!current) return false;
  const mine = new Uint8Array(current);
  return mine.length === wanted.length && mine.every((byte, i) => byte === wanted[i]);
}

/**
 * This browser's push subscription, made if there is none. A subscription made for another
 * server key (the server's secret changed) is thrown away and made again.
 */
async function subscription(pushKey: () => Promise<string>): Promise<PushAddress | null> {
  // No service worker means a development server: there is nothing to receive pushes.
  if (!(await navigator.serviceWorker.getRegistration())) return null;
  const registration = await navigator.serviceWorker.ready;
  const key = bytes(await pushKey());
  let current = await registration.pushManager.getSubscription();
  if (current && !sameKey(current.options.applicationServerKey, key)) {
    await current.unsubscribe();
    current = null;
  }
  current ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { keys } = current.toJSON();
  if (!keys?.p256dh || !keys.auth) return null;
  return { token: current.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

/** Asks for permission and subscribes. False when the reader said no or the browser could not subscribe. */
export async function requestPermission(
  _channels: { reminders: string; messages: string },
  pushKey: () => Promise<string>,
): Promise<boolean> {
  if (!notificationsSupported) return false;
  try {
    // Must be the first thing awaited: browsers only ask in answer to a tap.
    if ((await Notification.requestPermission()) !== 'granted') return false;
    return (await subscription(pushKey)) !== null;
  } catch {
    return false;
  }
}

/** Where the server reaches this browser, or null when notifications are not allowed here. */
export async function pushAddress(pushKey: () => Promise<string>): Promise<PushAddress | null> {
  if (!notificationsSupported || Notification.permission !== 'granted') return null;
  try {
    return await subscription(pushKey);
  } catch {
    return null;
  }
}

// Reminders are the server's to deliver here; see `remindersOnServer`.
export async function scheduleReminders(_reminders: LocalReminder[]): Promise<void> {}

export async function cancelReminders(): Promise<void> {}

/** Calls `open` with the screen a tapped notification points to, when the app is already open. */
export function useNotificationTaps(open: (url: string) => void): void {
  useEffect(() => {
    if (!hasWindow || !('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: unknown } | null;
      if (data?.type === 'selah.open' && typeof data.url === 'string') open(data.url);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [open]);
}
