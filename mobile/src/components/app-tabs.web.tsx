import { TabList, type TabListProps, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, MaxContentWidth, Tints } from '@/constants/theme';
import { useStore } from '@/lib/store';

import { Icon, type IconName } from './icon';

export default function AppTabs() {
  const { t } = useStore();
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <FloatingBar>
          <TabTrigger name="index" href="/" asChild>
            <TabButton icon="today">{t('tab_today')}</TabButton>
          </TabTrigger>
          <TabTrigger name="bible" href="/bible" asChild>
            <TabButton icon="bible">{t('tab_bible')}</TabButton>
          </TabTrigger>
          <TabTrigger name="mood" href="/mood" asChild>
            <TabButton icon="mood">{t('tab_mood')}</TabButton>
          </TabTrigger>
          <TabTrigger name="journey" href="/journey" asChild>
            <TabButton icon="journey">{t('tab_journey')}</TabButton>
          </TabTrigger>
        </FloatingBar>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & { icon: IconName };

// Tabs are peers: switching never animates.
function TabButton({ children, isFocused, icon, ...props }: TabButtonProps) {
  const color = isFocused ? Colors.text : Colors.textSecondary;
  return (
    <Pressable {...props} style={styles.tab} accessibilityState={{ selected: !!isFocused }}>
      <View style={[styles.pill, isFocused && styles.pillOn]}>
        <Icon name={icon} size={21} color={isFocused ? Tints.gold.ink : color} />
      </View>
      <Text style={[styles.tabLabel, { color }, isFocused && styles.tabLabelOn]}>{children}</Text>
    </Pressable>
  );
}

function FloatingBar(props: TabListProps) {
  return (
    <View {...props} style={styles.wrap} pointerEvents="box-none">
      <View style={styles.bar}>{props.children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  // A flat bar with a hairline: the chrome stays out of the way of the page.
  // Fixed to the window, not to the page: a phone browser's own toolbar slides in and out,
  // and a bar positioned inside the page would slide with it.
  wrap: {
    position: 'fixed' as 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    backgroundColor: 'rgba(253,248,244,0.97)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.hairline,
    paddingBottom: 'env(safe-area-inset-bottom)' as unknown as number,
  },
  bar: { width: '100%', maxWidth: MaxContentWidth, flexDirection: 'row' },
  tab: { flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', gap: 2 },
  // The current tab sits on a soft gold pill, so it reads at a glance without a heavy bar.
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pillOn: { backgroundColor: Tints.gold.bg },
  tabLabel: { fontFamily: Fonts.sans, fontSize: 11, fontWeight: '500' },
  tabLabelOn: { fontWeight: '700' },
});
