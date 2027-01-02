import React from 'react';
import {act, create} from 'react-test-renderer';

/** Runs a hook in an otherwise empty component; `current` is what it returned last. */
export async function renderHook<Result>(useHook: () => Result) {
  const rendered = {} as {current: Result; unmount: () => void};
  function Host() {
    rendered.current = useHook();
    return null;
  }
  await act(async () => {
    const root = create(<Host />);
    rendered.unmount = () => act(() => root.unmount());
  });
  return rendered;
}
