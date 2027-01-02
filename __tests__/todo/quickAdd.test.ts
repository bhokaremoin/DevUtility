import {describe, expect, it} from '@jest/globals';
import {parseQuickAdd, QuickAddResult} from '../../src/tools/todo/core/quickAdd';
import {newTask} from '../../src/tools/todo/core/taskFields';
import type {RepeatRule, TaskList} from '../../src/tools/todo/core/types';

/** Tuesday 5 January 2027, 11:20. */
const NOW = new Date(2027, 0, 5, 11, 20);
const LISTS: TaskList[] = ['Work', 'Personal', 'Side', 'Side project', 'C++ (old)'].map((name, position) => ({
  id: name,
  name,
  color: '#8CC4EE',
  position,
}));

const parse = (text: string, plainText: Array<{text: string; start: number}> = [], now = NOW) =>
  parseQuickAdd(text, {now, lists: LISTS, plainText});

const understood = ({title, fields, rule, message}: QuickAddResult) => ({
  title,
  fields,
  rule,
  message,
});

const plain = (title: string, fields: QuickAddResult['fields'] = {}, rule: RepeatRule | null = null) => ({
  title,
  fields,
  rule,
  message: null as string | null,
});

const weekdays = (...days: number[]): RepeatRule => ({
  kind: 'weekdays',
  weekdays: days,
});
const beforeStart = (minutes: number) => ({
  kind: 'beforeStart' as const,
  minutes,
});
const reminderAt = (day: string, minute: number) => ({
  kind: 'at' as const,
  day,
  minute,
});

type Row = [string, ReturnType<typeof plain>];

