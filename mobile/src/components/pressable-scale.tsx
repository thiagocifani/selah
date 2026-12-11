import { type ReactNode, useState } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { EASE_OUT } from '@/constants/theme';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** Press feedback on press-in: 3% scale over 120ms. Used by every tappable control. */
export function PressableScale({ style, children, ...props }: Props) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      pressRetentionOffset={16}
      {...props}
      onPressIn={(e) => {
        setPressed(true);
        props.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        props.onPressOut?.(e);
      }}>
      <Animated.View style={[styles.base, style, pressed && styles.pressed]}>{children}</Animated.View>
    </Pressable>
  );
}

// Reanimated CSS transition: a two-state change needs no shared value.
const styles = {
  base: {
    transform: [{ scale: 1 }],
    transitionProperty: 'transform',
    transitionDuration: '120ms',
    transitionTimingFunction: EASE_OUT,
  },
  pressed: { transform: [{ scale: 0.97 }] },
} as const;
