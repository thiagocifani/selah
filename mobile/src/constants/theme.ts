import '@/global.css';

import { Platform } from 'react-native';

/** Selah is one light theme: white paper, ink text, tonal buttons and a single bronze accent. */
export const Colors = {
  background: '#FFFFFF',
  surface: '#F6F5F1',
  surfaceRaised: '#FFFFFF',
  text: '#141416',
  textSecondary: '#5F5F68',
  textTertiary: '#9A9AA3',
  /** References, verse numbers and small marks. Dark enough to read on white. */
  accent: '#8A5A12',
  accentSoft: 'rgba(138,90,18,0.10)',
  onAccent: '#FFFFFF',
  flame: '#E5532D',
  hairline: 'rgba(0,0,0,0.08)',
  glass: 'rgba(0,0,0,0.035)',
  overlay: 'rgba(0,0,0,0.06)',
} as const;

/** A 1px inner ring instead of a border: it never changes layout and stays crisp on any background. */
export const Ring = 'inset 0 0 0 1px rgba(0,0,0,0.07)';
export const RingAccent = 'inset 0 0 0 1px rgba(138,90,18,0.45)';
/** Lifts floating chrome (tab bar, toast) off the page. */
export const Lift = '0 10px 30px rgba(0,0,0,0.10), 0 1px 2px rgba(0,0,0,0.06)';

export const Gradients = {
  hero: 'linear-gradient(135deg, rgba(138,90,18,0.10) 0%, rgba(138,90,18,0.02) 62%)',
  sheet: 'radial-gradient(circle at 50% 0%, rgba(138,90,18,0.10) 0%, rgba(255,255,255,0) 46%)',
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
