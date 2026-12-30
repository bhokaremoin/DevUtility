import React, {useEffect, useMemo, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {ClipboardItem} from '../../shared/types';
import {ActionButton} from '../../shared/ActionButton';
import {ThemedTextInput} from '../../shared/ThemedTextInput';
import {colors, spacing, typography} from '../../shared/theme';
import {formatContentStats} from '../../shared/utils';

/**
 * Full-detail view for a clipboard item with an editable text area.
 *
 * @param item - The clipboard entry to display and optionally edit.
 * @param isCopied - Whether this item is showing the "Copied!" feedback state.
 * @param onCopy - Called to copy the item; receives the item plus an optional
 *   draft override so in-progress edits can be copied before saving.
 * @param onUpdate - Called to persist edited text back to the history store.
 * @param onEditorFocusChange - Called with `true`/`false` when the text editor
 *   gains or loses focus; used by the parent to suppress list navigation.
 */
export function ClipDetailView({
  item,
  isCopied,
  onCopy,
  onUpdate,
  onEditorFocusChange,
}: {
  item: ClipboardItem;
  isCopied: boolean;
  onCopy: (item: ClipboardItem, textOverride?: string) => void;
  onUpdate: (id: string, text: string) => void;
  onEditorFocusChange: (focused: boolean) => void;
}) {
  const [draftContent, setDraftContent] = useState(item.text);

  useEffect(() => {
    setDraftContent(item.text);
  }, [item.id, item.text]);

  const hasEdits = draftContent !== item.text;

  const formattedTime = useMemo(
    () => new Date(item.timestamp).toLocaleString(),
    [item.timestamp],
  );

  return (
    <View style={styles.detail}>
      <Text style={styles.timestamp}>{formattedTime}</Text>
      <ThemedTextInput
        testID="clipboard.detail.editor"
        isCode
        style={styles.editor}
        value={draftContent}
        onChangeText={setDraftContent}
        multiline
        textAlignVertical="top"
        scrollEnabled
        onFocus={() => onEditorFocusChange(true)}
        onBlur={() => onEditorFocusChange(false)}
      />
      <View style={styles.footer}>
        <Text style={styles.contentStats} numberOfLines={1}>
          {formatContentStats(draftContent)}
        </Text>
        {hasEdits && (
          <ActionButton
            testID="clipboard.detail.save"
            label="Save"
            accessibilityLabel="Save edits"
            tone="secondary"
            onPress={() => onUpdate(item.id, draftContent)}
          />
        )}
        <ActionButton
          testID="clipboard.detail.copy"
          label={isCopied ? 'Copied!' : 'Copy'}
          accessibilityLabel={isCopied ? 'Copied to clipboard' : 'Copy to clipboard'}
          tone={isCopied ? 'success' : 'primary'}
          onPress={() => onCopy(item, draftContent)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  detail: {
    flex: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  timestamp: {
    ...typography.caption,
    color: colors.text.tertiary,
  },
  editor: {
    flex: 1,
    minHeight: 120,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  contentStats: {
    ...typography.caption,
    color: colors.text.tertiary,
    flex: 1,
  },
});
