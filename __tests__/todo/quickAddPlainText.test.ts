import {describe, expect, it} from '@jest/globals';
import {plainTextAfterEdit} from '../../src/tools/todo/core/quickAddPlainText';

const TOMORROW = {text: 'tomorrow', start: 5};

describe('text made plain in quick add', () => {
  it.each([
    ['typing before it', 'Call tomorrow', 'Please Call tomorrow', 12],
    ['deleting before it', 'Call tomorrow', 'all tomorrow', 4],
    ['typing right before it', 'Call tomorrow', 'Call x tomorrow', 7],
    ['replacing a word before it', 'Call tomorrow', 'Ring up tomorrow', 8],
    ['typing after it', 'Call tomorrow', 'Call tomorrow 3pm', 5],
    ['deleting after it', 'Call tomorrow 3pm', 'Call tomorrow', 5],
  ])('follows it when %s', (_edit, before, after, start) => {
    expect(plainTextAfterEdit([TOMORROW], before, after)).toEqual([{text: 'tomorrow', start}]);
  });

  it.each([
    ['changed inside', 'Call tomorrow', 'Call tomxorrow'],
    ['deleted', 'Call tomorrow', 'Call '],
    ['replaced with the whole line', 'Call tomorrow', 'Buy milk'],
  ])('forgets it once it is %s', (_edit, before, after) => {
    expect(plainTextAfterEdit([TOMORROW], before, after)).toEqual([]);
  });

  it('moves only what comes after the edit', () => {
    const plainText = [
      {text: 'today', start: 0},
      {text: '3pm', start: 11},
    ];

    expect(plainTextAfterEdit(plainText, 'today call 3pm', 'today please call 3pm')).toEqual([
      {text: 'today', start: 0},
      {text: '3pm', start: 18},
    ]);
  });
});
