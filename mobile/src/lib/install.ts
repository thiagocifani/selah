// Installing the web app to a phone's home screen. Only the web has this; see install.web.ts.

export type InstallPlatform = 'ios' | 'android' | 'other';

/** True where "install on your phone" makes sense: in a browser, not yet installed. */
export function installable(): boolean {
  return false;
}

export function installed(): boolean {
  return false;
}

export function installPlatform(): InstallPlatform {
  return 'other';
}

/** True when the browser can show its own install dialog right now. */
export function canPromptInstall(): boolean {
  return false;
}

export function onInstallOffer(_listener: () => void): () => void {
  return () => {};
}

/** Shows the browser's install dialog. Resolves true when the reader accepted. */
export async function promptInstall(): Promise<boolean> {
  return false;
}
