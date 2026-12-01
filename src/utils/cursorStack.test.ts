import { describe, expect, it } from 'vitest';
import { createCursorStack } from '@/utils/cursorStack';

describe('createCursorStack', () => {
  it('starts on the first page', () => {
    const stack = createCursorStack<string>();
    expect(stack.current()).toBeUndefined();
    expect(stack.depth()).toBe(0);
  });

  it('pushes and pops page start cursors', () => {
    const stack = createCursorStack<string>();
    stack.push('a');
    stack.push('b');
    expect(stack.current()).toBe('b');
    expect(stack.depth()).toBe(2);
    expect(stack.pop()).toBe('a');
    expect(stack.depth()).toBe(1);
    expect(stack.pop()).toBeUndefined();
    expect(stack.depth()).toBe(0);
  });

  it('resets to the first page', () => {
    const stack = createCursorStack<string>();
    stack.push('a');
    stack.reset();
    expect(stack.current()).toBeUndefined();
    expect(stack.depth()).toBe(0);
  });
});
