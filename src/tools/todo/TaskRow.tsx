import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {colors, spacing, typography} from '../../shared/theme';
import {describeDay} from './core/days';
import {taskDetails} from './core/taskDetails';
import type {RepeatRule, Task, TaskList} from './core/types';

interface TaskRowProps {
  /** The row's own identifier; its check, title and details derive theirs from it. */
  testID: string;
  task: Task;
  list: TaskList;
  repeatRule: RepeatRule | null;
  isOverdue: boolean;
  onToggleDone: (task: Task) => void;
}

export function TaskRow({testID, task, list, repeatRule, isOverdue, onToggleDone}: TaskRowProps) {
  const isDone = task.status === 'done';

  return (
    <View testID={testID} style={styles.row}>
      <TouchableOpacity
        testID={`${testID}.check`}
        style={[styles.check, {borderColor: list.color}, isDone && {backgroundColor: list.color}]}
        hitSlop={9}
        onPress={() => onToggleDone(task)}
        activeOpacity={0.7}
        accessibilityRole="checkbox"
        accessibilityState={{checked: isDone}}
        accessibilityLabel={`Done: ${task.title}`}>
        {isDone && <View style={styles.tick} />}
      </TouchableOpacity>
      <View style={styles.texts}>
        <Text testID={`${testID}.title`} accessible style={[styles.title, isDone && styles.titleDone]}>
          {task.isImportant && <Text style={styles.star}>★ </Text>}
          {task.title}
        </Text>
        <Text testID={`${testID}.details`} accessible style={styles.details}>
          {isOverdue && <Text style={styles.overdueDay}>{`${describeDay(task.day!)}, `}</Text>}
          {taskDetails(task, list.name, repeatRule)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
  },
  check: {
    width: 19,
    height: 19,
    marginTop: 1,
    borderRadius: 9.5,
    borderWidth: 2,
  },
  tick: {
    position: 'absolute',
    left: 5,
    top: 1.5,
    width: 5,
    height: 9,
    borderColor: colors.bg.window,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    transform: [{rotate: '42deg'}],
  },
  texts: {
    flex: 1,
  },
  title: {
    fontSize: typography.body.fontSize,
    lineHeight: 20,
    color: colors.text.primary,
  },
  titleDone: {
    color: colors.text.tertiary,
    textDecorationLine: 'line-through',
  },
  star: {
    color: colors.semantic.important,
  },
  details: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.text.tertiary,
  },
  overdueDay: {
    fontWeight: '600',
    color: colors.semantic.danger,
  },
});
