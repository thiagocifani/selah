import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import light from 'expo-symbols/androidWeights/light';

// One light stroke everywhere: icons should sit quietly next to the text.
const WEIGHT = { ios: 'light', android: light } as const;

const ICONS = {
  flame: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' },
  bookmark: { ios: 'bookmark', android: 'bookmark_border', web: 'bookmark_border' },
  bookmarkFill: { ios: 'bookmark.fill', android: 'bookmark', web: 'bookmark' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  copy: { ios: 'doc.on.doc', android: 'content_copy', web: 'content_copy' },
  note: { ios: 'square.and.pencil', android: 'edit_note', web: 'edit_note' },
  bulb: { ios: 'lightbulb', android: 'lightbulb', web: 'lightbulb' },
  language: { ios: 'character.book.closed', android: 'translate', web: 'translate' },
  link: { ios: 'link', android: 'link', web: 'link' },
  book: { ios: 'book.fill', android: 'menu_book', web: 'menu_book' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  circle: { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' },
  calendar: { ios: 'calendar', android: 'event', web: 'event' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  snow: { ios: 'snowflake', android: 'ac_unit', web: 'ac_unit' },
  star: { ios: 'star.fill', android: 'star', web: 'star' },
  today: { ios: 'sun.max.fill', android: 'wb_sunny', web: 'wb_sunny' },
  bible: { ios: 'text.book.closed.fill', android: 'auto_stories', web: 'auto_stories' },
  heart: { ios: 'heart', android: 'favorite_border', web: 'favorite_border' },
  heartFill: { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
  comment: { ios: 'bubble.left', android: 'chat_bubble_outline', web: 'chat_bubble_outline' },
  flag: { ios: 'flag', android: 'flag', web: 'flag' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  send: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  camera: { ios: 'camera.viewfinder', android: 'photo_camera', web: 'photo_camera' },
  mood: { ios: 'face.smiling', android: 'mood', web: 'mood' },
  more: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  chevron: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  plane: { ios: 'paperplane', android: 'send', web: 'send' },
  inbox: { ios: 'tray', android: 'inbox', web: 'inbox' },
  block: { ios: 'hand.raised', android: 'block', web: 'block' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  back: { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' },
  person: { ios: 'person.crop.circle', android: 'person', web: 'person' },
  download: { ios: 'arrow.down.to.line', android: 'download', web: 'download' },
  bell: { ios: 'bell', android: 'notifications', web: 'notifications' },
  journey: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
} as const satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color: string }) {
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} weight={WEIGHT} />;
}
