import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, EASE_OUT, Fonts, MaxContentWidth, Ring, Spacing, Tints } from '@/constants/theme';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

type Action = { label: string; onPress: () => void };
type Props = {
  streak: number;
  readToday: number;
  goal: number;
  /** The goal in words, read by screen readers; the pill itself shows "3/5". */
  label: string;
  /** Liked and saved verses. */
  library: Action;
  /** Verses friends sent; left out when there is no server. */
  inbox?: Action & { unread: number };
  /** Saves the verse on screen; left out on the end card. */
  bookmark?: Action & { saved: boolean };
};

/** Pinned over the feed: progress on the left, the reader's own things on the right. */
export function FeedHeader({ streak, readToday, goal, label, library, inbox, bookmark }: Props) {
  const insets = useSafeAreaInsets();
  const ratio = Math.min(1, readToday / goal);
  const active = streak > 0;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingTop: insets.top + Spacing.three }]}>
      <View style={styles.row} pointerEvents="box-none">
        <View style={styles.group} pointerEvents="none">
          <View style={[styles.pill, active && styles.pillStreak]}>
            <Icon name="flame" size={17} color={active ? Colors.flame : Colors.textTertiary} />
            <Text style={[styles.count, active ? styles.countStreak : styles.muted]}>{streak}</Text>
          </View>
          <View style={[styles.pill, ratio >= 1 && styles.pillDone]} accessible accessibilityLabel={label}>
            {ratio >= 1 ? (
              <Icon name="check" size={16} color={Tints.green.ink} />
            ) : (
              <View style={styles.track}>
                <Animated.View style={[fill, { width: `${ratio * 100}%` }]} />
              </View>
            )}
            <Text style={[styles.count, ratio >= 1 && styles.countDone]}>
              {Math.min(readToday, goal)}/{goal}
            </Text>
          </View>
        </View>
        <View style={styles.actions} pointerEvents="box-none">
          <PressableScale style={styles.round} hitSlop={4} accessibilityLabel={library.label} onPress={library.onPress}>
            <Icon name="heart" size={21} color={Colors.text} />
          </PressableScale>
          {inbox && (
            <PressableScale
              style={styles.round}
              hitSlop={4}
              accessibilityLabel={inbox.unread > 0 ? `${inbox.label}: ${inbox.unread}` : inbox.label}
              onPress={inbox.onPress}>
              <Icon name="inbox" size={21} color={Colors.text} />
              {inbox.unread > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{inbox.unread > 9 ? '9+' : inbox.unread}</Text>
                </View>
              )}
            </PressableScale>
          )}
          {bookmark && (
            <PressableScale
              style={styles.round}
              hitSlop={4}
              accessibilityLabel={bookmark.label}
              accessibilityState={{ selected: bookmark.saved }}
              onPress={bookmark.onPress}>
              <Icon
                name={bookmark.saved ? 'bookmarkFill' : 'bookmark'}
                size={21}
                color={bookmark.saved ? Colors.accent : Colors.text}
              />
            </PressableScale>
          )}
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
    gap: Spacing.two,
  },
  group: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  actions: { flexDirection: 'row', alignItems: 'center', marginRight: -9 },
  // Two small chips: the streak warms up once it is alive, the goal turns green when met.
  pill: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  pillStreak: { backgroundColor: Tints.orange.bg, boxShadow: 'none' },
  pillDone: { backgroundColor: Tints.green.bg, boxShadow: 'none' },
  countStreak: { color: Tints.orange.ink },
  countDone: { color: Tints.green.ink },
  round: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.flame,
  },
  badgeText: { fontFamily: Fonts.sans, fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums'], color: '#FFFFFF' },
  count: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    color: Colors.text,
  },
  muted: { color: Colors.textSecondary },
  track: {
    width: 32,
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
  backgroundColor: Tints.green.ink,
  transitionProperty: 'width',
  transitionDuration: '250ms',
  transitionTimingFunction: EASE_OUT,
} as const;
