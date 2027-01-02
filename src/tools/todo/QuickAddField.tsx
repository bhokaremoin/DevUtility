import React, {RefObject} from 'react';
import {StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {ThemedTextInput} from '../../shared/ThemedTextInput';
import {colors, radii, spacing, typography} from '../../shared/theme';
import type {QuickAddPart} from './core/quickAdd';
import type {QuickAddChip} from './core/quickAddChips';
import type {useQuickAdd} from './useQuickAdd';

interface QuickAddFieldProps {
  inputRef: RefObject<TextInput>;
  quickAdd: ReturnType<typeof useQuickAdd>;
}

export function QuickAddField({inputRef, quickAdd}: QuickAddFieldProps) {
  const {text, chips, message, addedNote, changeText, makePlain, submit} = quickAdd;

  const makePlainAndGoOnTyping = (part: QuickAddPart) => {
    makePlain(part);
    inputRef.current?.focus();
  };

  return (
    <View style={styles.container}>
      <ThemedTextInput
        testID="todo.add"
        ref={inputRef}
        style={styles.input}
        value={text}
        onChangeText={changeText}
        onSubmitEditing={submit}
        blurOnSubmit={false}
        placeholder="Add a task"
        accessibilityLabel="Add a task"
      />
      <View style={styles.parts}>
        {chips.map((chip, index) => (
          <PartChip
            key={`${chip.part.field} ${chip.part.start}`}
            testID={`todo.add.part.${index}`}
            chip={chip}
            onPress={makePlainAndGoOnTyping}
          />
        ))}
        {message !== null ? (
          <Text testID="todo.add.message" accessible style={styles.message}>
            {message}
          </Text>
        ) : (
          chips.length === 0 && (
            <Text testID="todo.add.hint" accessible style={styles.hint}>
              {addedNote ?? (text.trim() === '' ? EXAMPLE : 'No date. Press Return to add.')}
            </Text>
          )
        )}
      </View>
    </View>
  );
}

const EXAMPLE = 'Try: Call bank tomorrow 3pm for 30m #personal';

interface PartChipProps {
  testID: string;
  chip: QuickAddChip;
  onPress: (part: QuickAddPart) => void;
}

function PartChip({testID, chip, onPress}: PartChipProps) {
  return (
    <TouchableOpacity
      testID={testID}
      style={styles.chip}
      onPress={() => onPress(chip.part)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={chip.label}
      accessibilityHint="Keeps it as plain text in the title">
      <Text style={styles.chipLabel}>{chip.label}</Text>
      <Text style={styles.chipRemove}>×</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 14,
    paddingVertical: spacing.md,
    backgroundColor: colors.bg.header,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.default,
  },
  input: {
    fontSize: 16,
    paddingVertical: 9,
    borderRadius: 8,
  },
  parts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    gap: 6,
    minHeight: 26,
    marginTop: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.accent.selection,
  },
  chipLabel: {
    ...typography.button,
    color: colors.text.primary,
  },
  chipRemove: {
    ...typography.button,
    color: colors.accent.text,
  },
  message: {
    flexShrink: 1,
    fontSize: 13,
    color: colors.semantic.danger,
  },
  hint: {
    fontSize: 13,
    color: colors.text.tertiary,
  },
});
