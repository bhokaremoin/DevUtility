import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {ActionButton} from '../../shared/ActionButton';
import {colors, spacing, typography} from '../../shared/theme';
import type {TodoError} from './useTodoData';

export function TodoErrorNotice({error}: {error: TodoError}) {
  return (
    <View style={styles.container}>
      <Text testID="todo.error" accessible style={styles.message}>
        {error.message}
      </Text>
      <ActionButton
        testID="todo.retry"
        label="Try again"
        accessibilityLabel="Try again"
        tone="secondary"
        onPress={error.retry}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: 14,
    paddingVertical: spacing.sm,
    backgroundColor: colors.semantic.dangerBg,
  },
  message: {
    ...typography.body,
    flex: 1,
    color: colors.semantic.danger,
  },
});
