import { SymbolView, type SymbolViewProps } from 'expo-symbols';

const ICONS = {
  flame: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' },
  bookmark: { ios: 'bookmark', android: 'bookmark_border', web: 'bookmark_border' },
  bookmarkFill: { ios: 'bookmark.fill', android: 'bookmark', web: 'bookmark' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  book: { ios: 'book.fill', android: 'menu_book', web: 'menu_book' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  snow: { ios: 'snowflake', android: 'ac_unit', web: 'ac_unit' },
  star: { ios: 'star.fill', android: 'star', web: 'star' },
  today: { ios: 'sun.max.fill', android: 'wb_sunny', web: 'wb_sunny' },
  bible: { ios: 'text.book.closed.fill', android: 'auto_stories', web: 'auto_stories' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  back: { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' },
  journey: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
} as const satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color: string }) {
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} />;
}
