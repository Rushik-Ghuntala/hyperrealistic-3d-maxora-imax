import { useMemo, useRef, type KeyboardEvent } from 'react';
import { PRICES, TIER_NAME, money, type Tier } from './data';
import type { Hall, Seat } from './hall';
import { heatColor } from './Scene';
import { useStore } from './store';

const frame = (hall: Hall, side: number) => {
  const half = Math.max(...hall.seats.map((s) => Math.abs(s.pos[0]))) + 0.5;
  const top = hall.rows[0][0].pos[2] - 1.5;
  return { half, top, view: `${-half - side} ${0} ${half * 2 + side * 2} ${hall.rows.at(-1)![0].pos[2] - top + 0.8}` };
};

/** The small map in the corner. A picture only: the large map has the controls. */
export function MiniMap() {
  const { hall, taken } = useStore((s) => s.showing);
  const selected = useStore((s) => s.selected);
  const seat = useStore((s) => s.seat);
  const { top, view } = frame(hall, 0);
  return (
    <svg viewBox={view} aria-hidden="true">
      {hall.seats.map((s) => (
        <rect key={s.id} x={s.pos[0] - 0.25} y={s.pos[2] - top - 0.3} width={0.5} height={0.6} rx={0.08}
          fill={selected.includes(s.id) || seat === s.id ? '#00d8f5' : taken.has(s.id) ? '#ff1f4b' : '#76808f'} />
      ))}
    </svg>
  );
}

export default function SeatMap() {
  const { hall, taken, scores } = useStore((s) => s.showing);
  const selected = useStore((s) => s.selected);
  const hover = useStore((s) => s.hover);
  const focus = useStore((s) => s.focus);
  const heat = useStore((s) => s.heat);
  const seatNow = useStore((s) => s.seat);
  const other = useStore((s) => s.compare);
  const comparing = useStore((s) => s.comparing);
  const { toggle, setHover, sit } = useStore.getState();
  const wrap = useRef<HTMLDivElement>(null);

  const def = hall.def;
  const { half, top, view } = frame(hall, 1.9);
  const w = def.pitch * 0.94;
  const h = 0.92;
  const colors = useMemo(() => new Map(hall.seats.map((s) => [s.id, `#${heatColor(scores.get(s.id)!).getHexString()}`])), [hall, scores]);
  const tab = focus ?? hall.rows[Math.floor(def.rows / 2)][0].id;
  const rowTier = (r: Seat[]): Tier => r[Math.floor(r.length / 2)].tier;

  const press = (id: string) => (comparing ? sit(id) : toggle(id));
  const keys = (e: KeyboardEvent, s: Seat) => {
    const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(s.id); }
    else if (e.key === 'v') sit(s.id);
    else if (step) {
      e.preventDefault();
      e.stopPropagation();
      const row = hall.rows[s.row + step[0]];
      // Rows differ in length, so moving up or down goes to the seat nearest in line.
      const next = step[0] ? row?.reduce((a, b) => (Math.abs(b.pos[0] - s.pos[0]) < Math.abs(a.pos[0] - s.pos[0]) ? b : a)) : row?.[s.idx + step[1]];
      if (next) { useStore.setState({ focus: next.id, hover: next.id }); wrap.current?.querySelector<SVGElement>(`[data-id="${next.id}"]`)?.focus(); }
    }
  };

  return (
    <div className="map" ref={wrap}>
      <svg viewBox={view} role="group" aria-label="Seat map. Arrow keys move, Enter selects, V shows the view." onPointerLeave={() => setHover(null)}>
        <rect x={-half} y={0.12} width={half * 2} height={0.1} rx={0.05} className="map-screen" />
        {hall.rows.map((r) => (
          <g key={r[0].rowName}>
            <text x={-half - 0.9} y={r[0].pos[2] - top + 0.2} className={`map-row ${rowTier(r)}`}>{r[0].rowName}</text>
            <text x={half + 1.8} y={r[0].pos[2] - top + 0.17} className="map-price">{money(PRICES[def.id][rowTier(r)])}</text>
          </g>
        ))}
        {hall.seats.map((s) => {
          const mine = selected.includes(s.id);
          const gone = taken.has(s.id);
          const cls = ['seat', s.tier, gone && 'gone', mine && 'mine', hover === s.id && 'hot', (seatNow === s.id || other === s.id) && 'now'].filter(Boolean).join(' ');
          return (
            <g key={s.id} className={cls}>
              <rect data-id={s.id} x={s.pos[0] - w / 2} y={s.pos[2] - top - h / 2} width={w} height={h} rx={0.1}
                style={heat && !mine && !gone ? { fill: colors.get(s.id) } : undefined}
                role="checkbox" aria-checked={mine} aria-disabled={gone} tabIndex={s.id === tab ? 0 : -1}
                aria-label={`${s.id}, ${gone ? 'taken' : `${TIER_NAME[s.tier]}, ${money(PRICES[def.id][s.tier])}, view ${scores.get(s.id)}`}`}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(s.id)} onFocus={(e) => e.target.matches(':focus-visible') && setHover(s.id)} onBlur={() => setHover(null)}
                onClick={() => press(s.id)} onDoubleClick={() => sit(s.id)} onKeyDown={(e) => keys(e, s)} />
              <text x={s.pos[0]} y={s.pos[2] - top + 0.14}>{s.n}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
