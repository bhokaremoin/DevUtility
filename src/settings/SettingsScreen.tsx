import React, {useCallback, useEffect, useState} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {ShortcutRecorder} from '../shared/native/ShortcutRecorder';
import {GlobalShortcut, GlobalShortcutInfo} from '../shared/native/GlobalShortcut';
import {colors, spacing, typography, radii} from '../shared/theme';

interface ConflictNote {
  shortcutId: string;
  text: string;
}

export function SettingsScreen() {
  // Bumped on every shortcut change, so every row reads its shortcut again.
  const [shortcutVersion, setShortcutVersion] = useState(0);
  const [conflictNote, setConflictNote] = useState<ConflictNote | null>(null);

  useEffect(
    () =>
      GlobalShortcut.onShortcutChange(({assignedShortcutId, clearedShortcutIds}) => {
        setShortcutVersion(version => version + 1);
        const clearedNames = GlobalShortcut.all
          .filter(shortcut => clearedShortcutIds.includes(shortcut.id))
          .map(shortcut => shortcut.displayName);
        setConflictNote(
          clearedNames.length > 0
            ? {shortcutId: assignedShortcutId, text: `Removed this shortcut from ${clearedNames.join(', ')}.`}
            : null,
        );
      }),
    [],
  );

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Settings</Text>
      <Text style={styles.sectionTitle}>GLOBAL SHORTCUTS</Text>
      <View style={styles.sectionCard}>
        <Text style={styles.description}>
          Press the DevUtility key in any app, then 1 for Clipboard, 2 for Snippets, N for a new
          snippet, comma for Settings or / for all shortcuts. While it is set, other apps don't get
          these keys. Each tool can also have a shortcut of its own. To change one, click it and
          press the new keys.
        </Text>
        {GlobalShortcut.all.map(shortcut => (
          <GlobalShortcutRow
            key={shortcut.id}
            shortcut={shortcut}
            shortcutVersion={shortcutVersion}
            conflictNote={conflictNote?.shortcutId === shortcut.id ? conflictNote.text : null}
          />
        ))}
      </View>
    </View>
  );
}

interface GlobalShortcutRowProps {
  shortcut: GlobalShortcutInfo;
  shortcutVersion: number;
  conflictNote: string | null;
}

const NOT_SET = 'Not set';

function GlobalShortcutRow({shortcut, shortcutVersion, conflictNote}: GlobalShortcutRowProps) {
  // undefined until the first read: show the default label rather than flash "Not set".
  const [currentShortcut, setCurrentShortcut] = useState<string | null | undefined>(undefined);

  const refreshShortcut = useCallback(async () => {
    try {
      const current = await GlobalShortcut.getShortcut(shortcut.id);
      setCurrentShortcut(current?.description ?? null);
    } catch (error) {
      console.warn(`Could not read the ${shortcut.displayName} shortcut`, error);
      setCurrentShortcut(null);
    }
  }, [shortcut]);

  useEffect(() => {
    refreshShortcut();
  }, [refreshShortcut, shortcutVersion]);

  const resetShortcut = useCallback(() => {
    GlobalShortcut.resetShortcut(shortcut.id);
    // The native reset runs on the main queue after this call returns.
    setTimeout(refreshShortcut, 100);
  }, [shortcut, refreshShortcut]);

  return (
    <View style={styles.shortcutRow}>
      <View style={styles.recorderRow}>
        <Text style={styles.label}>{shortcut.displayName}</Text>
        <ShortcutRecorder shortcutId={shortcut.id} style={styles.recorder} />
      </View>
      <View style={styles.currentShortcutRow}>
        <Text style={styles.currentLabel}>Current:</Text>
        <Text testID={`settings.shortcut.${shortcut.id}.current`} accessible style={styles.currentValue}>
          {currentShortcut === undefined ? shortcut.defaultShortcutLabel : currentShortcut ?? NOT_SET}
        </Text>
        <TouchableOpacity
          testID={`settings.shortcut.${shortcut.id}.reset`}
          style={styles.resetButton}
          onPress={resetShortcut}
          activeOpacity={0.7}>
          <Text style={styles.resetButtonText}>Reset to {shortcut.defaultShortcutLabel}</Text>
        </TouchableOpacity>
      </View>
      {conflictNote && (
        <Text testID={`settings.shortcut.${shortcut.id}.conflictNote`} accessible style={styles.conflictNote}>
          {conflictNote}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing.xxl,
  },
  heading: {
    ...typography.title,
    color: colors.text.primary,
    marginBottom: spacing.xxl,
  },
  sectionTitle: {
    ...typography.label,
    color: colors.accent.primary,
    marginBottom: spacing.md,
  },
  sectionCard: {
    backgroundColor: colors.bg.elevated,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    padding: spacing.lg,
    marginTop: spacing.md,
  },
  description: {
    ...typography.body,
    color: colors.text.secondary,
    marginBottom: spacing.lg,
    lineHeight: 22,
  },
  shortcutRow: {
    marginBottom: spacing.lg,
  },
  recorderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bg.surface,
    padding: spacing.md,
    borderRadius: radii.md,
    marginBottom: spacing.sm,
  },
  label: {
    ...typography.bodyBold,
    color: colors.text.primary,
    marginRight: spacing.lg,
  },
  recorder: {
    width: 200,
    height: 28,
  },
  currentShortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  currentLabel: {
    ...typography.caption,
    color: colors.text.tertiary,
    marginRight: spacing.sm,
  },
  currentValue: {
    ...typography.caption,
    color: colors.text.primary,
    flex: 1,
  },
  resetButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.bg.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border.default,
  },
  conflictNote: {
    ...typography.caption,
    color: colors.text.secondary,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  resetButtonText: {
    ...typography.caption,
    color: colors.text.primary,
  },
});
