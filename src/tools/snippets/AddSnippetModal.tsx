import React, {RefObject, useState} from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {Snippet} from '../../shared/types';
import {parseTags} from '../../shared/utils';
import {ActionButton} from '../../shared/ActionButton';
import {ThemedTextInput} from '../../shared/ThemedTextInput';
import {colors, spacing, typography, radii} from '../../shared/theme';

/** Props for the `AddSnippetModal` component. */
interface Props {
  /** When `false` the modal renders nothing (avoids unmount/remount cost). */
  visible: boolean;
  /** Lets the screen move keyboard focus into the title field. */
  titleInputRef: RefObject<TextInput>;
  /** Called when the user cancels or after a successful save. */
  onClose: () => void;
  /** Called with the completed snippet data when the user presses "Save Snippet". */
  onSave: (data: Omit<Snippet, 'id' | 'createdAt'>) => void;
}

export function AddSnippetModal({visible, titleInputRef, onClose, onSave}: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [content, setContent] = useState('');

  if (!visible) {
    return null;
  }

  const canSave = title.trim().length > 0 && content.trim().length > 0;

  function handleSave() {
    if (!canSave) {
      return;
    }
    onSave({
      title: title.trim(),
      description: description.trim(),
      content: content.trim(),
      tags: parseTags(tags),
    });
    resetAndClose();
  }

  function resetAndClose() {
    setTitle('');
    setDescription('');
    setTags('');
    setContent('');
    onClose();
  }

  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        <Text style={styles.heading} accessibilityRole="header">
          New Snippet
        </Text>

        <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
          <Text style={styles.label}>Title *</Text>
          <ThemedTextInput
            testID="snippets.add.title"
            ref={titleInputRef}
            autoFocus
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Nginx reverse proxy"
            accessibilityLabel="Snippet title"
          />

          <Text style={styles.label}>Description</Text>
          <ThemedTextInput
            testID="snippets.add.description"
            value={description}
            onChangeText={setDescription}
            placeholder="Short description of the snippet"
            accessibilityLabel="Snippet description"
          />

          <Text style={styles.label}>Tags (comma separated)</Text>
          <ThemedTextInput
            testID="snippets.add.tags"
            value={tags}
            onChangeText={setTags}
            placeholder="e.g. nginx, docker, devops"
            accessibilityLabel="Snippet tags"
          />

          <Text style={styles.label}>Content *</Text>
          <ThemedTextInput
            testID="snippets.add.content"
            isCode
            style={styles.contentInput}
            value={content}
            onChangeText={setContent}
            placeholder="Paste your code, query, or script here…"
            multiline
            textAlignVertical="top"
            accessibilityLabel="Snippet content"
          />
        </ScrollView>

        <View style={styles.actions}>
          <ActionButton
            testID="snippets.add.cancel"
            label="Cancel"
            accessibilityLabel="Cancel creating snippet"
            tone="secondary"
            onPress={resetAndClose}
          />
          <ActionButton
            testID="snippets.add.save"
            label="Save Snippet"
            accessibilityLabel="Save snippet"
            tone="primary"
            isDisabled={!canSave}
            onPress={handleSave}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
    zIndex: 100,
  },
  card: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '85%',
    backgroundColor: colors.bg.raised,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border.default,
    padding: spacing.xxl,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.4,
    shadowRadius: 24,
  },
  heading: {
    ...typography.title,
    color: colors.text.primary,
    marginBottom: spacing.lg,
  },
  scroll: {
    flexGrow: 0,
  },
  label: {
    ...typography.label,
    color: colors.text.tertiary,
    marginBottom: spacing.xs + spacing.xxs,
    marginTop: spacing.md,
  },
  contentInput: {
    minHeight: 160,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
});
