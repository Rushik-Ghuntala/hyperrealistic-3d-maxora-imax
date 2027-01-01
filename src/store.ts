import { create } from 'zustand';
import { DAYS, FILMS, MAX_SEATS, PRICES, makeDay, type Day, type Film, type FilmId, type HallId } from './data';
import { getHall, type Hall } from './hall';
import { findTogether, measure, sampleAudience, score, type Option, type Taste, type View } from './seatview';

export type Mode = 'overview' | 'screen' | 'balcony' | 'seat';
export type Step = 'pick' | 'pay' | 'ticket' | 'wallet';
export interface Ticket {
  code: string; film: FilmId; day: string; time: string; hall: HallId; seats: string[];
  name: string; total: number; photo: string;
}

const KEY = 'maxora-imax.v1';
const OLD_KEY = 'sightline.v1'; // tickets saved before the cinema was renamed
const load = (): { tickets: Ticket[]; name: string } => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? '');
    return { tickets: Array.isArray(d.tickets) ? d.tickets : [], name: typeof d.name === 'string' ? d.name : '' };
  } catch {
    return { tickets: [], name: '' };
  }
};
const save = (tickets: Ticket[], name: string) => {
  try { localStorage.setItem(KEY, JSON.stringify({ tickets, name })); } catch { /* storage full or blocked */ }
};

/** Everything that follows from a showing and a taste, computed once and shared by the map and the 3D room. */
export interface Showing {
  film: Film; day: Day; time: string; hall: Hall; taken: Set<string>;
  views: Map<string, View>; scores: Map<string, number>;
}

function dayFor(key: string): Day {
  return DAYS.find((d) => d.key === key) ?? makeDay(new Date(+key.slice(0, 4), +key.slice(4, 6) - 1, +key.slice(6, 8), 12));
}

function buildShowing(filmId: FilmId, dayKey: string, time: string, taste: Taste, tickets: Ticket[]): Showing {
  const film = FILMS.find((f) => f.id === filmId) ?? FILMS[0];
  const show = film.shows.find((s) => s.time === time) ?? film.shows[0];
  const hall = getHall(show.hall);
  const taken = sampleAudience(hall, `${film.id}-${dayKey}-${show.time}`);
  for (const t of tickets)
    if (t.film === film.id && t.day === dayKey && t.time === show.time) t.seats.forEach((s) => taken.add(s));
  const views = new Map(hall.seats.map((s) => [s.id, measure(hall, s, taken)]));
  return { film, day: dayFor(dayKey), time: show.time, hall, taken, views, scores: rescore(views, taste) };
}
const rescore = (views: Map<string, View>, taste: Taste) => new Map([...views].map(([id, v]) => [id, score(v, taste)]));

/** Link format: #film-yyyymmdd-hhmm-h12-h13 */
function readHash() {
  const [film, day, time, ...seats] = location.hash.slice(1).split('-');
  const f = FILMS.find((x) => x.id === film);
  const show = f?.shows.find((s) => s.time.replace(':', '') === time);
  const d = DAYS.find((x) => x.key === day);
  if (!f || !show || !d) return null;
  return { film: f.id, day: d.key, time: show.time, seats: seats.map((s) => s.toUpperCase()).slice(0, MAX_SEATS) };
}

export interface State {
  showing: Showing; selected: string[]; focus: string | null; hover: string | null;
  mode: Mode; seat: string | null; compare: string | null; comparing: boolean;
  taste: Taste; party: number; options: Option[]; optionAt: number;
  mapOpen: boolean; heat: boolean; house: boolean; sound: boolean; step: Step; name: string;
  tickets: Ticket[]; ticket: Ticket | null; note: string;
  /** Whether the official trailer is playing on the screen, and whether its artwork could be loaded at all. */
  playing: boolean; online: boolean;
  trailer(on: boolean): void;
  choose(film: FilmId, day?: string, time?: string): void;
  toggle(id: string): void;
  clear(): void;
  setHover(id: string | null): void;
  sit(id: string): void;
  stepSeat(dr: number, dn: number): void;
  view(mode: Mode): void;
  startCompare(): void;
  stopCompare(): void;
  setTaste(t: Taste): void;
  setParty(n: number): void;
  find(): void;
  go(step: Step): void;
  book(name: string, photo: string): void;
  cancel(code: string): void;
  openTicket(t: Ticket): void;
  say(note: string): void;
  flip(k: 'heat' | 'house' | 'sound' | 'mapOpen'): void;
}

const stored = load();
const linked = readHash();
const first = buildShowing(linked?.film ?? 'odyssey', linked?.day ?? DAYS[0].key, linked?.time ?? '20:00', 'balanced', stored.tickets);
const linkedSeats = (linked?.seats ?? []).filter((s) => first.hall.byId.has(s) && !first.taken.has(s));
let noteTimer = 0;

