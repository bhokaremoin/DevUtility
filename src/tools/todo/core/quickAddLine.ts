// Finds the parts of a typed line and what is left of it as the title.

import {isBareWeekday, Matcher, Recognized, wholeWords} from './quickAddMatchers';

export interface QuickAddPart {
  field: keyof Recognized;
  text: string;
  /** Where the part begins in the typed line. */
  start: number;
}

export type PlainText = ReadonlyArray<{text: string; start: number}>;

interface Range {
  start: number;
  end: number;
}

interface Line {
  title: string;
  recognized: Recognized;
  parts: QuickAddPart[];
  unknownList: string | null;
}

export function readLine(text: string, matchers: Matcher[], plainText: PlainText): Line {
  const taken: Range[] = plainText
    // Text that has grown or moved since it was made plain is no longer that part.
    .filter(plain => {
      const end = plain.start + plain.text.length;
      return text.slice(plain.start, end) === plain.text && /^,?(\s|$)/.test(text.slice(end));
    })
    .map(plain => ({start: plain.start, end: plain.start + plain.text.length}));
  const recognized: Recognized = {};
  const parts: QuickAddPart[] = [];

  for (const {field, pattern, read} of matchers) {
    for (const match of text.matchAll(pattern)) {
      const range = rangeOf(match);
      const value = overlapsAny(range, taken) ? null : read(match);
      if (value === null) {
        continue;
      }
      // A later part of the same kind stays in the title, and no other matcher may read it.
      taken.push(range);
      if (recognized[field] === undefined) {
        Object.assign(recognized, value);
        parts.push({field, text: match[0], start: range.start});
      }
    }
  }
  parts.sort((first, second) => first.start - second.start);
  const title = textAround(text, parts);

  // `Sunday Times` is a name, `Friday send the report` and `Friday 3pm gym` are plans.
  const leadingWeekday = parts.find(
    part => part.field === 'day' && isBareWeekday(part.text) && text.slice(0, part.start).trim() === '',
  );
  if (leadingWeekday && recognized.time === undefined && title.split(/\s+/).filter(Boolean).length < 2) {
    return readLine(text, matchers, [...plainText, leadingWeekday]);
  }

  const unknownList = [...text.matchAll(wholeWords('#(\\S+?)'))].find(match => !overlapsAny(rangeOf(match), taken));
  return {title, recognized, parts, unknownList: unknownList?.[1] ?? null};
}

const rangeOf = (match: RegExpMatchArray): Range => ({start: match.index!, end: match.index! + match[0].length});

const overlapsAny = (range: Range, others: Range[]) =>
  others.some(other => range.start < other.end && other.start < range.end);

/** The text between the parts, with one space where a part was taken out. */
function textAround(text: string, parts: QuickAddPart[]): string {
  const starts = [0, ...parts.map(part => part.start + part.text.length)];
  return starts
    .map((start, index) => text.slice(start, parts[index]?.start).trim())
    .filter(Boolean)
    .join(' ');
}
