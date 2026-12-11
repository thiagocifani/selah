import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export type SnapshotInput = {
  /** The on-screen card; on iOS and Android the image is a capture of it. */
  view: RefObject<ComponentRef<typeof View> | null>;
  text: string;
  reference: string;
  filename: string;
};
export type SnapshotResult = 'shared' | 'downloaded' | 'cancelled' | 'unavailable';

/** Turns the verse card into a PNG and hands it to the system share sheet. */
export async function shareSnapshot({ view }: SnapshotInput): Promise<SnapshotResult> {
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  const uri = await captureRef(view, { format: 'png', quality: 1 });
  await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
  return 'shared';
}
