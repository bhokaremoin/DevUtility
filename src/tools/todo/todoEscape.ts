export type TodoEscapeAction = 'closeSheet' | 'clearAddField' | 'blurInput' | 'none';

interface TodoEscapeState {
  isSheetOpen: boolean;
  addText: string;
  isInputFocused: boolean;
}

/** What Esc does in Todo: the first that applies, in this order. Esc never closes Todo. */
export function todoEscapeAction({isSheetOpen, addText, isInputFocused}: TodoEscapeState): TodoEscapeAction {
  if (isSheetOpen) {
    return 'closeSheet';
  }
  if (addText.length > 0) {
    return 'clearAddField';
  }
  if (isInputFocused) {
    return 'blurInput';
  }
  return 'none';
}
