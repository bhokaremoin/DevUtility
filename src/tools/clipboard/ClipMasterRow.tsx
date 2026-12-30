import React from 'react';
import {StyleSheet, Text, TouchableOpacity} from 'react-native';
import {ClipboardItem} from '../../shared/types';
import {colors, spacing, typography} from '../../shared/theme';
import {MAX_DISPLAY_LENGTH} from '../../shared/constants';
import {truncateText} from '../../shared/utils';

/**
 * Renders a single clipboard history entry in the master list.
 *
 * @param item - The clipboard entry to display.
 * @param testIDPrefix - Base test identifier; the row, its text and its copy button derive theirs from it.
 * @param isSelected - Whether this row is the currently keyboard-selected item.
 * @param isCopied - Whether this item is showing the "Copied!" feedback badge.
 * @param onSelect - Called with the item ID when the row is pressed.
 * @param onCopy - Called with the full item when the inline "Copy" button is pressed.
 */
export function ClipMasterRow({
  item,
  testIDPrefix,
  isSelected,
  isCopied,
  onSelect,
  onCopy,
}: {
  item: ClipboardItem;
  testIDPrefix: string;
  isSelected: boolean;
  isCopied: boolean;
  onSelect: (id: string) => void;
  onCopy: (item: ClipboardItem) => void;
}) {
  const displayText = truncateText(item.text, MAX_DISPLAY_LENGTH);

  return (
    <TouchableOpacity
      testID={testIDPrefix}
      style={[styles.row, isSelected && styles.rowSelected]}
      onPress={() => onSelect(item.id)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{selected: isSelected}}
      accessibilityLabel={`Clipboard item: ${displayText}`}>
      <Text
        testID={`${testIDPrefix}.text`}
        style={[styles.rowText, isSelected && styles.rowTextSelected]}
        numberOfLines={2}>
        {displayText}
      </Text>
      <TouchableOpacity
        testID={`${testIDPrefix}.copy`}
        style={styles.rowCopyBtn}
        onPress={() => onCopy(item)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={
          isCopied ? 'Copied to clipboard' : 'Copy to clipboard'
        }>
        <Text
          style={[styles.rowCopyText, isCopied && styles.rowCopyTextCopied]}>
          {isCopied ? '✓' : 'Copy'}
        </Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + spacing.xxs,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  rowSelected: {
    backgroundColor: colors.accent.selection,
    borderLeftColor: colors.accent.fill,
  },
  rowText: {
    flex: 1,
    ...typography.body,
    color: colors.text.secondary,
  },
  rowTextSelected: {
    color: colors.text.primary,
  },
  rowCopyBtn: {
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  rowCopyText: {
    ...typography.small,
    color: colors.text.tertiary,
  },
  rowCopyTextCopied: {
    color: colors.semantic.success,
  },
});
