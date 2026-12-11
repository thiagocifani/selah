import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeInUp, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Fonts, Spacing } from '@/constants/theme';

import { Icon } from './icon';

// Built once: the goal is reached at most once a day, so this is the one place
// in the feed that gets an entrance animation.
const ENTER = FadeInUp.duration(280).easing(Easing.bezier(0.23, 1, 0.32, 1));
const EXIT = FadeOut.duration(180);

export function GoalToast({ title, body }: { title: string; body: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + 68 }]}>
      <Animated.View entering={ENTER} exiting={EXIT} style={styles.toast} accessibilityLiveRegion="polite">
        <View style={styles.badge}>
          <Icon name="flame" size={20} color={Colors.onAccent} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: Spacing.four },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 20,
    borderRadius: 20,
    backgroundColor: Colors.surfaceRaised,
    boxShadow: 'inset 0 0 0 1px rgba(232,194,122,0.30), 0 12px 32px rgba(0,0,0,0.45)',
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
  },
  copy: { gap: 2 },
  title: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '700', color: Colors.text },
  body: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.textSecondary, fontVariant: ['tabular-nums'] },
});