const EXAMPLES: Row[] = [
  [
    'Call bank tomorrow 3pm for 30m #work',
    plain('Call bank', {
      day: '2027-01-06',
      startMinute: 900,
      durationMinutes: 30,
      listId: 'Work',
    }),
  ],
  ['x today', plain('x', {day: '2027-01-05'})],
  ['x fri', plain('x', {day: '2027-01-08'})],
  ['x tue', plain('x', {day: '2027-01-12'})],
  ['x next monday', plain('x', {day: '2027-01-11'})],
  ['x next fri', plain('x', {day: '2027-01-15'})],
  ['x 5 jan', plain('x', {day: '2027-01-05'})],
  ['x 4 jan', plain('x', {day: '2028-01-04'})],
  ['x 29 feb', plain('x', {day: '2028-02-29'})],
  ['x 5 January', plain('x', {day: '2027-01-05'})],
  ['x 5 january plan', plain('x plan', {day: '2027-01-05'})],
  ['x 3 FEBRUARY', plain('x', {day: '2027-02-03'})],
  ['x 3 march', plain('x', {day: '2027-03-03'})],
  ['x 3 april', plain('x', {day: '2027-04-03'})],
  ['x 3 may', plain('x', {day: '2027-05-03'})],
  ['x 3 june', plain('x', {day: '2027-06-03'})],
  ['x 3 july', plain('x', {day: '2027-07-03'})],
  ['x 3 august', plain('x', {day: '2027-08-03'})],
  ['x 3 sep', plain('x', {day: '2027-09-03'})],
  ['x 3 Sept', plain('x', {day: '2027-09-03'})],
  ['x 3 september', plain('x', {day: '2027-09-03'})],
  ['x 3 october', plain('x', {day: '2027-10-03'})],
  ['x 3 november', plain('x', {day: '2027-11-03'})],
  ['x 3 december', plain('x', {day: '2027-12-03'})],
  ['x in 3 days', plain('x', {day: '2027-01-08'})],
  ['x in 1 day', plain('x', {day: '2027-01-06'})],
  ['x in 0 days', plain('x', {day: '2027-01-05'})],
  ['x at 3', plain('x', {day: '2027-01-05', startMinute: 900})],
  ['x at 6', plain('x', {day: '2027-01-05', startMinute: 1080})],
  ['x at 7', plain('x', {day: '2027-01-06', startMinute: 420})],
  ['x at 9', plain('x', {day: '2027-01-06', startMinute: 540})],
  ['Dinner 7:30 pm', plain('Dinner', {day: '2027-01-05', startMinute: 1170})],
  ['x 10:30 pm', plain('x', {day: '2027-01-05', startMinute: 1350})],
  ['Flight 12:00 am', plain('Flight', {day: '2027-01-06', startMinute: 0})],
  ['x 12:15 am', plain('x', {day: '2027-01-06', startMinute: 15})],
  ['x 3 pm', plain('x', {day: '2027-01-05', startMinute: 900})],
  ['x 7:30 PM, y', plain('x y', {day: '2027-01-05', startMinute: 1170})],
  ['x 03:00 pm', plain('x', {day: '2027-01-05', startMinute: 900})],
  ['x at 3 pm', plain('x', {day: '2027-01-05', startMinute: 900})],
  ['x at 7:30 pm', plain('x', {day: '2027-01-05', startMinute: 1170})],
  ['x at 3 pm-tools', plain('x pm-tools', {day: '2027-01-05', startMinute: 900})],
  ['x 7:30 amazing', plain('x amazing', {day: '2027-01-06', startMinute: 450})],
  ['x remind at 9 am', plain('x', {reminder: reminderAt('2027-01-06', 540)})],
  ['x remind at 7:00 pm', plain('x', {reminder: reminderAt('2027-01-05', 1140)})],
  ['x 7:30 p.m.', plain('x', {day: '2027-01-05', startMinute: 1170})],
  ['x 7 p.m.', plain('x', {day: '2027-01-05', startMinute: 1140})],
  ['x 7 P.M', plain('x', {day: '2027-01-05', startMinute: 1140})],
  ['x 12 A.M.', plain('x', {day: '2027-01-06', startMinute: 0})],
  ['x 7:30p.m., y', plain('x y', {day: '2027-01-05', startMinute: 1170})],
  ['x at 7p.m.', plain('x', {day: '2027-01-05', startMinute: 1140})],
  ['x remind at 9 a.m.', plain('x', {reminder: reminderAt('2027-01-06', 540)})],
  ['x remind at 7:00 p.m,', plain('x', {reminder: reminderAt('2027-01-05', 1140)})],
  ['x at 9 pm', plain('x', {day: '2027-01-05', startMinute: 1260})],
  ['x 15:00', plain('x', {day: '2027-01-05', startMinute: 900})],
  ['x 3:45pm', plain('x', {day: '2027-01-05', startMinute: 945})],
  ['x 3:00', plain('x', {day: '2027-01-05', startMinute: 900})],
  ['x 03:00', plain('x', {day: '2027-01-06', startMinute: 180})],
  ['x at 03:00', plain('x', {day: '2027-01-06', startMinute: 180})],
  ['x at 06', plain('x', {day: '2027-01-06', startMinute: 360})],
  ['x 03:00pm', plain('x', {day: '2027-01-05', startMinute: 900})],
  ['x remind at 06:00', plain('x', {reminder: reminderAt('2027-01-06', 360)})],
  ['x 11:20', plain('x', {day: '2027-01-05', startMinute: 680})],
  ['x 12am', plain('x', {day: '2027-01-06', startMinute: 0})],
  ['x 12pm', plain('x', {day: '2027-01-05', startMinute: 720})],
  ['x 23:59', plain('x', {day: '2027-01-05', startMinute: 1439})],
  ['x today 9am', plain('x', {day: '2027-01-05', startMinute: 540})],
  ['x for 1h 30m at 4', plain('x', {day: '2027-01-05', startMinute: 960, durationMinutes: 90})],
  ['x 4pm for 2h', plain('x', {day: '2027-01-05', startMinute: 960, durationMinutes: 120})],
  ['x every mon wed', plain('x', {day: '2027-01-06'}, weekdays(1, 3))],
  ['x every mon, wed', plain('x', {day: '2027-01-06'}, weekdays(1, 3))],
  ['x every mon,wed', plain('x', {day: '2027-01-06'}, weekdays(1, 3))],
  ['x every mon, wed and fri', plain('x', {day: '2027-01-06'}, weekdays(1, 3, 5))],
  ['x every mon, wed, and fri,', plain('x', {day: '2027-01-06'}, weekdays(1, 3, 5))],
  ['x every Mon AND Wed', plain('x', {day: '2027-01-06'}, weekdays(1, 3))],
  ['x every mon & wed&fri', plain('x', {day: '2027-01-06'}, weekdays(1, 3, 5))],
  ['every mon and call Sam', plain('and call Sam', {day: '2027-01-11'}, weekdays(1))],
  ['every mon, call Sam', plain('call Sam', {day: '2027-01-11'}, weekdays(1))],
  ['every mon & sunny walk', plain('& sunny walk', {day: '2027-01-11'}, weekdays(1))],
  ['x every mon and', plain('x and', {day: '2027-01-11'}, weekdays(1))],
  ['x every friday', plain('x', {day: '2027-01-08'}, weekdays(5))],
  ['x every tue', plain('x', {day: '2027-01-05'}, weekdays(2))],
  ['x every month', plain('x', {day: '2027-01-05'}, {kind: 'monthly', dayOfMonth: 5})],
  ['x every month 31 jan', plain('x', {day: '2027-01-31'}, {kind: 'monthly', dayOfMonth: 31})],
  ['x every month 9am', plain('x', {day: '2027-01-06', startMinute: 540}, {kind: 'monthly', dayOfMonth: 6})],
  ['x every day 9am', plain('x', {day: '2027-01-06', startMinute: 540}, {kind: 'daily'})],
  ['x every fri tomorrow', plain('x', {day: '2027-01-08'}, weekdays(5))],
  [
    'x 4pm remind 10m before',
    plain('x', {
      day: '2027-01-05',
      startMinute: 960,
      reminder: beforeStart(10),
    }),
  ],
  [
    'x 4pm remind 1h 30m before',
    plain('x', {
      day: '2027-01-05',
      startMinute: 960,
      reminder: beforeStart(90),
    }),
  ],
  ['x 4pm remind 0m before', plain('x', {day: '2027-01-05', startMinute: 960, reminder: beforeStart(0)})],
  ['x remind at 9am', plain('x', {reminder: reminderAt('2027-01-06', 540)})],
  ['x remind at 3', plain('x', {reminder: reminderAt('2027-01-05', 900)})],
  ['x fri remind at 9am', plain('x', {day: '2027-01-08', reminder: reminderAt('2027-01-08', 540)})],
  ['x today remind at 3pm', plain('x', {day: '2027-01-05', reminder: reminderAt('2027-01-05', 900)})],
  // The reminder is on the task's day, wherever the task's time put it.
  ['x 9am remind at 3pm', plain('x', {day: '2027-01-06', startMinute: 540, reminder: reminderAt('2027-01-06', 900)})],
  ['x 9am remind at 8am', plain('x', {day: '2027-01-06', startMinute: 540, reminder: reminderAt('2027-01-06', 480)})],
  ['x remind at 11:20', plain('x', {reminder: reminderAt('2027-01-06', 680)})],
  ['x every fri remind at 9am', plain('x', {day: '2027-01-08', reminder: reminderAt('2027-01-08', 540)}, weekdays(5))],
  // A repeating task rings again, so a passed reminder time moves its start or stays with it.
  ['x every day remind at 9am', plain('x', {day: '2027-01-06', reminder: reminderAt('2027-01-06', 540)}, {kind: 'daily'})],
  ['x every day remind at 11:20', plain('x', {day: '2027-01-06', reminder: reminderAt('2027-01-06', 680)}, {kind: 'daily'})],
  ['x every day remind at 3pm', plain('x', {day: '2027-01-05', reminder: reminderAt('2027-01-05', 900)}, {kind: 'daily'})],
  ['x every tue remind at 9am', plain('x', {day: '2027-01-12', reminder: reminderAt('2027-01-12', 540)}, weekdays(2))],
  [
    'x every day 3pm remind at 9am',
    plain('x', {day: '2027-01-05', startMinute: 900, reminder: reminderAt('2027-01-05', 540)}, {kind: 'daily'}),
  ],
  [
    'x every day 9am remind at 8am',
    plain('x', {day: '2027-01-06', startMinute: 540, reminder: reminderAt('2027-01-06', 480)}, {kind: 'daily'}),
  ],
  ['x every day today remind at 9am', plain('x', {day: '2027-01-05', reminder: reminderAt('2027-01-05', 540)}, {kind: 'daily'})],
  ['Buy milk !', plain('Buy milk', {isImportant: true})],
  ['x #side PROJECT', plain('x', {listId: 'Side project'})],
  ['x #side projects', plain('x projects', {listId: 'Side'})],
  ['x #c++ (old)', plain('x', {listId: 'C++ (old)'})],
  [
    'Call BOB Tomorrow AT 3PM FOR 30M',
    plain('Call BOB', {
      day: '2027-01-06',
      startMinute: 900,
      durationMinutes: 30,
    }),
  ],
  ['Friday send the report', plain('send the report', {day: '2027-01-08'})],
  ['next monday standup', plain('standup', {day: '2027-01-11'})],
  // A time in the line makes a leading weekday a day, however little else there is.
  ['Friday 3pm gym', plain('gym', {day: '2027-01-08', startMinute: 900})],
  ['Sunday Times 3pm', plain('Times', {day: '2027-01-10', startMinute: 900})],
  ['Friday, 3pm gym', plain('gym', {day: '2027-01-08', startMinute: 900})],
  ['Call bank tomorrow, 3pm, #work', plain('Call bank', {day: '2027-01-06', startMinute: 900, listId: 'Work'})],
  [
    'x for 30m, at 4, remind 5m before, !,',
    plain('x', {
      day: '2027-01-05',
      startMinute: 960,
      durationMinutes: 30,
      reminder: beforeStart(5),
      isImportant: true,
    }),
  ],
  ['x every day, #work', plain('x', {day: '2027-01-05', listId: 'Work'}, {kind: 'daily'})],
  [
    'x every month, remind at 3,',
    plain('x', {day: '2027-01-05', reminder: reminderAt('2027-01-05', 900)}, {kind: 'monthly', dayOfMonth: 5}),
  ],
  ['x every mon wed, 5 jan,', plain('x', {day: '2027-01-06'}, weekdays(1, 3))],
  ['x today, tomorrow,', plain('x tomorrow,', {day: '2027-01-05'})],
  ['Call mom, tomorrow', plain('Call mom,', {day: '2027-01-06'})],
  // With one other word the weekday is part of a name, so the date after it is the first one.
  ['Sunday tomorrow', plain('Sunday', {day: '2027-01-06'})],
  // The first of a kind counts, and a later one is not read as anything else either.
  ['x today tomorrow', plain('x tomorrow', {day: '2027-01-05'})],
  ['x 3pm at 4', plain('x at 4', {day: '2027-01-05', startMinute: 900})],
  ['x every day every fri', plain('x every fri', {day: '2027-01-05'}, {kind: 'daily'})],
  ['x remind at 3 remind at 4pm', plain('x remind at 4pm', {reminder: reminderAt('2027-01-05', 900)})],
  ['x #work #personal !  !', plain('x #personal !', {listId: 'Work', isImportant: true})],
];

