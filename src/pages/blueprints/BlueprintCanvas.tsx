/**
 * The blueprint flowchart (BP-2, BP-9), drawn with React Flow: states are
 * nodes, transitions are labelled arrows; common transitions (from every
 * state) start from an "Any state" node. Read-only on record pages; in the
 * designer, states move by drag and drop, arrows are drawn from state to
 * state, and clicking selects. Lazy-loaded: import it with React.lazy.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, applyNodeChanges, useReactFlow,
  type Connection, type Edge, type Node, type NodeChange, type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Box, Typography, useTheme } from '@mui/material';
import { ANY_STATE, isCommon, STATE_DRAG_TYPE, textOn, transitionColor, type CanvasState, type CanvasTransition } from './flow';

export { ANY_STATE, autoLayout, STATE_DRAG_TYPE } from './flow';


interface StateData extends Record<string, unknown> {
  value: string;
  start: boolean;
  current: boolean;
  selected: boolean;
  count?: number;
  any?: boolean;
}

function StateNode({ data }: NodeProps<Node<StateData>>) {
  const theme = useTheme();
  const border = data.current || data.selected ? theme.palette.primary.main : data.start ? theme.palette.success.main : theme.palette.divider;
  return (
    <Box
      sx={{
        px: 2, py: 1, minWidth: 120, textAlign: 'center', borderRadius: data.any ? 5 : 1.5,
        border: `2px ${data.any ? 'dashed' : 'solid'} ${border}`,
        bgcolor: data.current ? 'primary.main' : 'background.paper', color: data.current ? 'primary.contrastText' : 'text.primary',
        boxShadow: data.selected ? 3 : 0,
      }}
    >
      <Handle type="target" position={Position.Left} isConnectable={!data.any} />
      {data.start && <Typography variant="caption" sx={{ display: 'block', color: data.current ? 'inherit' : 'success.main', fontWeight: 600 }}>Start</Typography>}
      <Typography variant="body2" sx={{ fontWeight: 600 }}>{data.any ? 'Common' : data.value}</Typography>
      {data.count !== undefined && <Typography variant="caption" sx={{ display: 'block', opacity: 0.8 }}>{data.count} record{data.count === 1 ? '' : 's'}</Typography>}
      <Handle type="source" position={Position.Right} isConnectable={!data.any} />
    </Box>
  );
}

const nodeTypes = { state: StateNode };

interface Props {
  states: CanvasState[];
  transitions: CanvasTransition[];
  /** Record pages: the record's state, highlighted. */
  current?: string;
  counts?: Record<string, number>;
  editable?: boolean;
  selected?: { kind: 'state' | 'transition'; id: string } | null;
  onSelect?: (s: { kind: 'state' | 'transition'; id: string } | null) => void;
  onMove?: (value: string, x: number, y: number) => void;
  onConnect?: (from: string, to: string) => void;
  /** A value dragged from the palette was dropped at this position. */
  onDropValue?: (value: string, x: number, y: number) => void;
  height?: number | string;
  label: string;
}

export default function BlueprintCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}

