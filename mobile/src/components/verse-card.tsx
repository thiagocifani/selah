import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { BottomTabInset, Colors, EASE_OUT, Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import type { Verse } from '@/data/verses';
import type { Locale } from '@/i18n';
import type { Social } from '@/lib/api';
import { formatCount } from '@/lib/social';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

type Props = {
  verse: Verse;
  locale: Locale;
  height: number;
  /** True for the card that fills the screen. */
  active: boolean;
  social?: Social;
  /** False when there is no server: likes, comments and sending are hidden. */
  community: boolean;
  labels: {
    share: string;
    more: string;
    like: string;
    unlike: string;
    comments: string;
    send: string;
    snapshot: string;
  };
  onShare: (verse: Verse) => void;
  /** Opens the verse menu: study, comments, send, image, save, share. */
  onMenu: (id: string) => void;
  onLike: (verse: Verse) => void;
  onComments: (id: string) => void;
  onSend: (id: string) => void;
  onSnapshot: (id: string) => void;
};

function sizeFor(length: number) {
  if (length <= 70) return { fontSize: 36, lineHeight: 45, letterSpacing: -0.6 };
  if (length <= 140) return { fontSize: 30, lineHeight: 39, letterSpacing: -0.4 };
  if (length <= 220) return { fontSize: 25, lineHeight: 34, letterSpacing: -0.2 };
  return { fontSize: 22, lineHeight: 31, letterSpacing: -0.1 };
}

export const VerseCard = memo(function VerseCard({
  verse,
  locale,
  height,
  active,
  social,
  community,
  labels,
  onShare,
  onMenu,
  onLike,
  onComments,
  onSend,
  onSnapshot,
}: Props) {
  const reduced = useReducedMotion();
  // Counts the likes given on this card, so the heart pops for a tap and never for loaded data.
  const [pops, setPops] = useState(0);
  const text = verse.text[locale];
  const liked = !!social?.liked;

  return (
    <View style={[styles.card, { height }]}>
      {/* The verse settles into place as its card arrives; the one motion in the feed. */}
      <Animated.View style={[styles.body, settle, !active && (reduced ? restingReduced : resting)]}>
        <Pressable
          style={styles.verse}
          accessibilityRole="button"
          accessibilityHint={labels.more}
          onPress={() => onMenu(verse.id)}>
          <Text style={[styles.text, sizeFor(text.length)]}>{text}</Text>
          <Text style={styles.reference}>{verse.ref[locale]}</Text>
        </Pressable>
      </Animated.View>

      <View style={styles.railArea} pointerEvents="box-none">
        <View style={styles.rail} pointerEvents="box-none">
          {community && (
            <>
              <RailButton
                label={liked ? labels.unlike : labels.like}
                selected={liked}
                count={social?.likes}
                onPress={() => {
                  if (!liked) setPops((n) => n + 1);
                  onLike(verse);
                }}>
                <Animated.View key={pops} style={pops > 0 && !reduced ? pop : undefined}>
                  <Icon name={liked ? 'heartFill' : 'heart'} size={ICON} color={liked ? Colors.flame : Colors.text} />
                </Animated.View>
              </RailButton>
              <RailButton label={labels.comments} count={social?.comments} onPress={() => onComments(verse.id)}>
                <Icon name="comment" size={ICON} color={Colors.text} />
              </RailButton>
              <RailButton label={labels.send} onPress={() => onSend(verse.id)}>
                <Icon name="plane" size={ICON} color={Colors.text} />
              </RailButton>
            </>
          )}
          <RailButton label={labels.snapshot} onPress={() => onSnapshot(verse.id)}>
            <Icon name="camera" size={ICON} color={Colors.text} />
          </RailButton>
          <RailButton label={labels.share} onPress={() => onShare(verse)}>
            <Icon name="share" size={ICON} color={Colors.text} />
          </RailButton>
          <RailButton label={labels.more} onPress={() => onMenu(verse.id)}>
            <Icon name="more" size={ICON} color={Colors.text} />
          </RailButton>
        </View>
      </View>

    </View>
  );
});

function RailButton({
  label,
  selected,
  count,
  onPress,
  children,
}: {
  label: string;
  selected?: boolean;
  count?: number;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const shown = formatCount(count ?? 0);
  return (
    <PressableScale
      style={styles.railButton}
      hitSlop={4}
      accessibilityLabel={shown ? `${label}: ${shown}` : label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}>
      {children}
      {shown !== '' && <Text style={styles.count}>{shown}</Text>}
    </PressableScale>
  );
}

// Reanimated CSS transition and keyframes: two-state changes need no shared values.
const settle = {
  opacity: 1,
  transform: [{ translateY: 0 }],
  transitionProperty: ['opacity', 'transform'] as string[],
  transitionDuration: '420ms',
  transitionTimingFunction: EASE_OUT,
};
const resting = { opacity: 0.2, transform: [{ translateY: 12 }] };
const restingReduced = { opacity: 0.2 };
const pop = {
  animationName: {
    from: { transform: [{ scale: 0.7 }] },
    '55%': { transform: [{ scale: 1.22 }] },
    to: { transform: [{ scale: 1 }] },
  },
  animationDuration: '320ms',
  animationTimingFunction: EASE_OUT,
} as const;

const ICON = 21;
// The rail's width, mirrored on the left so the verse stays optically centred.
const RAIL = 36;

const styles = StyleSheet.create({
  card: {
    width: '100%',
    paddingHorizontal: Spacing.four,
    paddingTop: 96,
    paddingBottom: BottomTabInset + Spacing.three,
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  body: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: RAIL,
  },
  verse: { alignItems: 'center', gap: Spacing.three },
  text: { fontFamily: Fonts.serif, textAlign: 'center', color: Colors.text },
  reference: {
    textAlign: 'center',
    fontFamily: Fonts.sans,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: Colors.accent,
  },
  railArea: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    bottom: BottomTabInset + Spacing.four,
    alignItems: 'center',
  },
  rail: { width: '100%', maxWidth: MaxContentWidth, alignItems: 'flex-end', gap: 4 },
  // Bare icons: the verse is the only thing on the page with weight.
  railButton: { width: RAIL, minHeight: 42, alignItems: 'center', justifyContent: 'center', gap: 1 },
  count: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    color: Colors.textSecondary,
  },
});
