import { NativeTabs } from 'expo-router/native-tabs';

import { Colors } from '@/constants/theme';
import { useStore } from '@/lib/store';

export default function AppTabs() {
  const { t } = useStore();
  return (
    <NativeTabs
      backgroundColor={Colors.background}
      tintColor={Colors.text}
      labelStyle={{ selected: { color: Colors.text } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t('tab_today')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="sun.max.fill" md="wb_sunny" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="bible">
        <NativeTabs.Trigger.Label>{t('tab_bible')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="text.book.closed.fill" md="auto_stories" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="mood">
        <NativeTabs.Trigger.Label>{t('tab_mood')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="face.smiling" md="mood" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="journey">
        <NativeTabs.Trigger.Label>{t('tab_journey')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="chart.bar.fill" md="bar_chart" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
