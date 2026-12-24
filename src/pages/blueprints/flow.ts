/** Plain helpers of the blueprint flow, kept apart from the React Flow canvas so pages can use them without loading it. */

export const ANY_STATE = '__any__';

/** A common transition: with every state (`from` null) or with chosen states. */
export const isCommon = (t: CanvasTransition) => t.from === null || !!t.common;
/** Where a transition starts, in words. */
export const describeFrom = (t: CanvasTransition) =>
  t.from === null ? 'Common: every state' : t.common ? `Common: ${t.from.join(', ')}` : t.from.join(', ');
/** Drag data type of a picklist value dragged from the designer's palette. */
export const STATE_DRAG_TYPE = 'application/x-rifcrm-state';

export interface CanvasState {
  value: string;
  start: boolean;
  x: number;
  y: number;
}
export interface CanvasTransition {
  id: string;
  label: string;
  from: string[] | null;
  to: string;
  common?: boolean;
}

/** Places states in columns by their distance from a start state (the automatic layout). */
export function autoLayout(states: CanvasState[], transitions: CanvasTransition[]): CanvasState[] {
  const depth = new Map<string, number>();
  const queue = states.filter((s) => s.start).map((s) => s.value);
  queue.forEach((v) => depth.set(v, 0));
  while (queue.length) {
    const v = queue.shift()!;
    for (const t of transitions) {
      if ((t.from === null || t.from.includes(v)) && !depth.has(t.to)) {
        depth.set(t.to, depth.get(v)! + 1);
        queue.push(t.to);
      }
    }
  }
  const maxDepth = Math.max(0, ...depth.values());
  const rows = new Map<number, number>();
  return states.map((s) => {
    const col = depth.get(s.value) ?? maxDepth + 1;
    const row = rows.get(col) ?? 0;
    rows.set(col, row + 1);
    return { ...s, x: col * 240, y: row * 120 };
  });
}
