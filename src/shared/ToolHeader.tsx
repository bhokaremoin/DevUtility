import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {
  BUTTON_HEIGHT,
  CLOSE_BUTTON_CENTER_Y,
  CLOSE_BUTTON_CLEARANCE,
  HEADER_HEIGHT,
  colors,
  spacing,
  typography,
} from './theme';

interface ToolHeaderProps {
  title: string;
  children: React.ReactNode;
}

export function ToolHeader({title, children}: ToolHeaderProps) {
  return (
    <View style={styles.container}>
      <Text testID="header.title" accessible style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.actions}>{children}</View>
    </View>
  );
}

interface HeaderButtonProps {
  testID: string;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  // Text-only buttons, as macOS toolbars do: the colour alone says how routine the action is.
  tone: 'accent' | 'quiet';
}

export function HeaderButton({testID, label, accessibilityLabel, onPress, tone}: HeaderButtonProps) {
  return (
    <TouchableOpacity
      testID={testID}
      style={styles.button}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}>
      <Text style={labelStyles[tone]}>{label}</Text>
    </TouchableOpacity>
  );
}

const BORDER_WIDTH = 1;

const styles = StyleSheet.create({
  container: {
    height: HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: CLOSE_BUTTON_CLEARANCE,
    paddingRight: spacing.sm,
    // Centers the title and the actions on the close button, which macOS places itself.
    paddingBottom: HEADER_HEIGHT - 2 * CLOSE_BUTTON_CENTER_Y - BORDER_WIDTH,
    backgroundColor: colors.bg.header,
    borderBottomWidth: BORDER_WIDTH,
    borderBottomColor: colors.border.default,
  },
  title: {
    ...typography.bodyBold,
    color: colors.text.primary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  button: {
    height: BUTTON_HEIGHT,
    minWidth: BUTTON_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
});

const labelStyles = StyleSheet.create({
  accent: {
    ...typography.button,
    color: colors.accent.text,
  },
  quiet: {
    ...typography.button,
    color: colors.text.tertiary,
  },
});
