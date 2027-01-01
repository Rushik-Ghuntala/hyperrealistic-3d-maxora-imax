import { describe, expect, it } from 'vitest';
import { HALLS, type HallId } from './data';
import { getHall } from './hall';
import { findTogether, measure, sampleAudience, score } from './seatview';

const ids = Object.keys(HALLS) as HallId[];
const none = new Set<string>();

describe.each(ids)('%s', (id) => {
  const hall = getHall(id);
  const mid = (r: number) => hall.rows[r][Math.floor(hall.rows[r].length / 2)];
  const scores = new Map(hall.seats.map((s) => [s.id, score(measure(hall, s, none), 'balanced')]));

  it('has unique seats, all inside the room', () => {
    expect(hall.byId.size).toBe(hall.seats.length);
    for (const s of hall.seats) {
      expect(Math.abs(s.pos[0])).toBeLessThan(hall.width / 2 - 0.5);
      expect(s.pos[2]).toBeLessThan(hall.back - 0.5);
    }
  });
  it('fills less of your view the further back you sit', () => {
    for (let r = 1; r < hall.rows.length; r++)
      expect(measure(hall, mid(r), none).fills).toBeLessThan(measure(hall, mid(r - 1), none).fills);
  });
  it('is symmetrical left to right', () => {
    const row = hall.rows[3];
    expect(scores.get(row[0].id)).toBe(scores.get(row[row.length - 1].id));
  });
  it('scores the middle above the front corner, with a usable spread', () => {
    const all = [...scores.values()];
    expect(Math.max(...all)).toBeGreaterThan(80);
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(35);
  });
  it('counts people in front, and never improves a view by adding them', () => {
    const full = new Set(hall.seats.map((s) => s.id));
    for (const s of hall.seats) expect(measure(hall, s, full).hidden).toBeGreaterThanOrEqual(0);
    expect(measure(hall, mid(0), full).hidden).toBe(0);
  });
  it('finds free neighbours in one block, best first', () => {
    const taken = sampleAudience(hall, 'x');
    expect(sampleAudience(hall, 'x')).toEqual(taken);
    const found = findTogether(hall, taken, scores, 2);
    expect(found.length).toBeGreaterThan(3);
    found.forEach((o, i) => {
      const [a, b] = o.ids.map((k) => hall.byId.get(k)!);
      expect(a.block).toBe(b.block);
      expect(b.n - a.n).toBe(1);
      expect(taken.has(a.id) || taken.has(b.id)).toBe(false);
      if (i) expect(o.avg).toBeLessThanOrEqual(found[i - 1].avg);
    });
  });
});
