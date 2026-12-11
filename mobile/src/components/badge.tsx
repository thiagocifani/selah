import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import type { AchievementId } from '@/lib/game';

import { Icon, type IconName } from './icon';

/**
 * Selah's own badges: a medallion per achievement, drawn with plain views so it looks the same
 * on iPhone, Android and the web. Each has its colour, its mark and the number it stands for.
 * Until it is earned the same medallion is shown in grey with a lock.
 */
const DESIGNS: Record<AchievementId, { from: string; to: string; rim: string; icon: IconName; number: string }> = {
  first_verse: { from: '#F6D58A', to: '#C98A1B', rim: '#8A5A12', icon: 'book', number: '1' },
  streak_3: { from: '#FFC48A', to: '#E8590C', rim: '#9A3A06', icon: 'flame', number: '3' },
  streak_7: { from: '#FFA3A8', to: '#D2334A', rim: '#8E1F31', icon: 'flame', number: '7' },
  streak_30: { from: '#C9B4FF', to: '#6D34D6', rim: '#45208F', icon: 'flame', number: '30' },
  verses_50: { from: '#A9D0FB', to: '#1363C7', rim: '#134486', icon: 'bible', number: '50' },
  verses_250: { from: '#A3E0D9', to: '#1F756E', rim: '#12504B', icon: 'bible', number: '250' },
  goals_7: { from: '#B4E0BE', to: '#2A7A40', rim: '#1B5229', icon: 'check', number: '7' },
};

const LOCKED = { from: '#F1EAE4', to: '#DDD4CC', rim: '#C9BFB6' };

export function Badge({ id, earned, size = 96 }: { id: AchievementId; earned: boolean; size?: number }) {
  const design = DESIGNS[id];
  const colors = earned ? design : LOCKED;
  const inner = size * 0.8;
  const digits = design.number.length;
  const numberSize = size * (digits === 1 ? 0.4 : digits === 2 ? 0.34 : 0.26);
  const chip = size * 0.3;
  return (
    <View style={{ width: size, height: size + chip * 0.35 }} accessible={false}>
      {/* The rim, then the face: two discs, the face lit from the top left. */}
      <View
        style={[
          styles.disc,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: colors.rim,
            boxShadow: earned ? `0 ${size * 0.08}px ${size * 0.2}px ${design.to}55` : 'none',
          },
        ]}>
        <View
          style={[
            styles.disc,
            {
              width: inner,
              height: inner,
              borderRadius: inner / 2,
              backgroundColor: colors.to,
              backgroundImage: `linear-gradient(145deg, ${colors.from} 0%, ${colors.to} 78%)`,
              boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.45)',
            },
          ]}>
          {earned ? (
            <Text style={[styles.number, { fontSize: numberSize, lineHeight: numberSize * 1.1 }]}>{design.number}</Text>
          ) : (
            <Icon name="lock" size={size * 0.26} color="#A1968C" />
          )}
        </View>
      </View>
      {/* What the number counts: a small white seal overlapping the bottom edge. */}
      <View
        style={[
          styles.chip,
          { width: chip, height: chip, borderRadius: chip / 2, left: (size - chip) / 2, top: size - chip * 0.65 },
        ]}>
        <Icon name={design.icon} size={chip * 0.56} color={earned ? design.to : '#A1968C'} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: Fonts.serifMedium, color: '#FFFFFF', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  chip: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    boxShadow: '0 1px 3px rgba(37,50,58,0.18)',
  },
});
