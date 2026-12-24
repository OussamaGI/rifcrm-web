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
  /** #rrggbb; null or missing: the default blue. */
  color?: string | null;
}

/** Transitions are blue unless an admin picks another colour. */
export const DEFAULT_TRANSITION_COLOR = '#1976d2';
/** Colours offered for transitions; each keeps white text readable (contrast of 4.5 or more). */
export const TRANSITION_COLORS = [
  { value: '#1976d2', name: 'Blue' },
  { value: '#3949ab', name: 'Indigo' },
  { value: '#7b1fa2', name: 'Purple' },
  { value: '#c2185b', name: 'Pink' },
  { value: '#d32f2f', name: 'Red' },
  { value: '#bf360c', name: 'Orange' },
  { value: '#2e7d32', name: 'Green' },
  { value: '#00796b', name: 'Teal' },
  { value: '#6d4c41', name: 'Brown' },
  { value: '#546e7a', name: 'Grey' },
];
export const transitionColor = (t: { color?: string | null }) => t.color || DEFAULT_TRANSITION_COLOR;
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
/** White or near-black, whichever reads better on the colour (custom colours can be light). */
export const textOn = (hex: string) => {
  const l = luminance(hex);
  return (1.05 / (l + 0.05)) >= ((l + 0.05) / 0.05) ? '#ffffff' : '#1a1a1a';
};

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
