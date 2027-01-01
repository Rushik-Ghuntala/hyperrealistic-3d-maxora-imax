import QRCode from 'qrcode';
import { FILMS, HALLS, makeDay, money, titleOf } from './data';
import { stretch } from './films';
import type { Ticket } from './store';

const W = 900;
const H = 1400;
const TEAR = 1040;

const image = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = () => ok(null);
  i.src = src;
});
const dayOf = (k: string) => makeDay(new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), 12)).long;

export const ticketText = (t: Ticket) =>
  `${titleOf(t.film)}, ${dayOf(t.day)} at ${t.time}, ${HALLS[t.hall].name}, seats ${t.seats.join(' ')}. Code ${t.code}.`;

/** Draws the ticket, with the photo taken from the booked seat, to a PNG. */
export async function drawTicket(t: Ticket): Promise<string> {
  const film = FILMS.find((f) => f.id === t.film) ?? { title: titleOf(t.film), wdth: 100 };
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  await Promise.all([document.fonts.load('800 60px "Anybody Variable"'), document.fonts.load('600 30px "Sora Variable"')]).catch(() => {});

  g.beginPath();
  g.roundRect(0, 0, W, H, 34);
  for (const x of [0, W]) { g.moveTo(x + 30, TEAR); g.arc(x, TEAR, 30, 0, Math.PI * 2, true); }
  g.clip();
  g.fillStyle = '#0b1020';
  g.fillRect(0, 0, W, H);

  g.strokeStyle = '#1fb6d4'; g.lineWidth = 6;
  const photo = t.photo ? await image(t.photo) : null;
  g.fillStyle = '#04060b';
  g.fillRect(0, 0, W, 506);
  if (photo) g.drawImage(photo, 0, 0, W, 506);

  const shade = g.createLinearGradient(0, 0, 0, 120);
  shade.addColorStop(0, '#04060be6'); shade.addColorStop(1, '#04060b00');
  g.fillStyle = shade; g.fillRect(0, 0, W, 120);

  const ink = '#f2f7ff';
  const text = (s: string, x: number, y: number, font: string, color = ink, align: CanvasTextAlign = 'left') => {
    g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y);
  };
  const body = (px: number, w = 500) => `${w} ${px}px "Sora Variable", sans-serif`;

  text('MAXORA IMAX', 56, 62, '800 34px "Anybody Variable", sans-serif', '#27d9f5');

  let size = 92;
  if ('fontStretch' in g) g.fontStretch = stretch(film.wdth);
  do { g.font = `800 ${(size -= 4)}px "Anybody Variable", sans-serif`; } while (g.measureText(film.title).width > W - 112);
  text(film.title, 56, 626, g.font);
  if ('fontStretch' in g) g.fontStretch = 'normal';

  const pair = (label: string, value: string, x: number, y: number, px = 42) => {
    text(label, x, y, body(26), '#7fa0bd');
    text(value, x, y + 46, body(px, 600));
  };
  pair('Day', dayOf(t.day), 56, 704, 34);
  pair('Starts', t.time, 640, 704);
  pair('Where', HALLS[t.hall].name, 56, 822);
  pair('Paid', money(t.total), 640, 822);
  pair(t.seats.length > 1 ? 'Seats' : 'Seat', t.seats.join('  '), 56, 940, t.seats.length > 5 ? 36 : 42);

  g.setLineDash([4, 14]); g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = '#1fb6d4';
  g.beginPath(); g.moveTo(52, TEAR); g.lineTo(W - 52, TEAR); g.stroke();

  const qr = await image(await QRCode.toDataURL(ticketText(t), { margin: 2, width: 260, color: { dark: '#0b1020ff', light: '#ffffffff' } }));
  if (qr) g.drawImage(qr, W - 56 - 260, 1090, 260, 260);
  pair('Booked for', t.name.length > 20 ? `${t.name.slice(0, 19)}…` : t.name, 56, 1118);
  pair('Code', t.code, 56, 1238);
  text('Demo ticket. Photo: the view from your seat.', 56, 1350, body(20), '#7fa0bd');
  return c.toDataURL('image/png');
}
