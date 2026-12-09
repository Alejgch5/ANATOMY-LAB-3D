/**
 * Ilustración abstracta (decorativa): una red de nodos que evoca estructuras
 * relacionadas entre sí. No representa anatomía real.
 */
const NODES = [
  { x: 160, y: 40, r: 7 },
  { x: 260, y: 95, r: 6 },
  { x: 280, y: 210, r: 7 },
  { x: 175, y: 275, r: 6 },
  { x: 65, y: 215, r: 7 },
  { x: 50, y: 100, r: 6 },
  { x: 165, y: 160, r: 11 },
];

const EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 0],
  [6, 0],
  [6, 2],
  [6, 4],
  [6, 1],
  [6, 3],
  [6, 5],
];

export function StructureNetwork({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 330 315" className={className} aria-hidden="true" focusable="false">
      <g className="stroke-border" strokeWidth="2">
        {EDGES.map(([from, to]) => {
          const a = NODES[from];
          const b = NODES[to];
          return a && b ? <line key={`${from}-${to}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} /> : null;
        })}
      </g>
      <g className="stroke-brand" strokeWidth="3" fill="none">
        <path d="M165 160 160 40M165 160l115 50" />
      </g>
      {NODES.map((node, index) => (
        <circle
          key={`${node.x}-${node.y}`}
          cx={node.x}
          cy={node.y}
          r={node.r}
          className={index === NODES.length - 1 ? 'fill-accent' : 'fill-brand'}
        />
      ))}
    </svg>
  );
}
