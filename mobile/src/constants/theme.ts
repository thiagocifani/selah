import '@/global.css';

import { Platform } from 'react-native';

/** Selah is a single dark theme: near-black, warm text, one gold accent. */
export const Colors = {
  background: '#09090B',
  surface: '#131316',
  surfaceRaised: '#1C1C21',
  text: '#F5F2EC',
  textSecondary: '#A1A1AA',
  textTertiary: '#63636B',
  accent: '#E8C27A',
  accentSoft: 'rgba(232,194,122,0.14)',
  onAccent: '#1A1305',
  flame: '#FF8A4C',
  hairline: 'rgba(255,255,255,0.08)',
  glass: 'rgba(255,255,255,0.07)',
  overlay: 'rgba(255,255,255,0.10)',
} as const;

/** A 1px inner ring instead of a border: it never changes layout and stays crisp on any background. */
export const Ring = 'inset 0 0 0 1px rgba(255,255,255,0.08)';
export const RingAccent = 'inset 0 0 0 1px rgba(232,194,122,0.30)';

/** Two soft glows per verse card; the feed cycles through them. */
const GLOWS = [
  ['#1D5445', '#10304A'],
  ['#3A2F78', '#1A2358'],
  ['#662B42', '#3C1F55'],
  ['#1C4474', '#0F3644'],
  ['#66481F', '#44241A'],
  ['#442C68', '#182F52'],
] as const;

export const CardBackgrounds = GLOWS.map(
  ([a, b]) =>
    `radial-gradient(circle at 10% 0%, ${a} 0%, rgba(9,9,11,0) 58%), radial-gradient(circle at 100% 100%, ${b} 0%, rgba(9,9,11,0) 52%)`,
);

export const Gradients = {
  hero: 'linear-gradient(135deg, rgba(232,194,122,0.22) 0%, rgba(232,194,122,0.03) 62%)',
  sheet: 'radial-gradient(circle at 50% 0%, rgba(232,194,122,0.20) 0%, rgba(19,19,22,0) 46%)',
  accent: 'linear-gradient(180deg, #F2D08E 0%, #DDB262 100%)',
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
export const BottomTabInset = Platform.select({ ios: 50, android: 80, default: 92 });
export const MaxContentWidth = 560;

export const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
