import { StyleSheet, Text } from 'react-native';

import { Colors, Fonts, Spacing } from '@/constants/theme';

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
    minHeight: 48,
    paddingHorizontal: Spacing.four,
    paddingVertical: 12,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    // Tonal, not filled: the action is clear without shouting over the scripture.
    backgroundColor: Colors.overlay,
  },
  disabled: { opacity: 0.4 },
  label: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '500', letterSpacing: -0.1, textAlign: 'center', color: Colors.text },
});
