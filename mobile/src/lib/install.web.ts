// Installing the web app (PWA) to a phone's home screen.
//
// Chrome on Android offers it through a `beforeinstallprompt` event, which has to be caught
// when the page loads and replayed when the reader asks. Safari on iPhone has no such offer:
// the reader does it from the Share menu, so the app can only explain the steps.

export type InstallPlatform = 'ios' | 'android' | 'other';

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let offer: InstallEvent | null = null;
let done = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event as InstallEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    done = true;
    notify();
  });
}

export function installed(): boolean {
  if (typeof window === 'undefined') return false;
  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  return done || standalone || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function installPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const agent = navigator.userAgent;
  // iPadOS reports itself as a Mac; the touch points give it away.
  if (/iPhone|iPad|iPod/.test(agent) || (agent.includes('Macintosh') && navigator.maxTouchPoints > 1)) return 'ios';
  return /Android/.test(agent) ? 'android' : 'other';
}

/** True where "install on your phone" makes sense: on a phone or wherever the browser offers it, and not yet installed. */
export function installable(): boolean {
  return !installed() && (offer !== null || installPlatform() !== 'other');
}

/** True when the browser can show its own install dialog right now. */
export function canPromptInstall(): boolean {
  return offer !== null;
}

/** Calls `listener` when the browser's offer arrives or the app gets installed. Returns the unsubscribe. */
export function onInstallOffer(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Shows the browser's install dialog. Resolves true when the reader accepted. */
export async function promptInstall(): Promise<boolean> {
  if (!offer) return false;
  const event = offer;
  offer = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  notify();
  return outcome === 'accepted';
}
