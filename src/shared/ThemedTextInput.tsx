import React, {forwardRef, useState} from 'react';
import {StyleSheet, TextInput, TextInputProps} from 'react-native';
import {colors, radii, spacing, typography} from './theme';

interface ThemedTextInputProps extends TextInputProps {
  /** Code is set in a monospaced font, for snippet and clipboard contents. */
  isCode?: boolean;
}

/** A text field that outlines itself in the accent color, in place of the blue macOS focus ring. */
export const ThemedTextInput = forwardRef<TextInput, ThemedTextInputProps>(function ThemedTextInput(
  {isCode = false, style, onFocus, onBlur, ...inputProps},
  ref,
) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <TextInput
      ref={ref}
      {...inputProps}
      enableFocusRing={false}
      cursorColor={colors.accent.focus}
      selectionColor={colors.accent.selection}
      placeholderTextColor={colors.text.tertiary}
      style={[styles.field, isCode ? styles.code : styles.body, isFocused && styles.focused, style]}
      onFocus={event => {
        setIsFocused(true);
        onFocus?.(event);
      }}
      onBlur={event => {
        setIsFocused(false);
        onBlur?.(event);
      }}
    />
  );
});

const styles = StyleSheet.create({
  field: {
    backgroundColor: colors.bg.field,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border.strong,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text.primary,
  },
  focused: {
    borderColor: colors.accent.focus,
  },
  // No line height: with one, typed text sits higher than the placeholder.
  body: {fontSize: typography.body.fontSize},
  code: typography.code,
});
