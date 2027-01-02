import React from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {colors, spacing, typography} from '../../shared/theme';
import type {Agenda} from './core/agenda';
import type {RepeatRule, Task, TaskList} from './core/types';
import {TaskRow} from './TaskRow';

interface TaskListPaneProps {
  agenda: Agenda;
  lists: TaskList[];
  repeatRules: ReadonlyMap<string, RepeatRule>;
  onToggleDone: (task: Task) => void;
  onMoveOverdueToToday: () => void;
}

export function TaskListPane({agenda, lists, repeatRules, onToggleDone, onMoveOverdueToToday}: TaskListPaneProps) {
  const renderRows = (section: keyof Agenda) =>
    agenda[section].map((task, index) => (
      <TaskRow
        key={task.id}
        testID={`todo.${section}.${index}`}
        task={task}
        list={lists.find(list => list.id === task.listId)!}
        repeatRule={repeatRules.get(task.id) ?? null}
        isOverdue={section === 'overdue'}
        onToggleDone={onToggleDone}
      />
    ));

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {agenda.overdue.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, styles.overdueTitle]} accessibilityRole="header">
              Overdue
            </Text>
            <TouchableOpacity
              testID="todo.moveAllToToday"
              onPress={onMoveOverdueToToday}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Move all to today">
              <Text style={styles.sectionAction}>Move all to today</Text>
            </TouchableOpacity>
          </View>
          {renderRows('overdue')}
        </>
      )}

      <SectionTitle title="Today" />
      {renderRows('planned')}
      {agenda.planned.length === 0 && (
        <Text testID="todo.planned.empty" accessible style={styles.empty}>
          Nothing planned. Type a task above.
        </Text>
      )}

      {agenda.undated.length > 0 && <SectionTitle title="No date" />}
      {renderRows('undated')}
    </ScrollView>
  );
}

function SectionTitle({title}: {title: string}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.xl,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: spacing.xs,
    marginHorizontal: 6,
  },
  sectionTitle: {
    ...typography.bodyBold,
    color: colors.text.primary,
  },
  overdueTitle: {
    color: colors.semantic.danger,
  },
  sectionAction: {
    ...typography.button,
    color: colors.accent.text,
  },
  empty: {
    ...typography.body,
    color: colors.text.tertiary,
    padding: spacing.sm,
  },
});
