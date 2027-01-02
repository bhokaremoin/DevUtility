import type {PlainText} from './quickAddLine';

/**
 * Where the parts made plain are after the line was edited. They are known by their place in the line,
 * so typing before one moves it along; one that was itself changed is no longer plain.
 */
export function plainTextAfterEdit(plainText: PlainText, before: string, after: string): PlainText {
  const shorterLength = Math.min(before.length, after.length);
  let editStart = 0;
  while (editStart < shorterLength && before[editStart] === after[editStart]) {
    editStart++;
  }
  let unchangedAtEnd = 0;
  while (
    unchangedAtEnd < shorterLength - editStart &&
    before[before.length - 1 - unchangedAtEnd] === after[after.length - 1 - unchangedAtEnd]
  ) {
    unchangedAtEnd++;
  }
  const editEnd = before.length - unchangedAtEnd;

  return plainText
    .filter(({text, start}) => start + text.length <= editStart || start >= editEnd)
    .map(({text, start}) => ({text, start: start >= editEnd ? start + after.length - before.length : start}));
}
