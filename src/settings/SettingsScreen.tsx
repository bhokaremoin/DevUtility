import React, {useCallback, useEffect, useState} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {ShortcutRecorder} from '../shared/native/ShortcutRecorder';
import {GlobalShortcut, GlobalShortcutInfo} from '../shared/native/GlobalShortcut';
import {BUTTON_HEIGHT, colors, spacing, typography} from '../shared/theme';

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
      <Text style={styles.description}>
        Press the DevUtility key in any app, then 1 for Clipboard, 2 for Snippets, 3 for Todo, N for
        a new snippet, comma for Settings or / for all shortcuts. Other apps don't get that key while
        it is set. To change a shortcut, click it and press the new keys.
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
    <View style={styles.shortcut}>
      <View style={styles.shortcutRow}>
        <View style={styles.names}>
          <Text style={styles.name}>{shortcut.displayName}</Text>
          <View style={styles.currentShortcut}>
            <Text style={styles.currentLabel}>Current:</Text>
            <Text testID={`settings.shortcut.${shortcut.id}.current`} accessible style={styles.currentLabel}>
              {currentShortcut === undefined ? shortcut.defaultShortcutLabel : currentShortcut ?? NOT_SET}
            </Text>
          </View>
        </View>
        <ShortcutRecorder shortcutId={shortcut.id} style={styles.recorder} />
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
    padding: spacing.xl,
  },
  description: {
    ...typography.body,
    color: colors.text.secondary,
    marginBottom: spacing.lg,
  },
  shortcut: {
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border.default,
  },
  shortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  names: {
    flex: 1,
    gap: spacing.xxs,
  },
  name: {
    ...typography.bodyBold,
    color: colors.text.primary,
  },
  currentShortcut: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  currentLabel: {
    ...typography.caption,
    color: colors.text.tertiary,
  },
  recorder: {
    width: 160,
    height: 28,
  },
  resetButton: {
    width: 104,
    height: BUTTON_HEIGHT,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  resetButtonText: {
    ...typography.caption,
    color: colors.accent.text,
  },
  conflictNote: {
    ...typography.caption,
    color: colors.text.secondary,
    marginTop: spacing.xs,
  },
});