const LEFT_ALONE = [
  'x 25:00',
  'x 12:60',
  'x at 13pm',
  'x at 13 pm',
  'x 13 pm',
  'x 13 PM, y',
  'x 15:00 pm',
  'x 15:00 p.m.',
  'x 13 p.m.',
  'x at 13 p.m',
  'x remind at 15:00 a.m.',
  'x 7:30 p.m..',
  'x at 7:30 p.m!',
  'x remind at 7:00 a.m?',
  'x 15:00pm',
  'x at 15:00 pm',
  'x remind at 15:00 pm',
  '3 amazing books',
  'x 3 pm-tools',
  // Punctuation other than a comma is no part of a time, and half of one must not be read.
  'x 7:30 pm.',
  'x at 7:30 pm.',
  'x remind at 7:00 pm.',
  'x 0am',
  'x at 24',
  'x 31 feb',
  'x 0 jan',
  'x 5 janitors',
  'x 5 marchers',
  'x 5 septem',
  'x tomorrow.',
  'x tomorrow;',
  'x tomorrow,,',
  'x tomorrow,3pm',
  'x ,tomorrow',
  'x in 9999999 days',
  'x for 0m',
  'x for 0h 0m',
  'x for 99999999999999999999m',
  'x for',
  'x at',
  'x every',
  'x every week',
  'x remind',
  'x remind me',
  'x in',
  'x next',
  'x !!',
  '#',
  '!?',
  'at',
  'for',
  'every',
  'remind',
  'Read 3 books',
  'Wow! nice',
  'Mondays are sunny',
  "today's standup",
  'write email@3pm.com',
  'issue#work',
  'Sunday Times',
  'Friday',
  'Friday,',
  'sat nav',
];

