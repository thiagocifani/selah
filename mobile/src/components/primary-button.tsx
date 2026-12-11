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
    minHeight: 52,
    paddingHorizontal: Spacing.four,
    paddingVertical: 12,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    // The one filled button on a screen: slate ink, so it is clear without adding a colour.
    backgroundColor: Colors.text,
  },
  disabled: { opacity: 0.4 },
  label: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600', letterSpacing: -0.1, textAlign: 'center', color: Colors.onAccent },
});
