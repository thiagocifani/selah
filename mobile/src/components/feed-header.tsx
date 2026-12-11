import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, EASE_OUT, Fonts, MaxContentWidth, Ring, Spacing } from '@/constants/theme';

import { Icon } from './icon';

type Props = { streak: number; readToday: number; goal: number; label: string };

/** Streak and daily-goal progress, pinned over the feed as two glass pills. */
export function FeedHeader({ streak, readToday, goal, label }: Props) {
  const insets = useSafeAreaInsets();
  const ratio = Math.min(1, readToday / goal);
  const active = streak > 0;
  return (
    <View pointerEvents="none" style={[styles.wrap, { paddingTop: insets.top + Spacing.three }]}>
      <View style={styles.row}>
        <View style={styles.pill}>
          <Icon name="flame" size={17} color={active ? Colors.flame : Colors.textTertiary} />
          <Text style={[styles.count, !active && styles.muted]}>{streak}</Text>
        </View>
        <View style={styles.pill}>
          <Text style={styles.label}>{label}</Text>
          <View style={styles.track}>
            <Animated.View style={[fill, { width: `${ratio * 100}%` }]} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
  },
  row: {
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  pill: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.glass,
    boxShadow: Ring,
  },
  count: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: Colors.text,
  },
  muted: { color: Colors.textSecondary },
  label: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    color: Colors.text,
  },
  track: {
    width: 44,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: Colors.overlay,
  },
});

// Absolutely positioned and childless, so animating width re-lays-out nothing else.
const fill = {
  position: 'absolute',
  left: 0,
  top: 0,
  bottom: 0,
  borderRadius: 2,
  backgroundColor: Colors.accent,
  transitionProperty: 'width',
  transitionDuration: '250ms',
  transitionTimingFunction: EASE_OUT,
} as const;
