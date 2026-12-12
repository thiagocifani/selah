import { router } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { BottomTabInset, CardShadow, Colors, Fonts, MaxContentWidth, Spacing, type Tint, Tints } from '@/constants/theme';
import { type MoodId, MOODS } from '@/data/moods';
import { findVerse } from '@/data/verses';
import { useStore } from '@/lib/store';

// Each feeling has its own colour, so the grid reads as ten different places to go.
const MOOD_TINT: Record<MoodId, Tint> = {
  anxiety: 'blue',
  sadness: 'purple',
  fear: 'teal',
  weariness: 'gold',
  loneliness: 'coral',
  gratitude: 'green',
  joy: 'orange',
  lost: 'blue',
  guilt: 'purple',
  doubt: 'teal',
};

// The verse arrives gently each time the mood or the verse changes.
const ENTER = FadeInDown.duration(420).easing(Easing.bezier(0.23, 1, 0.32, 1));
// The ten feelings and the one chosen swap places with a short fade.
const SWAP = FadeIn.duration(220);

/**
 * Pick how you feel, receive a verse for it. Once a feeling is chosen the ten options fold into
 * one line, so the verse has the screen; tapping that line opens them again.
 */
export default function MoodScreen() {
  const { state, now, t } = useStore();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [pick, setPick] = useState<{ mood: MoodId; index: number } | null>(null);
  const [choosing, setChoosing] = useState(true);

  const mood = pick ? MOODS.find((m) => m.id === pick.mood) : undefined;
  const verse = mood && pick ? findVerse(mood.verses[pick.index % mood.verses.length]) : undefined;

  const choose = (id: MoodId) => {
    const count = MOODS.find((m) => m.id === id)?.verses.length ?? 1;
    // The clock picks the starting verse, so visits differ; "another verse" then walks the list in order.
    // Tapping the feeling already chosen keeps its verse and just folds the options away.
    if (pick?.mood !== id) setPick({ mood: id, index: Math.floor(now / 60000) % count });
    setChoosing(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    <ScrollView
      ref={scroll}
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + BottomTabInset + Spacing.five },
      ]}>
      <View style={styles.column}>
        {choosing || !pick ? (
          <Animated.View key="choosing" entering={SWAP}>
            <Text style={styles.heading}>{t('mood_title')}</Text>
            <Text style={styles.body}>{t('mood_body')}</Text>

            <View style={styles.chips}>
              {MOODS.map((option) => {
                const selected = pick?.mood === option.id;
                const tint = Tints[MOOD_TINT[option.id]];
                return (
                  <View key={option.id} style={styles.slot}>
                    <PressableScale
                      style={[styles.chip, { backgroundColor: selected ? tint.ink : tint.bg }]}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => choose(option.id)}>
                      <View style={[styles.dot, { backgroundColor: selected ? '#FFFFFF' : tint.ink }]} />
                      <Text style={[styles.chipLabel, { color: selected ? '#FFFFFF' : tint.ink }]} numberOfLines={1}>
                        {t(`mood_${option.id}`)}
                      </Text>
                    </PressableScale>
                  </View>
                );
              })}
            </View>
          </Animated.View>
        ) : (
          <Animated.View key="chosen" entering={SWAP}>
            <PressableScale
              style={styles.chosen}
              accessibilityLabel={`${t(`mood_${pick.mood}`)}. ${t('mood_change')}`}
              accessibilityState={{ expanded: false }}
              onPress={() => setChoosing(true)}>
              <View style={[styles.pill, { backgroundColor: Tints[MOOD_TINT[pick.mood]].ink }]}>
                <View style={[styles.dot, styles.dotOn]} />
                <Text style={styles.pillLabel} numberOfLines={1}>
                  {t(`mood_${pick.mood}`)}
                </Text>
              </View>
              <View style={styles.change}>
                <Text style={styles.changeLabel}>{t('mood_change')}</Text>
                <Icon name="chevronDown" size={18} color={Colors.textSecondary} />
              </View>
            </PressableScale>
          </Animated.View>
        )}

        {verse && pick && (
          <View style={[styles.result, !choosing && styles.resultAlone]}>
            {/* Only the verse is keyed, so the button stays put while a new verse arrives. */}
            <Animated.View key={`${pick.mood}-${verse.id}`} entering={ENTER} style={styles.card}>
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
  content: { flexGrow: 1, paddingHorizontal: 20 },
  column: { flexGrow: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  heading: { fontFamily: Fonts.serif, fontSize: 34, lineHeight: 40, letterSpacing: -0.5, color: Colors.text },
  body: { marginTop: Spacing.two, fontFamily: Fonts.sans, fontSize: 16, lineHeight: 23, color: Colors.textSecondary },
  // Two to a row: big enough to tap without aiming, and the ten feelings fit one screen.
  chips: { marginTop: Spacing.four, flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, rowGap: 10 },
  slot: { width: '50%', paddingHorizontal: 5 },
  chip: { height: 56, paddingHorizontal: 16, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipLabel: { flex: 1, fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600' },
  // Folded: the feeling that was chosen, and the way back to the other nine.
  chosen: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  pill: {
    flexShrink: 1,
    height: 44,
    paddingLeft: 16,
    paddingRight: 20,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dotOn: { backgroundColor: '#FFFFFF' },
  pillLabel: { flexShrink: 1, fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
  change: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  changeLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '500', color: Colors.textSecondary },
  card: { borderRadius: 28, paddingHorizontal: 20, backgroundColor: Colors.surface, boxShadow: CardShadow },
  result: { marginTop: Spacing.four, gap: Spacing.three },
  // With the options folded the verse is the page: it sits in the middle of what is left of the screen.
  resultAlone: { flexGrow: 1, justifyContent: 'center', marginTop: Spacing.three },
  verse: { paddingVertical: Spacing.five, alignItems: 'center', gap: Spacing.three },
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
