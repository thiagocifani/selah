import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Fonts, MaxContentWidth, Spacing } from '@/constants/theme';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

/** Header for pushed screens: a back button and a title. */
export function ScreenHeader({ title, backLabel }: { title: string; backLabel: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + Spacing.two }]}>
      <View style={styles.row}>
        <PressableScale
          style={styles.back}
          accessibilityLabel={backLabel}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/bible'))}>
          <Icon name="back" size={18} color={Colors.text} />
        </PressableScale>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.two, alignItems: 'center' },
  row: { width: '100%', maxWidth: MaxContentWidth, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.overlay,
  },
  title: { flex: 1, fontFamily: Fonts.sans, fontSize: 17, fontWeight: '600', color: Colors.text },
});
