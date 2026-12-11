import { TabList, type TabListProps, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Ring } from '@/constants/theme';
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
  const color = isFocused ? Colors.accent : Colors.textSecondary;
  return (
    <Pressable {...props} style={[styles.tab, isFocused && styles.tabFocused]}>
      <Icon name={icon} size={20} color={color} />
      <Text style={[styles.tabLabel, { color }]}>{children}</Text>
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
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 16, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    gap: 4,
    padding: 6,
    borderRadius: 34,
    backgroundColor: 'rgba(22,22,26,0.94)',
    boxShadow: `${Ring}, 0 12px 32px rgba(0,0,0,0.45)`,
  },
  tab: {
    width: 92,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabFocused: { backgroundColor: Colors.accentSoft },
  tabLabel: { fontFamily: Fonts.sans, fontSize: 11, fontWeight: '600' },
});
