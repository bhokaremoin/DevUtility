import React from 'react';
import {StyleSheet, Text, TouchableOpacity} from 'react-native';
import {BUTTON_HEIGHT, colors, radii, spacing, typography} from './theme';

interface ActionButtonProps {
  testID: string;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  /**
   * `primary` is the one filled button of a screen, `danger` is plain red text, and
   * `confirmDanger` is the button that really deletes. `success` is a primary button's feedback.
   */
  tone: 'primary' | 'secondary' | 'success' | 'danger' | 'confirmDanger';
  isDisabled?: boolean;
}

export function ActionButton({
  testID,
  label,
  accessibilityLabel,
  onPress,
  tone,
  isDisabled = false,
}: ActionButtonProps) {
  return (
    <TouchableOpacity
      testID={testID}
      style={[styles.button, buttonStyles[tone], isDisabled && styles.disabled]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{disabled: isDisabled}}>
      <Text style={[typography.button, labelStyles[tone], isDisabled && styles.disabledLabel]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    height: BUTTON_HEIGHT,
    minWidth: 76,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
  },
  disabled: {
    backgroundColor: colors.bg.muted,
    borderColor: colors.bg.muted,
  },
  disabledLabel: {
    color: colors.text.tertiary,
  },
});

const buttonStyles = StyleSheet.create({
  primary: {
    backgroundColor: colors.accent.fill,
    borderColor: colors.accent.fill,
  },
  secondary: {
    backgroundColor: colors.bg.raised,
    borderColor: colors.border.strong,
  },
  success: {
    backgroundColor: colors.semantic.successBg,
    borderColor: colors.semantic.success,
  },
  danger: {
    minWidth: 0,
    paddingHorizontal: 0,
    borderColor: 'transparent',
  },
  confirmDanger: {
    backgroundColor: colors.semantic.dangerBg,
    borderColor: colors.semantic.danger,
  },
});

const labelStyles = StyleSheet.create({
  primary: {color: colors.accent.onFill},
  secondary: {color: colors.text.primary},
  success: {color: colors.semantic.success},
  danger: {color: colors.semantic.danger},
  confirmDanger: {color: colors.semantic.danger},
});
