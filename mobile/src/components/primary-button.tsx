import { StyleSheet, Text } from 'react-native';

import { Colors, Fonts, Gradients, Spacing } from '@/constants/theme';

import { PressableScale } from './pressable-scale';

export function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <PressableScale style={[styles.button, disabled && styles.disabled]} disabled={disabled} onPress={onPress}>
      <Text style={styles.label}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    paddingHorizontal: Spacing.four,
    paddingVertical: 14,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
    backgroundImage: Gradients.accent,
    boxShadow: '0 10px 28px rgba(232,194,122,0.22)',
  },
  disabled: { opacity: 0.5 },
  label: { fontFamily: Fonts.sans, fontSize: 17, fontWeight: '600', letterSpacing: -0.2, textAlign: 'center', color: Colors.onAccent },
});
