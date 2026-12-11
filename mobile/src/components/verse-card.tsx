import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomTabInset, Colors, Fonts, Gradients, MaxContentWidth, Ring, Spacing } from '@/constants/theme';
import type { Verse } from '@/data/verses';
import type { Locale } from '@/i18n';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

type Props = {
  verse: Verse;
  locale: Locale;
  height: number;
  background: string;
  saved: boolean;
  labels: { save: string; saved: string; share: string; deeper: string };
  onToggleSaved: (id: string) => void;
  onShare: (verse: Verse) => void;
  onStudy: (id: string) => void;
};

function sizeFor(length: number) {
  if (length <= 70) return { fontSize: 38, lineHeight: 46, letterSpacing: -0.6 };
  if (length <= 140) return { fontSize: 31, lineHeight: 40, letterSpacing: -0.4 };
  return { fontSize: 25, lineHeight: 35, letterSpacing: -0.2 };
}

export const VerseCard = memo(function VerseCard({
  verse,
  locale,
  height,
  background,
  saved,
  labels,
  onToggleSaved,
  onShare,
  onStudy,
}: Props) {
  const text = verse.text[locale];
  return (
    <View style={[styles.card, { height, backgroundImage: background }]}>
      <View style={styles.body}>
        <Text style={styles.mark} accessible={false}>
          “
        </Text>
        <Text style={[styles.text, sizeFor(text.length)]}>{text}</Text>
        <View style={styles.attribution}>
          <View style={styles.dash} />
          <Text style={styles.reference}>{verse.ref[locale]}</Text>
        </View>
      </View>

      <View style={styles.bar}>
        <PressableScale
          style={styles.iconButton}
          hitSlop={4}
          accessibilityLabel={saved ? labels.saved : labels.save}
          accessibilityState={{ selected: saved }}
          onPress={() => onToggleSaved(verse.id)}>
          <Icon name={saved ? 'bookmarkFill' : 'bookmark'} color={saved ? Colors.accent : Colors.text} />
        </PressableScale>
        <PressableScale
          style={styles.iconButton}
          hitSlop={4}
          accessibilityLabel={labels.share}
          onPress={() => onShare(verse)}>
          <Icon name="share" color={Colors.text} />
        </PressableScale>
        <View style={styles.spacer} />
        <PressableScale style={styles.deeper} hitSlop={4} onPress={() => onStudy(verse.id)}>
          <Icon name="book" size={18} color={Colors.onAccent} />
          <Text style={styles.deeperLabel}>{labels.deeper}</Text>
        </PressableScale>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: '100%',
    paddingHorizontal: Spacing.four,
    paddingTop: 120,
    paddingBottom: BottomTabInset + Spacing.three,
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  body: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    justifyContent: 'center',
  },
  mark: {
    height: 56,
    fontFamily: Fonts.serifItalic,
    fontSize: 96,
    lineHeight: 104,
    color: Colors.accent,
    opacity: 0.45,
  },
  text: {
    fontFamily: Fonts.serif,
    color: Colors.text,
  },
  attribution: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: Spacing.four,
  },
  dash: { width: 24, height: 1, backgroundColor: Colors.accent },
  reference: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: Colors.accent,
  },
  bar: {
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    padding: 6,
    borderRadius: 32,
    backgroundColor: Colors.glass,
    boxShadow: Ring,
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spacer: { flex: 1 },
  deeper: {
    height: 48,
    paddingHorizontal: 22,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    backgroundColor: Colors.accent,
    backgroundImage: Gradients.accent,
  },
  deeperLabel: {
    fontFamily: Fonts.sans,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: Colors.onAccent,
  },
});
