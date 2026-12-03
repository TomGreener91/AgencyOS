// The start cursors of the pages visited in a cursor-paged list. The API only pages forward by cursor,
// so going back pops to the previous page's start cursor; `depth()` is the current page's index.

/** A stack of page start cursors: `current()` starts the page shown, `undefined` the first page. */
export type CursorStack<C> = {
  current(): C | undefined;
  push(c: C): void;
  pop(): C | undefined;
  reset(): void;
  depth(): number;
};

/** Creates an empty cursor stack, positioned on the first page. */
export const createCursorStack = <C>(): CursorStack<C> => {
  let cursors: C[] = [];
  return {
    current: () => cursors[cursors.length - 1],
    push: (c) => {
      cursors = [...cursors, c];
    },
    pop: () => {
      cursors = cursors.slice(0, -1);
      return cursors[cursors.length - 1];
    },
    reset: () => {
      cursors = [];
    },
    depth: () => cursors.length,
  };
};