const PASSED = 'That reminder time has already passed.';

const WITH_A_MESSAGE: Array<[string, Partial<QuickAddResult>]> = [
  ['x #foo', {title: 'x #foo', fields: {}, message: 'There is no list called "foo".'}],
  ['x #foo #bar', {title: 'x #foo #bar', message: 'There is no list called "foo".'}],
  ['x for 30m', {title: 'x', fields: {}, message: 'Add a start time to use a duration.'}],
  [
    'x remind 10m before',
    {
      title: 'x',
      fields: {},
      message: 'Add a start time to be reminded before it.',
    },
  ],
  ...['x 3pm remind at 9am', 'x at 2 remind at 11am', 'x today remind at 9am', 'x today remind at 11:20'].map(
    (text): [string, Partial<QuickAddResult>] => [text, {title: 'x', message: PASSED}],
  ),
  ['today remind at 9am', {title: '', message: 'Type a title for the task.'}],
  ['x today remind at 9am #foo for 30m', {message: PASSED}],
  ['tomorrow 3pm', {title: '', message: 'Type a title for the task.'}],
  ['Friday 3pm', {title: '', message: 'Type a title for the task.'}],
  ['x #foo, y', {title: 'x #foo, y', message: 'There is no list called "foo".'}],
  ['!', {title: '', message: 'Type a title for the task.'}],
  ['for 30m', {title: '', message: 'Type a title for the task.'}],
];

