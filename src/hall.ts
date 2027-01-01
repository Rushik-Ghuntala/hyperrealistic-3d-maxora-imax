import { HALLS, type HallDef, type HallId, type Tier } from './data';

export type V3 = [number, number, number];
export interface Seat {
  id: string; row: number; rowName: string; n: number; block: number; idx: number;
  pos: V3; rot: number; eye: V3; tier: Tier;
}
export interface Hall {
  def: HallDef; seats: Seat[]; byId: Map<string, Seat>; rows: Seat[][];
  width: number; back: number; height: number; topY: number; zc: number; aisles: number[]; screenMid: V3;
}

export const AISLE = 1.3;
export const EYE = 1.17;

/** z of a row curve at sideways offset x. Rows are arcs centred in front of the screen. */
export const rowZ = (def: HallDef, r: number, x: number) => {
  const R = def.radius + r * def.rowDepth;
  return def.firstRow - def.radius + Math.sqrt(R * R - x * x);
};

const cache = new Map<HallId, Hall>();

export function getHall(id: HallId): Hall {
  const hit = cache.get(id);
  if (hit) return hit;
  const def = HALLS[id];
  const perRow = def.blocks.reduce((a, b) => a + b, 0);
  const span = perRow * def.pitch + (def.blocks.length - 1) * AISLE;
  const zc = def.firstRow - def.radius;
  const rows: Seat[][] = [];
  const aisles: number[] = [];

  for (let r = 0; r < def.rows; r++) {
    const row: Seat[] = [];
    let x = -span / 2;
    let n = 1;
    const sides = !def.sideRows || (r >= def.sideRows[0] && r <= def.sideRows[1]);
    def.blocks.forEach((full, block) => {
      const count = sides || block === 1 ? full : 0;
      if (!count) x += full * def.pitch;
      for (let i = 0; i < count; i++, n++) {
        const sx = x + def.pitch / 2;
        const R = def.radius + r * def.rowDepth;
        const rot = Math.asin(sx / R);
        const pos: V3 = [sx, r * def.rowRise, rowZ(def, r, sx)];
        const t = r / (def.rows - 1);
        const access = r === def.rows - 1 && block === 1 && (i === 0 || i === count - 1);
        const tier: Tier = access ? 'access' : t < 0.36 ? 'value' : t >= 0.6 ? 'prime' : 'standard';
        const rowName = String.fromCharCode(65 + r);
        row.push({
          id: `${rowName}${n}`, row: r, rowName, n, block, idx: n - 1, pos, rot, tier,
          eye: [pos[0] + Math.sin(rot) * 0.06, pos[1] + EYE, pos[2] + Math.cos(rot) * 0.06],
        });
        x += def.pitch;
      }
      if (block < def.blocks.length - 1) {
        if (r === 0) aisles.push(x + AISLE / 2);
        x += AISLE;
      }
    });
    rows.push(row);
  }
  const seats = rows.flat();
  const topY = (def.rows - 1) * def.rowRise;
  const hall: Hall = {
    def, seats, rows, aisles, zc, topY,
    byId: new Map(seats.map((s) => [s.id, s])),
    width: Math.max(span + 3.4, def.screen.w + 4.4),
    back: def.firstRow + def.rows * def.rowDepth + 2.6,
    height: Math.max(def.screen.bottom + def.screen.h + 2, topY + 4.6),
    screenMid: [0, def.screen.bottom + def.screen.h / 2, 0],
  };
  cache.set(id, hall);
  return hall;
}
