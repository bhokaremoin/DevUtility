import {describe, expect, it} from '@jest/globals';
import {todoEscapeAction} from '../src/tools/todo/todoEscape';

const IDLE = {isSheetOpen: false, addText: '', isInputFocused: false};

describe('todoEscapeAction', () => {
  it('closes the shortcuts sheet before anything else', () => {
    expect(todoEscapeAction({isSheetOpen: true, addText: 'Call', isInputFocused: true})).toBe('closeSheet');
  });

  it('clears the add field before taking the focus off it', () => {
    expect(todoEscapeAction({...IDLE, addText: 'Call', isInputFocused: true})).toBe('clearAddField');
    expect(todoEscapeAction({...IDLE, isInputFocused: true})).toBe('blurInput');
  });

  it('does nothing when nothing is left to do, and never closes Todo', () => {
    expect(todoEscapeAction(IDLE)).toBe('none');
  });
});
