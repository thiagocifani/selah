import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { BottomTabInset, Colors, Fonts, MaxContentWidth, RingAccent, Spacing } from '@/constants/theme';
import { type MoodId, MOODS } from '@/data/moods';
import { findVerse } from '@/data/verses';
import { useStore } from '@/lib/store';

// The verse arrives gently each time the mood or the verse changes.
const ENTER = FadeInDown.duration(420).easing(Easing.bezier(0.23, 1, 0.32, 1));

/** Pick how you feel, receive a verse for it. */
export default function MoodScreen() {
  const { state, now, t } = useStore();
  const insets = useSafeAreaInsets();
  const [pick, setPick] = useState<{ mood: MoodId; index: number } | null>(null);

  const mood = pick ? MOODS.find((m) => m.id === pick.mood) : undefined;
  const verse = mood && pick ? findVerse(mood.verses[pick.index % mood.verses.length]) : undefined;

  const choose = (id: MoodId) => {
    const count = MOODS.find((m) => m.id === id)?.verses.length ?? 1;
    // The clock picks the starting verse, so visits differ; "another verse" then walks the list in order.
    setPick({ mood: id, index: Math.floor(now / 60000) % count });
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + BottomTabInset + Spacing.five },
      ]}>
      <View style={styles.column}>
        <Text style={styles.heading}>{t('mood_title')}</Text>
        <Text style={styles.body}>{t('mood_body')}</Text>

        <View style={styles.chips}>
          {MOODS.map((option) => {
            const selected = pick?.mood === option.id;
            return (
              <PressableScale
                key={option.id}
                style={[styles.chip, selected && styles.chipOn]}
                accessibilityState={{ selected }}
                onPress={() => choose(option.id)}>
                <Text style={[styles.chipLabel, selected && styles.chipLabelOn]}>{t(`mood_${option.id}`)}</Text>
              </PressableScale>
            );
          })}
        </View>

        {verse && pick && (
          <View style={styles.result}>
            {/* Only the verse is keyed, so the button stays put while a new verse arrives. */}
            <Animated.View key={`${pick.mood}-${verse.id}`} entering={ENTER}>
              <Pressable
                style={styles.verse}
                accessibilityRole="button"
                accessibilityHint={t('mood_open')}
                onPress={() => router.push({ pathname: '/verse/[id]', params: { id: verse.id } })}>
                <Text style={[styles.text, verse.text[state.locale].length > 170 && styles.textLong]}>
                  {verse.text[state.locale]}
                </Text>
                <Text style={styles.reference}>{verse.ref[state.locale]}</Text>
              </Pressable>
            </Animated.View>
            <PrimaryButton
              label={t('mood_another')}
              onPress={() => setPick({ mood: pick.mood, index: pick.index + 1 })}
            />
            <Text style={styles.hint}>{t('mood_open')}</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.four },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  heading: { fontFamily: Fonts.serif, fontSize: 34, lineHeight: 40, letterSpacing: -0.5, color: Colors.text },
  body: { marginTop: Spacing.two, fontFamily: Fonts.sans, fontSize: 16, lineHeight: 23, color: Colors.textSecondary },
  chips: { marginTop: Spacing.four, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    justifyContent: 'center',
    backgroundColor: Colors.surface,
  },
  chipOn: { backgroundColor: Colors.accentSoft, boxShadow: RingAccent },
  chipLabel: { fontFamily: Fonts.sans, fontSize: 15, color: Colors.text },
  chipLabelOn: { color: Colors.accent, fontWeight: '500' },
  result: { marginTop: Spacing.five, gap: Spacing.three },
  verse: { paddingVertical: Spacing.four, alignItems: 'center', gap: Spacing.three },
  text: {
    fontFamily: Fonts.serif,
    fontSize: 26,
    lineHeight: 35,
    letterSpacing: -0.3,
    textAlign: 'center',
    color: Colors.text,
  },
  textLong: { fontSize: 21, lineHeight: 30, letterSpacing: -0.1 },
  reference: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: Colors.accent,
  },
  hint: { fontFamily: Fonts.sans, fontSize: 13, textAlign: 'center', color: Colors.textTertiary },
});
