import React from 'react';
import {Pressable, PressableProps, StyleProp, StyleSheet, ViewStyle} from 'react-native';

interface ClickTargetProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
}

/**
 * The clickable part of a button.
 *
 * The panels can be dragged by their background, and macOS takes a press on an ordinary view as the
 * start of a drag when a text editor lies behind it, such as a dialog button above the detail
 * editor. Pressable opts out of dragging; `box-only` makes sure the press lands on it, not its label.
 */
export function ClickTarget({style, ...pressableProps}: ClickTargetProps) {
  return (
    <Pressable
      accessibilityRole="button"
      {...pressableProps}
      pointerEvents="box-only"
      style={({pressed}) => [style, pressed && styles.pressed]}
    />
  );
}

const styles = StyleSheet.create({
  pressed: {
    opacity: 0.7,
  },
});
