export type HallId = 'grand' | 'scope' | 'studio';
export type Tier = 'value' | 'standard' | 'prime' | 'access';

export interface HallDef {
  id: HallId;
  name: string;
  format: string;
  screen: { w: number; h: number; bottom: number; curve: number };
  rows: number;
  blocks: number[]; // seats per block, split by aisles
  sideRows?: [number, number]; // rows that also have the outer blocks; all rows when left out
  pitch: number; // seat spacing in metres
  firstRow: number; // metres from screen to row A
  rowDepth: number;
  rowRise: number;
  radius: number; // curvature of row A; large means straight
}

export const HALLS: Record<HallId, HallDef> = {
  // Close to real giant-screen halls: 1.43:1, about 24 m wide, with steep rows.
  grand: {
    id: 'grand', name: 'IMAX', format: 'IMAX 1.43:1',
    screen: { w: 24.4, h: 17.06, bottom: 0.9, curve: 1.5 },
    rows: 13, blocks: [3, 24, 3], sideRows: [3, 10], pitch: 0.74, firstRow: 10.4, rowDepth: 1.22, rowRise: 0.58, radius: 400,
  },
  // A gentler slope, so the people in front really can block you.
  scope: {
    id: 'scope', name: 'Hall 2', format: 'Widescreen 2.39',
    screen: { w: 19, h: 7.95, bottom: 1.0, curve: 0.9 },
    rows: 11, blocks: [3, 18, 3], pitch: 0.76, firstRow: 8.8, rowDepth: 1.25, rowRise: 0.14, radius: 400,
  },
  studio: {
    id: 'studio', name: 'VIP lounge', format: 'Recliners, 1.85',
    screen: { w: 12, h: 6.49, bottom: 1.2, curve: 0.4 },
    rows: 7, blocks: [2, 8, 2], pitch: 1.0, firstRow: 6.4, rowDepth: 1.75, rowRise: 0.38, radius: 400,
  },
};

export type FilmId = 'odyssey' | 'doomsday' | 'dune' | 'spiderman';
export interface Film {
  id: FilmId; title: string; wdth: number; director: string; genre: string; mins: number; cert: string;
  shows: { time: string; hall: HallId }[];
  studio: string;
  /** Official trailers on the studio's own YouTube channel. The first one plays; the artwork of each is shown on the screen. */
  trailers: string[];
  /** Hall colours while this film is chosen: wall panels (dark, light, accent), main lamps, side lamps. */
  mood: { deep: string; mid: string; accent: string; key: string; fill: string };
}
/** Your own pictures: any image in src/pictures whose name starts with a film's id, such as dune-1.jpg. */
const own = import.meta.glob<string>('./pictures/*.{jpg,jpeg,png,webp}', { eager: true, query: '?url', import: 'default' });
const mine = (id: FilmId) => Object.keys(own).sort().filter((k) => k.startsWith(`./pictures/${id}`)).map((k) => own[k]);
/** Your pictures when there are any, otherwise the trailer artwork, loaded live from YouTube. */
export const artOf = (f: Film) => mine(f.id).length ? mine(f.id) : f.trailers.map((id) => `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`);

// Running times are the commonest US listings. Showtimes are samples. If the artwork can't load, films.ts draws a scene instead.
export const FILMS: Film[] = [
  { id: 'odyssey', title: 'The Odyssey', wdth: 90, director: 'Christopher Nolan', genre: 'Epic', mins: 172, cert: 'R',
    studio: 'Universal Pictures', trailers: ['f_bKjZeJBBI', 'Mzw2ttJD2qQ'],
    mood: { deep: '#121c36', mid: '#2f374d', accent: '#7d541c', key: '#ffb03a', fill: '#5a8dff' },
    shows: [{ time: '12:30', hall: 'grand' }, { time: '16:15', hall: 'scope' }, { time: '20:00', hall: 'grand' }] },
  { id: 'doomsday', title: 'Avengers: Doomsday', wdth: 90, director: 'Anthony and Joe Russo', genre: 'Action', mins: 150, cert: 'PG-13',
    studio: 'Marvel Studios', trailers: ['Wb8Tq_HD4E8'],
    mood: { deep: '#041c1b', mid: '#0e3a36', accent: '#1a7546', key: '#3df08a', fill: '#1fb5a0' },
    shows: [{ time: '13:00', hall: 'grand' }, { time: '17:30', hall: 'studio' }, { time: '21:00', hall: 'grand' }] },
  { id: 'dune', title: 'Dune: Part Three', wdth: 100, director: 'Denis Villeneuve', genre: 'Science fiction', mins: 150, cert: 'PG-13',
    studio: 'Warner Bros.', trailers: ['uJqaGLmZpGo', 'NdvqHc56lE0'],
    mood: { deep: '#20160f', mid: '#453322', accent: '#94601c', key: '#ffa23c', fill: '#ffc48a' },
    shows: [{ time: '11:45', hall: 'grand' }, { time: '15:30', hall: 'scope' }, { time: '19:15', hall: 'grand' }] },
  { id: 'spiderman', title: 'Spider-Man: Brand New Day', wdth: 80, director: 'Destin Daniel Cretton', genre: 'Action', mins: 150, cert: 'PG-13',
    studio: 'Sony Pictures', trailers: ['62bIsvRcPv0', 'P3uI5sLosKU'],
    mood: { deep: '#0d1638', mid: '#1c2d5e', accent: '#7f1a24', key: '#ff5548', fill: '#3f6dff' },
    shows: [{ time: '14:20', hall: 'grand' }, { time: '18:00', hall: 'scope' }, { time: '21:40', hall: 'grand' }] },
];
/** Title for a saved ticket, whose film may have left the programme. */
export const titleOf = (id: string) => FILMS.find((f) => f.id === id)?.title ?? 'Past film';

export const PRICES: Record<HallId, Record<Tier, number>> = {
  grand: { value: 18, standard: 23, prime: 28, access: 18 },
  scope: { value: 11, standard: 14, prime: 18, access: 11 },
  studio: { value: 16, standard: 19, prime: 24, access: 16 },
};
export const TIER_NAME: Record<Tier, string> = { value: 'Value', standard: 'Standard', prime: 'Prime', access: 'Wheelchair space' };
export const MAX_SEATS = 8;
export const money = (n: number) => `$${n}`;

const pad = (n: number) => String(n).padStart(2, '0');
export interface Day { key: string; short: string; num: string; long: string }
export function makeDay(d: Date): Day {
  return {
    key: `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`,
    short: d.toLocaleDateString('en-GB', { weekday: 'short' }),
    num: String(d.getDate()),
    long: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
  };
}
export const DAYS: Day[] = Array.from({ length: 7 }, (_, i) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + i);
  return makeDay(d);
});
