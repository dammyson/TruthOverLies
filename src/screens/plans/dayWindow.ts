const WINDOW = 7;
/** Folding away only a day or two isn't worth an extra tap. */
const MIN_FOLD = 3;
const BEFORE_FOCUS = 2;

/** Which days of a plan to show at first: about a week, starting just before the focused one. */
export function dayWindow(total: number, focusIndex: number): {start: number; end: number} {
  const focus = Math.min(Math.max(focusIndex, 0), Math.max(total - 1, 0));
  let start = Math.max(0, Math.min(focus - BEFORE_FOCUS, total - WINDOW));
  let end = Math.min(total, start + WINDOW);
  if (start < MIN_FOLD) start = 0;
  if (total - end < MIN_FOLD) end = total;
  return {start, end};
}
