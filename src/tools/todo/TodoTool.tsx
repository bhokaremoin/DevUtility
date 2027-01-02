import React, {useCallback, useRef, useState} from 'react';
import {StyleSheet, TextInput, View} from 'react-native';
import {ShortcutsModal} from '../../shared/ShortcutsModal';
import {HeaderButton, ToolHeader} from '../../shared/ToolHeader';
import {ToolPanel} from '../../shared/native/ToolPanel';
import {colors} from '../../shared/theme';
import {useKeyboardShortcuts} from '../../shared/useKeyboardShortcuts';
import {macDatabase} from './macDatabase';
import {QuickAddField} from './QuickAddField';
import {TaskListPane} from './TaskListPane';
import {createClock} from './todoClock';
import {TodoErrorNotice} from './TodoErrorNotice';
import {todoEscapeAction} from './todoEscape';
import {TODO_SHORTCUT_SECTIONS} from './todoShortcuts';
import {useQuickAdd} from './useQuickAdd';
import {useToday} from './useToday';
import {useTodoData} from './useTodoData';

interface TodoToolProps {
  /** Recorded with every change, as the device it was made on. */
  deviceName: string;
  /** Set only by E2E runs: the local time the tool's clock starts at. */
  e2eNow?: string;
}

export function TodoTool({deviceName, e2eNow}: TodoToolProps): React.JSX.Element {
  const [clock] = useState(() => createClock(e2eNow));
  const [isShortcutsHelpOpen, setIsShortcutsHelpOpen] = useState(false);
  const addFieldRef = useRef<TextInput>(null);

  const {agenda, lists, repeatRules, actions, reload, error} = useTodoData({database: macDatabase, clock, deviceName});
  const checkToday = useToday(clock, reload);
  const quickAdd = useQuickAdd({clock, lists: lists ?? [], add: actions.add});

  const openShortcutsHelp = useCallback(() => {
    ToolPanel.endEditing('todo');
    setIsShortcutsHelpOpen(true);
  }, []);

  useKeyboardShortcuts('todo', {
    onEscape: isInputFocused => {
      const action = todoEscapeAction({isSheetOpen: isShortcutsHelpOpen, addText: quickAdd.text, isInputFocused});
      if (action === 'closeSheet') {
        setIsShortcutsHelpOpen(false);
      } else if (action === 'clearAddField') {
        quickAdd.clear();
      } else if (action === 'blurInput') {
        ToolPanel.endEditing('todo');
      }
    },
    onPanelShown: () => {
      checkToday();
      addFieldRef.current?.focus();
    },
    onShowShortcuts: openShortcutsHelp,
  });

  return (
    <View style={styles.root}>
      <ToolHeader title="Todo">
        <HeaderButton
          testID="todo.header.settings"
          label="Settings"
          accessibilityLabel="Settings"
          tone="quiet"
          onPress={() => ToolPanel.openSettings('todo')}
        />
        <HeaderButton
          testID="todo.header.help"
          label="?"
          accessibilityLabel="Keyboard shortcuts"
          tone="quiet"
          onPress={openShortcutsHelp}
        />
      </ToolHeader>
      <ShortcutsModal
        visible={isShortcutsHelpOpen}
        onClose={() => setIsShortcutsHelpOpen(false)}
        sections={TODO_SHORTCUT_SECTIONS}
      />
      <QuickAddField inputRef={addFieldRef} quickAdd={quickAdd} />
      {error && <TodoErrorNotice error={error} />}
      <View style={styles.listPane}>
        {agenda && lists && repeatRules && (
          <TaskListPane
            agenda={agenda}
            lists={lists}
            repeatRules={repeatRules}
            onToggleDone={actions.toggleDone}
            onMoveOverdueToToday={actions.moveOverdueToToday}
          />
        )}
      </View>
    </View>
  );
}

const LIST_PANE_WIDTH = 336;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg.window,
  },
  listPane: {
    flex: 1,
    width: LIST_PANE_WIDTH,
    backgroundColor: colors.bg.sidebar,
    borderRightWidth: 1,
    borderRightColor: colors.border.default,
  },
});
