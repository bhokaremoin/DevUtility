import type {Database} from './database';
import {createId} from './ids';
import {fieldChange, recordChange} from './taskHistory';
import {getLists} from './taskQueries';
import type {Clock, TaskList} from './types';
import {queueWrite} from './writeQueue';

export class ListActions {
  constructor(
    private readonly database: Database,
    private readonly clock: Clock,
    private readonly deviceName: string,
  ) {}

  create(name: string, color: string): Promise<TaskList> {
    return queueWrite(this.database, async () => {
      const lists = await getLists(this.database);
      const list: TaskList = {
        id: createId(),
        name: availableName(name, lists),
        color,
        position: Math.max(-1, ...lists.map(each => each.position)) + 1,
      };
      const now = this.clock.now().toISOString();

      await this.database.runBatch([
        {
          sql: 'INSERT INTO lists (id, name, color, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          params: [list.id, list.name, list.color, list.position, now, now],
        },
      ]);
      return list;
    });
  }

  rename(id: string, name: string): Promise<void> {
    return queueWrite(this.database, async () => {
      const otherLists = (await getLists(this.database)).filter(list => list.id !== id);

      await this.database.runBatch([
        {
          sql: 'UPDATE lists SET name = ?, updated_at = ? WHERE id = ?',
          params: [availableName(name, otherLists), this.clock.now().toISOString(), id],
        },
      ]);
    });
  }

  recolor(id: string, color: string): Promise<void> {
    return queueWrite(this.database, async () => {
      await this.database.runBatch([
        {sql: 'UPDATE lists SET color = ?, updated_at = ? WHERE id = ?', params: [color, this.clock.now().toISOString(), id]},
      ]);
    });
  }

  /**
   * The list is only marked as deleted, so that older history entries can still name it. Deleted and
   * done tasks move too, so that bringing one back never puts it in a list that is gone.
   */
  remove(id: string, moveTasksTo: string): Promise<void> {
    return queueWrite(this.database, async () => {
      const lists = await getLists(this.database);
      if (!lists.some(list => list.id === id)) {
        return;
      }
      if (lists.length === 1) {
        throw new Error('Keep at least one list.');
      }
      if (moveTasksTo === id || !lists.some(list => list.id === moveTasksTo)) {
        throw new Error('Choose another list for its tasks.');
      }
      const origin = {changedAt: this.clock.now().toISOString(), deviceName: this.deviceName};
      const movedTasks = await this.database.query<{id: string}>(
        'SELECT id FROM tasks WHERE list_id = ? AND deleted_at IS NULL',
        [id],
      );

      await this.database.runBatch([
        {
          sql: 'UPDATE tasks SET list_id = ?, updated_at = ? WHERE list_id = ? AND deleted_at IS NULL',
          params: [moveTasksTo, origin.changedAt, id],
        },
        ...movedTasks.map(task => recordChange(task.id, fieldChange('listId', id, moveTasksTo), origin)),
        {
          sql: 'UPDATE task_series SET list_id = ?, updated_at = ? WHERE list_id = ?',
          params: [moveTasksTo, origin.changedAt, id],
        },
        {sql: 'UPDATE lists SET deleted_at = ?, updated_at = ? WHERE id = ?', params: [origin.changedAt, origin.changedAt, id]},
      ]);
    });
  }
}

function availableName(requestedName: string, otherLists: TaskList[]): string {
  const name = requestedName.trim();
  if (name === '') {
    throw new Error('A list needs a name.');
  }
  if (otherLists.some(list => list.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    throw new Error(`There is already a list called "${name}".`);
  }
  return name;
}
