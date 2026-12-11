import '@/global.css';

import { Platform } from 'react-native';

/**
 * Selah is one light theme: cream paper, white cards, slate ink and the gold of the logo.
 * Colour beyond that is kept for things that carry meaning (streak, goal, progress): see Tints.
 */
export const Colors = {
  background: '#FDF8F4',
  /** Cards and fields, lifted off the cream page. */
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  /** Wells: segmented controls, empty slots, anything set into the page. */
  sunken: '#F4EDE7',
  text: '#25323A',
  textSecondary: '#6C7881',
  textTertiary: '#A1A8AC',
  /** References, verse numbers and small marks. Dark enough to read on cream. */
  accent: '#8A5A12',
  accentSoft: 'rgba(138,90,18,0.10)',
  onAccent: '#FFFFFF',
  /** The logo's gold; for fills on dark surfaces, never for text on light ones. */
  gold: '#E0AC4A',
  /** The dark card: the one place the page inverts. */
  ink: '#1F2A31',
  flame: '#E8590C',
  hairline: 'rgba(37,50,58,0.10)',
  glass: 'rgba(37,50,58,0.035)',
  overlay: 'rgba(37,50,58,0.07)',
} as const;

/** Pastel pairs: `bg` behind, `ink` for the icon or text on it (each pair passes AA). */
export const Tints = {
  orange: { bg: '#FDEBD9', ink: '#B4530B' },
  gold: { bg: '#FAEFD2', ink: '#8A5A12' },
  blue: { bg: '#DCEBFC', ink: '#1363C7' },
  green: { bg: '#E3F1E6', ink: '#2A7A40' },
  purple: { bg: '#EDE9FE', ink: '#6D34D6' },
  coral: { bg: '#FCE4E7', ink: '#C22F45' },
  teal: { bg: '#DDF1EF', ink: '#1F756E' },
} as const;
export type Tint = keyof typeof Tints;

/** A 1px inner ring instead of a border: it never changes layout and stays crisp on any background. */
export const Ring = 'inset 0 0 0 1px rgba(37,50,58,0.08)';
export const RingAccent = 'inset 0 0 0 1px rgba(138,90,18,0.45)';
/** A white card resting on the cream page. */
export const CardShadow = '0 0 0 1px rgba(37,50,58,0.06), 0 1px 2px rgba(37,50,58,0.04), 0 6px 16px rgba(37,50,58,0.04)';
/** Lifts floating chrome (tab bar, toast) off the page. */
export const Lift = '0 10px 30px rgba(37,50,58,0.12), 0 1px 2px rgba(37,50,58,0.06)';

export const Gradients = {
  hero: 'linear-gradient(135deg, rgba(138,90,18,0.10) 0%, rgba(138,90,18,0.02) 62%)',
  sheet: 'radial-gradient(circle at 50% 0%, rgba(224,172,74,0.22) 0%, rgba(253,248,244,0) 46%)',
  /** The dark card: slate with a little of the logo's gold in one corner. */
  ink: 'radial-gradient(circle at 100% 0%, rgba(224,172,74,0.30) 0%, rgba(224,172,74,0) 58%), linear-gradient(140deg, #2D3D47 0%, #1A2329 100%)',
} as const;

const sans = Platform.select({ ios: 'system-ui', web: 'var(--font-display)', default: 'normal' });

/** Scripture and headings are set in Newsreader, loaded in the root layout. */
export const Fonts = {
  sans,
  serif: 'Newsreader_400Regular',
  serifItalic: 'Newsreader_400Regular_Italic',
  serifMedium: 'Newsreader_500Medium',
} as const;

export const Spacing = { half: 2, one: 4, two: 8, three: 16, four: 24, five: 32, six: 64 } as const;

/** Space the tab bar covers at the bottom of a full-bleed screen. */
export const BottomTabInset = Platform.select({ ios: 50, android: 80, default: 68 });
export const MaxContentWidth = 560;

export const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