const EVERY_LINE = [
  ...EXAMPLES.map(([text]) => text),
  ...LEFT_ALONE,
  ...WITH_A_MESSAGE.map(([text]) => text),
  '',
  '   ',
  '\t🎉  party\ttomorrow   3pm  ',
  `${'very long '.repeat(5000)}tomorrow ${'#'.repeat(5000)}`,
];

const withoutSpaces = (text: string) => text.replace(/\s/g, '');

describe('quick add', () => {
  it.each(EXAMPLES)('understands %j', (text, expected) => {
    expect(understood(parse(text))).toEqual(expected);
  });

  it.each(LEFT_ALONE)('leaves %j as the title', text => {
    expect(parse(text)).toMatchObject({
      title: text,
      fields: {},
      rule: null,
      parts: [],
    });
  });

  it.each(WITH_A_MESSAGE)('says what is wrong with %j', (text, expected) => {
    expect(parse(text)).toMatchObject(expected);
  });

  it.each(['', '   \t '])('says nothing about the blank line %j', text => {
    expect(parse(text)).toEqual({
      title: '',
      fields: {},
      rule: null,
      parts: [],
      message: null,
    });
  });

  it('lists the understood parts in the order they were typed, at their place in the text', () => {
    expect(parse('🎉  Party ! #work  for  1h every  fri at 5 remind 5m before').parts).toEqual([
      {field: 'important', text: '!', start: 10},
      {field: 'list', text: '#work', start: 12},
      {field: 'duration', text: 'for  1h', start: 19},
      {field: 'repeat', text: 'every  fri', start: 27},
      {field: 'time', text: 'at 5', start: 38},
      {field: 'reminder', text: 'remind 5m before', start: 43},
    ]);
    expect(parse('x tomorrow').parts).toEqual([{field: 'day', text: 'tomorrow', start: 2}]);
  });

  it('counts a comma after a part as that part', () => {
    expect(parse('x tomorrow, #work,').parts).toEqual([
      {field: 'day', text: 'tomorrow,', start: 2},
      {field: 'list', text: '#work,', start: 12},
    ]);
  });

  it('sets no reminder that has passed, and still shows the part', () => {
    const result = parse('x 3pm remind at 9am');

    expect(result.fields).toEqual({day: '2027-01-05', startMinute: 900});
    expect(result.parts.map(part => part.text)).toEqual(['3pm', 'remind at 9am']);
  });

  it('takes a whole list of weekdays as one part, as typed', () => {
    expect(parse('x every Mon,  wed & fri, y').parts).toEqual([
      {field: 'repeat', text: 'every Mon,  wed & fri,', start: 2},
    ]);
  });

  it('shows a part it cannot use, so that it can be made plain again', () => {
    expect(parse('x for 30m').parts).toEqual([{field: 'duration', text: 'for 30m', start: 2}]);
    expect(parse('x remind 10m before').parts).toEqual([{field: 'reminder', text: 'remind 10m before', start: 2}]);
  });

  it('closes the gaps left by removed parts and keeps the rest as typed', () => {
    expect(parse('\t Call  the\tbank   tomorrow   about  it 3pm ').title).toBe('Call  the\tbank about  it');
  });

  it.each(EVERY_LINE)('loses nothing of %j and gives only values a task can hold', text => {
    const {title, fields, parts} = parse(text);
    let rest = text;
    for (const part of [...parts].reverse()) {
      expect(text.slice(part.start, part.start + part.text.length)).toBe(part.text);
      rest = rest.slice(0, part.start) + rest.slice(part.start + part.text.length);
    }
    expect(withoutSpaces(title)).toBe(withoutSpaces(rest));
    expect(() => newTask({...fields, title: title || 'x', listId: fields.listId ?? 'Work'}, '')).not.toThrow();
  });

  describe('with a part made plain', () => {
    it('keeps it in the title and still understands the rest', () => {
      const result = parse('x tomorrow 3pm', [{text: 'tomorrow', start: 2}]);

      expect(understood(result)).toEqual(plain('x tomorrow', {day: '2027-01-05', startMinute: 900}));
      expect(result.parts).toEqual([{field: 'time', text: '3pm', start: 11}]);
    });

    it('stays plain when a comma is typed after it', () => {
      expect(parse('x tomorrow, y', [{text: 'tomorrow', start: 2}]).title).toBe('x tomorrow, y');
      expect(parse('x tomorrow, y', [{text: 'tomorrow,', start: 2}]).title).toBe('x tomorrow, y');
    });

    it('takes the next one of its kind instead', () => {
      expect(understood(parse('x today fri', [{text: 'today', start: 2}]))).toEqual(
        plain('x today', {day: '2027-01-08'}),
      );
    });

    it('does not read anything inside it as another part', () => {
      expect(understood(parse('x remind at 9am', [{text: 'remind at 9am', start: 2}]))).toEqual(
        plain('x remind at 9am'),
      );
      expect(understood(parse('x every fri', [{text: 'every fri', start: 2}]))).toEqual(plain('x every fri'));
    });

    it('forgets it once the text at its position is something else', () => {
      expect(parse('xx tomorrow', [{text: 'tomorrow', start: 2}]).title).toBe('xx');
      expect(parse('x tomorrow', [{text: 'today', start: 5}]).title).toBe('x');
      expect(parse('x monday', [{text: 'mon', start: 2}]).title).toBe('x');
    });
  });

  it('counts days from the local date just before midnight', () => {
    const lateEvening = new Date(2027, 11, 31, 23, 59);

    expect(parse('x tomorrow', [], lateEvening).fields).toEqual({
      day: '2028-01-01',
    });
    expect(parse('x 23:59', [], lateEvening).fields).toEqual({
      day: '2027-12-31',
      startMinute: 1439,
    });
    expect(parse('x 12am', [], lateEvening).fields).toEqual({
      day: '2028-01-01',
      startMinute: 0,
    });
  });

  it('keeps a date that does not come this year or the next', () => {
    expect(parse('x 29 feb', [], new Date(2028, 2, 1)).title).toBe('x 29 feb');
  });
});
