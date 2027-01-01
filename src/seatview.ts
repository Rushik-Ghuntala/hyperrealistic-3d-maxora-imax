import type { Hall, Seat, V3 } from './hall';

export type Taste = 'immersive' | 'balanced' | 'relaxed';
/** Horizontal angle of view each taste aims for, in degrees. */
export const IDEAL: Record<Taste, number> = { immersive: 72, balanced: 54, relaxed: 42 };

export interface View {
  fills: number;   // degrees of your horizontal view the screen covers
  lookUp: number;  // degrees up to the top edge of the picture
  offAxis: number; // degrees away from the centre line
  hidden: number;  // share of the picture covered by people in front, 0..1
  distance: number;
}

const deg = 180 / Math.PI;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.sqrt(dot(a, a));

const COLS = 20;
const ROWS = 12;

function rayHits(o: V3, d: V3, c: V3, r: number) {
  const oc = sub(c, o);
  const t = dot(oc, d);
  return t > 0 && dot(oc, oc) - t * t < r * r;
}

/** Casts rays from the eye to a grid on the screen and counts those a head or shoulders stop. */
function hiddenShare(hall: Hall, seat: Seat, taken: Set<string>): number {
  const blockers: { c: V3; r: number }[] = [];
  for (let r = Math.max(0, seat.row - 3); r < seat.row; r++) {
    for (const s of hall.rows[r]) {
      if (!taken.has(s.id) || Math.abs(s.pos[0] - seat.pos[0]) > 4) continue;
      blockers.push({ c: s.eye, r: 0.13 }, { c: [s.eye[0], s.eye[1] - 0.38, s.eye[2]], r: 0.24 });
    }
  }
  if (!blockers.length) return 0;
  const { w, h, bottom, curve } = hall.def.screen;
  let hit = 0;
  for (let i = 0; i < COLS; i++) {
    for (let j = 0; j < ROWS; j++) {
      const u = ((i + 0.5) / COLS) * 2 - 1;
      const d = sub([(u * w) / 2, bottom + ((j + 0.5) / ROWS) * h, curve * u * u], seat.eye);
      const l = len(d);
      const n: V3 = [d[0] / l, d[1] / l, d[2] / l];
      if (blockers.some((b) => rayHits(seat.eye, n, b.c, b.r))) hit++;
    }
  }
  return hit / (COLS * ROWS);
}

export function measure(hall: Hall, seat: Seat, taken: Set<string>): View {
  const { w, h, curve } = hall.def.screen;
  const mid = hall.screenMid;
  const l = sub([-w / 2, mid[1], curve], seat.eye);
  const r = sub([w / 2, mid[1], curve], seat.eye);
  const dz = seat.eye[2];
  return {
    fills: Math.acos(dot(l, r) / (len(l) * len(r))) * deg,
    lookUp: Math.atan2(mid[1] + h / 2 - seat.eye[1], Math.hypot(seat.eye[0], dz)) * deg,
    offAxis: Math.atan2(Math.abs(seat.eye[0]), dz) * deg,
    hidden: hiddenShare(hall, seat, taken),
    distance: len(sub(mid, seat.eye)),
  };
}

/** 0..100. Each measure scales the score down, so one bad property can sink a seat. */
export function score(v: View, taste: Taste): number {
  const size = Math.exp(-(((v.fills - IDEAL[taste]) / 30) ** 2));
  const neck = 1 - Math.min(0.7, Math.max(0, (v.lookUp - 28) / 45));
  const side = 1 - Math.min(0.8, (v.offAxis / 50) ** 1.6);
  const clear = 1 - Math.min(0.8, v.hidden * 4);
  return Math.round(100 * size * neck * side * clear);
}

export const verdict = (s: number) => (s >= 85 ? 'Superb' : s >= 70 ? 'Very good' : s >= 50 ? 'Good' : s >= 30 ? 'Fair' : 'Poor');

export interface Option { ids: string[]; avg: number }

/** Every free run of `n` neighbours, best first. Runs that strand a single empty seat rank lower. */
export function findTogether(hall: Hall, taken: Set<string>, scores: Map<string, number>, n: number): Option[] {
  const out: Option[] = [];
  const free = (s?: Seat) => !!s && s.tier !== 'access' && !taken.has(s.id);
  for (const row of hall.rows) {
    for (let i = 0; i + n <= row.length; i++) {
      const run = row.slice(i, i + n);
      if (run[0].block !== run[n - 1].block || !run.every(free)) continue;
      const same = (k: number) => (row[k]?.block === run[0].block ? row[k] : undefined);
      const strands = (a: number, b: number) => free(same(a)) && !free(same(b));
      const penalty = (strands(i - 1, i - 2) ? 4 : 0) + (strands(i + n, i + n + 1) ? 4 : 0);
      out.push({ ids: run.map((s) => s.id), avg: run.reduce((a, s) => a + (scores.get(s.id) ?? 0), 0) / n - penalty });
    }
  }
  out.sort((a, b) => b.avg - a.avg);
  // Keep options that share no seat, so "next" always shows somewhere new.
  const used = new Set<string>();
  return out.filter((o) => !o.ids.some((id) => used.has(id)) && (o.ids.forEach((id) => used.add(id)), true));
}

function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Repeatable sample audience for a showing: small groups that lean towards the better seats. */
export function sampleAudience(hall: Hall, key: string): Set<string> {
  const rand = rng(key);
  const taken = new Set<string>();
  const none = new Set<string>();
  const base = new Map(hall.seats.map((s) => [s.id, score(measure(hall, s, none), 'balanced')]));
  const goal = hall.seats.length * (0.16 + rand() * 0.34);
  for (let guard = 0; taken.size < goal && guard < 900; guard++) {
    const size = [1, 2, 2, 2, 3, 4][Math.floor(rand() * 6)];
    let best: Seat[] | null = null;
    let bestScore = -1;
    for (let k = 0; k < 3; k++) {
      const row = hall.rows[Math.floor(rand() * hall.rows.length)];
      const run = row.slice(Math.floor(rand() * (row.length - size + 1))).slice(0, size);
      if (run[0].block !== run[size - 1].block || run.some((s) => taken.has(s.id) || s.tier === 'access')) continue;
      const sc = base.get(run[0].id)! * (0.5 + rand());
      if (sc > bestScore) { bestScore = sc; best = run; }
    }
    best?.forEach((s) => taken.add(s.id));
  }
  return taken;
}