function Canvas({ states, transitions, current, counts, editable, selected, onSelect, onMove, onConnect, onDropValue, height = 420, label }: Props) {
  const flow = useReactFlow();
  const theme = useTheme();
  const hasCommon = transitions.some(isCommon);
  const anyPos = useMemo(() => {
    const xs = states.map((s) => s.x);
    const ys = states.map((s) => s.y);
    return { x: (xs.length ? Math.min(...xs) : 0) - 220, y: ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 0 };
  }, [states]);

  const built = useMemo<Node<StateData>[]>(
    () => [
      ...states.map((s) => ({
        id: s.value, type: 'state', position: { x: s.x, y: s.y }, draggable: !!editable,
        data: { value: s.value, start: s.start, current: s.value === current, selected: selected?.kind === 'state' && selected.id === s.value, count: counts ? (counts[s.value] ?? 0) : undefined },
      })),
      ...(hasCommon ? [{ id: ANY_STATE, type: 'state', position: anyPos, draggable: false, selectable: false, data: { value: ANY_STATE, start: false, current: false, selected: false, any: true } }] : []),
    ],
    [states, current, selected, counts, editable, hasCommon, anyPos],
  );
  // Local copy so dragging is smooth; positions are reported when a drag ends.
  const [nodes, setNodes] = useState(built);
  useEffect(() => setNodes(built), [built]);

  const edges = useMemo<Edge[]>(
    () =>
      transitions.flatMap((t) =>
        // Common transitions get one dashed arrow from the common node, with the states they apply to.
        (isCommon(t) ? [ANY_STATE] : t.from!).map((f) => {
          const active = selected?.kind === 'transition' && selected.id === t.id;
          const color = transitionColor(t);
          return {
            id: `${t.id}:${f}`, source: f, target: t.to, data: { transitionId: t.id },
            label: f === ANY_STATE && t.from ? `${t.label} (${t.from.length > 3 ? `${t.from.length} states` : t.from.join(', ')})` : t.label,
            markerEnd: { type: MarkerType.ArrowClosed, color }, style: { stroke: color, strokeWidth: active ? 3 : 1.5, strokeDasharray: isCommon(t) ? '6 4' : undefined },
            // The label is a pill in the transition's colour; the selected one gets an outline.
            labelStyle: { fontWeight: 600, fontSize: 12, fill: textOn(color) }, labelBgPadding: [8, 4] as [number, number], labelBgBorderRadius: 10,
            labelBgStyle: { fill: color, stroke: active ? theme.palette.text.primary : 'none', strokeWidth: 2 },
          };
        }),
      ),
    [transitions, selected, theme],
  );

  const onNodesChange = useCallback((changes: NodeChange<Node<StateData>>[]) => setNodes((ns) => applyNodeChanges(changes, ns)), []);
  const connect = useCallback((c: Connection) => {
    if (c.source && c.target && c.source !== c.target && c.source !== ANY_STATE) onConnect?.(c.source, c.target);
  }, [onConnect]);

  return (
    <Box
      role="group"
      aria-roledescription="flowchart"
      aria-label={label}
      sx={{ height, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'grey.50' }}
      onDragOver={(e) => {
        if (editable && e.dataTransfer.types.includes(STATE_DRAG_TYPE)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }
      }}
      // Keyboard: Tab reaches states and arrows (React Flow makes them focusable); Enter or Space opens their settings.
      onKeyDown={(e) => {
        if (!onSelect || (e.key !== 'Enter' && e.key !== ' ')) return;
        const el = (e.target as Element).closest?.('.react-flow__node, .react-flow__edge');
        const id = el?.getAttribute('data-id');
        if (!el || !id) return;
        e.preventDefault();
        if (el.classList.contains('react-flow__node')) {
          if (id !== ANY_STATE) onSelect({ kind: 'state', id });
        } else onSelect({ kind: 'transition', id: id.split(':')[0]! });
      }}
      onDrop={(e) => {
        const value = e.dataTransfer.getData(STATE_DRAG_TYPE);
        if (!editable || !value) return;
        e.preventDefault();
        const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
        onDropValue?.(value, Math.round(p.x - 60), Math.round(p.y - 20));
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={editable ? onNodesChange : undefined}
        onNodeDragStop={(_e, n) => editable && n.id !== ANY_STATE && onMove?.(n.id, Math.round(n.position.x), Math.round(n.position.y))}
        onConnect={editable ? connect : undefined}
        onNodeClick={(_e, n) => n.id !== ANY_STATE && onSelect?.({ kind: 'state', id: n.id })}
        onEdgeClick={(_e, e) => onSelect?.({ kind: 'transition', id: String((e.data as { transitionId: string }).transitionId) })}
        onPaneClick={() => onSelect?.(null)}
        nodesConnectable={!!editable}
        nodesDraggable={!!editable}
        elementsSelectable={!!onSelect}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        minZoom={0.2}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={20} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </Box>
  );
}

