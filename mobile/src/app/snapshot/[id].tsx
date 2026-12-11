import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { SheetHeader } from '@/components/sheet-header';
import { Colors, Fonts, Lift, Ring, Spacing } from '@/constants/theme';
import { findVerse } from '@/data/verses';
import { shareSnapshot, type SnapshotResult } from '@/lib/snapshot';
import { useStore } from '@/lib/store';

function sizeFor(length: number) {
  if (length <= 70) return { fontSize: 26, lineHeight: 34 };
  if (length <= 140) return { fontSize: 21, lineHeight: 28 };
  if (length <= 220) return { fontSize: 17, lineHeight: 23 };
  return { fontSize: 14.5, lineHeight: 19.5 };
}

/** Shows the verse as the image it will become, then shares that image. */
export default function SnapshotScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, t } = useStore();
  const insets = useSafeAreaInsets();
  const card = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SnapshotResult | 'error' | null>(null);
  const verse = findVerse(id);
  if (!verse) return null;

  const text = verse.text[state.locale];
  const reference = verse.ref[state.locale];

  const share = async () => {
    setBusy(true);
    setResult(null);
    try {
      setResult(await shareSnapshot({ view: card, text, reference, filename: `selah-${verse.id}.png` }));
    } catch {
      setResult('error');
    } finally {
      setBusy(false);
    }
  };

  const message =
    result === 'downloaded'
      ? t('snapshot_downloaded')
      : result === 'error' || result === 'unavailable'
        ? t('snapshot_error')
        : null;

  return (
    <View style={styles.screen}>
      <SheetHeader title={t('snapshot_title')} closeLabel={t('close')} onClose={() => router.back()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.frame}>
          {/* collapsable={false} keeps this a real native view, so it can be captured. */}
          <View ref={card} collapsable={false} style={styles.card}>
            <Text style={[styles.text, sizeFor(text.length)]}>{text}</Text>
            <Text style={styles.reference}>{reference}</Text>
            <Text style={styles.brand}>Selah</Text>
          </View>
        </View>
        <View style={styles.actions}>
          <PrimaryButton label={t('snapshot_share')} disabled={busy} onPress={share} />
          {message && (
            <Text style={styles.message} accessibilityLiveRegion="polite">
              {message}
            </Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.four, alignItems: 'center', gap: Spacing.four },
  frame: { width: '100%', maxWidth: 340, borderRadius: 20, overflow: 'hidden', boxShadow: `${Ring}, ${Lift}` },
  card: {
    aspectRatio: 4 / 5,
    paddingHorizontal: 34,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    backgroundColor: '#FFFFFF',
  },
  text: { fontFamily: Fonts.serif, textAlign: 'center', color: Colors.text },
  reference: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: Colors.accent,
  },
  brand: { position: 'absolute', bottom: 22, fontFamily: Fonts.serif, fontSize: 14, color: Colors.textTertiary },
  actions: { width: '100%', maxWidth: 340, gap: Spacing.three },
  message: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 20, textAlign: 'center', color: Colors.textSecondary },
});
