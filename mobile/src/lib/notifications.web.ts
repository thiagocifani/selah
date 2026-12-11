// The web app does not send notifications; see notifications.ts for the phone.

export const notificationsSupported = false;

export type LocalReminder = { at: number; title: string; body: string };

export async function requestPermission(_channels: { reminders: string; messages: string }): Promise<boolean> {
  return false;
}

export async function scheduleReminders(_reminders: LocalReminder[]): Promise<void> {}

export async function cancelReminders(): Promise<void> {}

export async function pushToken(): Promise<string | null> {
  return null;
}

export function useNotificationTaps(_open: (url: string) => void): void {}
