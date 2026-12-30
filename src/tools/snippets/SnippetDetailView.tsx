import React, {useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {Snippet} from '../../shared/types';
import {ActionButton} from '../../shared/ActionButton';
import {ThemedTextInput} from '../../shared/ThemedTextInput';
import {colors, spacing, typography, radii} from '../../shared/theme';
import {formatContentStats} from '../../shared/utils';

/**
 * Full-detail view for a snippet with an editable content area and CRUD actions.
 *
 * @param snippet - The snippet to display and potentially edit or delete.
 * @param isCopied - Whether this snippet is showing the "Copied!" feedback state.
 * @param onCopy - Called to copy; receives snippet plus optional draft override.
 * @param onDelete - Called with the snippet ID after the user confirms deletion.
 * @param onUpdate - Called to persist edited content back to storage.
 * @param onEditorFocusChange - Called with `true`/`false` as the editor gains/
 *   loses focus; used by the parent to suppress list navigation keys.
 */
export function SnippetDetailView({
  snippet,
  isCopied,
  onCopy,
  onDelete,
  onUpdate,
  onEditorFocusChange,
}: {
  snippet: Snippet;
  isCopied: boolean;
  onCopy: (s: Snippet, contentOverride?: string) => void;
  onDelete: (id: string) => void;
  onUpdate: (id: string, content: string) => void;
  onEditorFocusChange: (focused: boolean) => void;
}) {
  const [draftContent, setDraftContent] = useState(snippet.content);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    setDraftContent(snippet.content);
    setConfirming(false);
  }, [snippet.id, snippet.content]);

  const hasEdits = draftContent !== snippet.content;

  return (
    <View style={styles.detail}>
      <View style={styles.header}>
        <Text style={styles.detailTitle}>{snippet.title}</Text>

        {snippet.description.length > 0 && (
          <Text style={styles.detailDesc}>{snippet.description}</Text>
        )}

        {snippet.tags.length > 0 && (
          <View style={styles.tagRow}>
            {snippet.tags.map(tag => (
              <View key={tag} style={styles.tag}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <ThemedTextInput
        testID="snippets.detail.editor"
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

      {confirming ? (
        <View style={styles.footer}>
          <Text style={styles.confirmLabel} numberOfLines={1}>
            Delete this snippet?
          </Text>
          <ActionButton
            testID="snippets.detail.cancelDelete"
            label="Cancel"
            accessibilityLabel="Cancel delete"
            tone="secondary"
            onPress={() => setConfirming(false)}
          />
          <ActionButton
            testID="snippets.detail.confirmDelete"
            label="Delete"
            accessibilityLabel="Confirm delete"
            tone="confirmDanger"
            onPress={() => {
              setConfirming(false);
              onDelete(snippet.id);
            }}
          />
        </View>
      ) : (
        <View style={styles.footer}>
          <ActionButton
            testID="snippets.detail.delete"
            label="Delete"
            accessibilityLabel={`Delete snippet ${snippet.title}`}
            tone="danger"
            onPress={() => setConfirming(true)}
          />
          <Text style={styles.contentStats} numberOfLines={1}>
            {formatContentStats(draftContent)}
          </Text>
          {hasEdits && (
            <ActionButton
              testID="snippets.detail.save"
              label="Save"
              accessibilityLabel="Save edits"
              tone="secondary"
              onPress={() => onUpdate(snippet.id, draftContent)}
            />
          )}
          <ActionButton
            testID="snippets.detail.copy"
            label={isCopied ? 'Copied!' : 'Copy'}
            accessibilityLabel={isCopied ? 'Copied to clipboard' : 'Copy snippet'}
            tone={isCopied ? 'success' : 'primary'}
            onPress={() => onCopy(snippet, draftContent)}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  detail: {
    flex: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    gap: spacing.sm,
  },
  detailTitle: {
    ...typography.heading,
    color: colors.text.primary,
  },
  detailDesc: {
    ...typography.body,
    color: colors.text.tertiary,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + spacing.xxs,
  },
  tag: {
    backgroundColor: colors.accent.selection,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xxs + 1,
  },
  tagText: {
    ...typography.small,
    color: colors.accent.text,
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
  confirmLabel: {
    ...typography.caption,
    color: colors.semantic.danger,
    flex: 1,
  },
});
