// Notifications on the phone (expo-notifications).
//
// Two kinds: the evening reminder, which the phone schedules for itself (no server involved),
// and pushes sent by the backend through Expo's push service when a friend sends a verse.
// Pushes need the build's push credentials (FCM for Android, APNs for iPhone) set up in EAS.

import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import type { PushAddress } from './api';

export const notificationsSupported = true;
/** Only the web app can be in a browser that needs it installed first. */
export const notificationsNeedInstall = false;
/** The phone shows its own reminders; nothing is asked of the server. */
export const remindersOnServer = false;

/** `url` is the screen a tap opens: "/" for the feed, "/plan/john" for a plan. */
export type LocalReminder = { at: number; title: string; body: string; url: string };

const IN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

// A notification that arrives while the app is open is still shown.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Asks the reader for permission (once; later calls only read the answer). */
export async function requestPermission(
  channels: { reminders: string; messages: string },
  _pushKey: () => Promise<string>,
): Promise<boolean> {
  if (Platform.OS === 'android') {
    // Android shows these names in the app's notification settings.
    await Notifications.setNotificationChannelAsync('reminders', {
      name: channels.reminders,
      importance: AndroidImportance.DEFAULT,
    });
    await Notifications.setNotificationChannelAsync('messages', {
      name: channels.messages,
      importance: AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Replaces every reminder this phone has planned with `reminders`. */
export async function scheduleReminders(reminders: LocalReminder[]): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const reminder of reminders) {
    await Notifications.scheduleNotificationAsync({
      content: { title: reminder.title, body: reminder.body, data: { url: reminder.url } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.at, channelId: 'reminders' },
    });
  }
}

export async function cancelReminders(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

let cachedToken: string | null = null;

/** This phone's address for pushes, or null when it has none (Expo Go, simulator, no credentials). */
export async function pushAddress(_pushKey: () => Promise<string>): Promise<PushAddress | null> {
  if (cachedToken) return { token: cachedToken };
  if (IN_EXPO_GO) return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId) return null;
  try {
    cachedToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    return { token: cachedToken };
  } catch {
    return null;
  }
}

/** Calls `open` with the screen a tapped notification points to, including the one that launched the app. */
export function useNotificationTaps(open: (url: string) => void): void {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = response?.notification.request.content.data?.url;
    if (typeof url !== 'string') return;
    Notifications.clearLastNotificationResponse();
    open(url);
  }, [response, open]);
}