export const useStore = create<State>((set, get) => ({
  showing: first,
  selected: linkedSeats,
  focus: linkedSeats[0] ?? null,
  hover: null, mode: 'overview', seat: null, compare: null, comparing: false,
  taste: 'balanced', party: 2, options: [], optionAt: -1,
  mapOpen: false, heat: false, house: true, sound: false, step: 'pick', name: stored.name,
  tickets: stored.tickets, ticket: null, note: '', playing: false, online: false,

  trailer: (playing) => set((s) => ({ playing, ...(playing && s.mode === 'screen' ? { mode: 'overview' as Mode } : {}), ...(playing ? { comparing: false, compare: null } : {}) })),

  choose(film, day = get().showing.day.key, time = '') {
    const s = get();
    const showing = buildShowing(film, day, time, s.taste, s.tickets);
    const same = showing.hall === s.showing.hall;
    set({
      showing, playing: false, selected: [], focus: null, hover: null, options: [], optionAt: -1, compare: null, comparing: false,
      ...(same && s.mode !== 'seat' ? {} : { mode: 'overview' as Mode, seat: null }),
    });
  },
  toggle(id) {
    const { selected, showing, say } = get();
    if (showing.taken.has(id)) return say(`${id} is taken`);
    if (selected.includes(id)) return set({ selected: selected.filter((s) => s !== id), focus: id });
    if (selected.length >= MAX_SEATS) return say(`You can book up to ${MAX_SEATS} seats at once`);
    set({ selected: [...selected, id].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })), focus: id });
  },
  clear: () => set({ selected: [], options: [], optionAt: -1 }),
  setHover: (hover) => { if (hover !== get().hover) set({ hover }); },
  sit(id) {
    const s = get();
    if (!s.showing.hall.byId.has(id)) return;
    if (s.showing.taken.has(id)) return s.say(`${id} is taken, so you can't try it`);
    if (s.comparing) return id === s.seat ? s.say('Pick a different seat to compare') : set({ compare: id, focus: id });
    set({ mode: 'seat', seat: id, focus: id });
  },
  stepSeat(dr, dn) {
    const s = get();
    if (s.mode !== 'seat' || !s.seat || s.comparing) return;
    const { hall, taken } = s.showing;
    const cur = hall.byId.get(s.seat)!;
    let r = cur.row; let i = cur.idx;
    do { r += dr; i += dn; } while (hall.rows[r]?.[i] && taken.has(hall.rows[r][i].id));
    const next = hall.rows[r]?.[i];
    if (next) set({ seat: next.id, focus: next.id });
    else s.say('No free seat further that way');
  },
  view: (mode) => set((s) => ({ playing: s.playing && mode !== 'screen', mode, seat: null, compare: null, comparing: false })),
  startCompare: () => set({ playing: false, comparing: true, compare: null }),
  stopCompare: () => set({ comparing: false, compare: null }),
  setTaste(taste) {
    const { showing } = get();
    set({ taste, options: [], optionAt: -1, showing: { ...showing, scores: rescore(showing.views, taste) } });
  },
  setParty: (n) => set({ party: Math.min(MAX_SEATS, Math.max(1, n)), options: [], optionAt: -1 }),
  find() {
    const s = get();
    const options = s.options.length ? s.options : findTogether(s.showing.hall, s.showing.taken, s.showing.scores, s.party).slice(0, 5);
    if (!options.length) return s.say(`No ${s.party} free seats side by side. Try a smaller group or another time.`);
    const optionAt = (s.optionAt + 1) % options.length;
    const ids = options[optionAt].ids;
    set({ options, optionAt, selected: ids, focus: ids[Math.floor((ids.length - 1) / 2)] });
  },
  go: (step) => set({ step, playing: false }),
  book(name, photo) {
    const { showing, selected, tickets } = get();
    const ticket: Ticket = {
      code: `MX${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')}`,
      film: showing.film.id, day: showing.day.key, time: showing.time, hall: showing.hall.def.id,
      seats: selected, name, total: totalOf(showing, selected), photo,
    };
    const next = [ticket, ...tickets].slice(0, 12);
    save(next, name);
    set({
      tickets: next, ticket, name, step: 'ticket', selected: [], options: [], optionAt: -1,
      showing: buildShowing(showing.film.id, showing.day.key, showing.time, get().taste, next),
      mode: 'overview', seat: null, comparing: false, compare: null, focus: null,
    });
  },
  cancel(code) {
    const s = get();
    const next = s.tickets.filter((t) => t.code !== code);
    save(next, s.name);
    set({ tickets: next, showing: buildShowing(s.showing.film.id, s.showing.day.key, s.showing.time, s.taste, next) });
    s.say('Booking cancelled and seats released');
  },
  openTicket: (ticket) => set({ ticket, step: 'ticket' }),
  say(note) {
    clearTimeout(noteTimer);
    set({ note });
    noteTimer = window.setTimeout(() => set({ note: '' }), 3200);
  },
  flip: (k) => set((s) => ({ [k]: !s[k] }) as Partial<State>),
}));

export const totalOf = (sh: Showing, ids: string[]) =>
  ids.reduce((a, id) => a + PRICES[sh.hall.def.id][sh.hall.byId.get(id)!.tier], 0);

export const linkFor = (film: string, day: string, time: string, seats: string[]) =>
  [film, day, time.replace(':', ''), ...seats].join('-').toLowerCase();

useStore.subscribe((s, p) => {
  if (s.selected === p.selected && s.showing === p.showing) return;
  try { history.replaceState(null, '', `#${linkFor(s.showing.film.id, s.showing.day.key, s.showing.time, s.selected)}`); } catch { /* sandboxed */ }
});
