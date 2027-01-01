import { useStore } from './store';

/**
 * A one-minute guided show that drives the real site: open the site with ?show and press Start.
 * It ends by playing the official trailer, live from YouTube, on the cinema screen.
 */
const $ = (s: string) => document.querySelector<HTMLElement>(s);
const withText = (sel: string, t: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((b) => b.textContent?.includes(t)) ?? null;
const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const between = (t: number, a: number, b: number, f = 0.35) => Math.min(ease((t - a) / f), ease((b - t) / f));
const fill = (el: HTMLInputElement | HTMLSelectElement, v: string, type: string) => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, v);
  el.dispatchEvent(new Event(type, { bubbles: true }));
};
const film = (id: string): [() => HTMLElement | null, () => void] => [() => $('#film'), () => fill($('#film') as HTMLSelectElement, id, 'change')];

/** When, what to point at, and what happens there if it isn't a plain click. */
const CLICKS: [number, () => HTMLElement | null, (() => void)?][] = [
  [8, ...film('doomsday')],
  [12, ...film('spiderman')],
  [16, ...film('dune')],
  [20, ...film('odyssey')],
  [21.8, () => withText('nav button', 'Screen to hall')],
  [28, () => withText('nav button', 'VIP balcony')],
  [34, () => $('.mini')],
  [35.4, () => withText('.finder button', 'View quality')],
  [37.2, () => withText('.finder button', 'Find best seats')],
  [39, () => withText('.panel-head button', 'Minimize')],
  [40.2, () => withText('.peek button', 'Sit here')],
  [47.2, () => $('.pad [aria-label="Row in front"]')],
  [48.4, () => $('.pad [aria-label="Row in front"]')],
  [50.4, () => $('footer .buy button')],
  [53.6, () => $('.sheet .go')],
];
/** Hand drags on the hall: start, end, pixels across, pixels down. */
const DRAGS: [number, number, number, number][] = [
  [0.5, 2.7, 250, 0], [2.9, 5.6, -430, 20], [8.9, 11, 180, -20], [12.9, 15, 190, 20], [16.9, 19, -190, -20],
  [23.6, 25.5, 170, 90], [25.7, 27.4, -300, -40], [29.9, 31.5, -240, 30], [31.7, 33.2, 330, -40],
  [42, 43.9, 300, 70], [44.1, 46.4, -300, -70],
];
/** Scroll-wheel zooms: start, end, amount. */
const ZOOMS: [number, number, number][] = [[5.7, 6.6, -330], [6.7, 7.5, 330]];
const CAPTIONS: [number, number, string][] = [
  [0.3, 5.5, 'Drag to look around the hall in 3D'],
  [5.7, 7.6, 'Zoom in and out'],
  [8.3, 20.8, 'Every movie changes the light of the whole hall'],
  [23.2, 27.5, 'The view from the screen'],
  [29.6, 33.3, 'The view from the VIP balcony'],
  [34.6, 36.8, 'See which seats have the best view'],
  [37.5, 39.6, 'Or let it find the best seats together'],
  [41.8, 46.6, 'Sit in your seat and look around'],
  [47.2, 49.9, 'Try the rows in front'],
  [51, 53.5, 'Book in seconds'],
  [55, 59.2, 'Your ticket shows the view from your seat'],
];
export const LENGTH = 60;

const CSS = `
#show{position:fixed;inset:0;z-index:99;pointer-events:none;color:#fff;font-family:"Sora Variable",sans-serif}
#show>*{position:absolute}
#show-cap{left:50%;bottom:74px;translate:-50% 0;white-space:nowrap;font-weight:600;font-size:clamp(15px,1.9vw,26px);padding:.5em 1em;background:#05070fdd;border-radius:3px;box-shadow:0 0 0 1px #ffffff26}
#show-cap.side{left:4vw;bottom:auto;top:40%;translate:0 0;width:23vw;white-space:normal;font-size:clamp(15px,2.4vw,34px);line-height:1.25;background:none;box-shadow:none;padding:0;text-shadow:0 2px 18px #000}
#show svg{left:0;top:0;width:28px;height:28px;filter:drop-shadow(0 2px 4px #000a)}
#show #show-hand{width:58px;height:58px;margin:-26px 0 0 -29px}
#show-ring{width:46px;height:46px;margin:-23px;border-radius:50%;border:2.5px solid #00d2f0}
#show-black{inset:0;background:#05070f}
#show-start{inset:0;pointer-events:auto;display:grid;place-content:center;justify-items:center;gap:18px;background:#05070fb8;text-align:center}
#show-start button{font:700 22px "Sora Variable",sans-serif;color:#05070f;background:#00d2f0;border:0;border-radius:3px;padding:18px 40px;cursor:pointer}
#show-start p{margin:0;font-size:16px}`;

export function mount() {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const box = document.createElement('div'); box.id = 'show';
  box.innerHTML = `<div id="show-cap"></div><div id="show-ring"></div>
<svg id="show-hand" viewBox="0 0 24 24"><path d="M7 11.500V6.200a1.300 1.300 0 0 1 2.600 0V5a1.300 1.300 0 0 1 2.600 0v.6a1.300 1.300 0 0 1 2.600 0v1a1.300 1.300 0 0 1 2.600 0V14c0 4-2.300 6.500-5.700 6.500-3 0-4.600-1.400-5.900-3.900L4 13.200c-.6-1.300 1-2.200 1.900-1.200z" fill="#fff" stroke="#05070f" stroke-width="1.100" stroke-linejoin="round"/></svg>
<svg id="show-cur" viewBox="0 0 24 24"><path d="M4 2l15 11.500-7 .8 4 7-3 1.600-4-7.200-5 4.800z" fill="#fff" stroke="#05070f" stroke-width="1.400"/></svg>
<div id="show-black"></div>`;
  document.body.append(box);
  const [cap, ring, hand, cur, black] = ['#show-cap', '#show-ring', '#show-hand', '#show-cur', '#show-black'].map((s) => $(s)!);

  const kept = { raw: localStorage.getItem('maxora-imax.v1'), tickets: useStore.getState().tickets, name: useStore.getState().name };
  let at: [number, number] = [innerWidth * 0.7, innerHeight * 0.5];
  let from = at, clicked = -9, n = 0, d = 0, held = false, tidy = false;
  const wheel = ZOOMS.map(() => 0);
  const missed: number[] = [];

  const step = (t: number) => {
    const next = CLICKS[n];
    if (next && t >= next[0] - 1) {
      const el = next[1]();
      if (el) {
        const r = el.getBoundingClientRect(), k = ease((t - next[0] + 1) / 0.9);
        at = [from[0] + (r.x + Math.min(r.width * 0.6, 170) - from[0]) * k, from[1] + (r.y + r.height * 0.55 - from[1]) * k];
      }
      if (t >= next[0]) {
        if (!el) missed.push(next[0]); else if (next[2]) next[2](); else el.click();
        n++; from = at; clicked = t;
      }
    }

    const canvas = $('.stage canvas')!;
    const cx = innerWidth / 2, cy = innerHeight * 0.47;
    const drag = DRAGS[d];
    if (drag) {
      const [a, b, dx, dy] = drag;
      const k = ease((t - a) / (b - a));
      const x = cx + dx * (k - 0.5), y = cy + dy * (k - 0.5);
      const fire = (type: string, buttons: number) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 77, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, button: type === 'pointermove' ? -1 : 0, buttons }));
      if (t >= a && !held) { held = true; fire('pointerdown', 1); }
      if (held) fire('pointermove', 1);
      hand.style.transform = `translate(${x}px,${y}px) scale(${held ? 0.9 : 1})`;
      if (held && t >= b) { held = false; fire('pointerup', 0); d++; }
    }
    hand.style.opacity = String(Math.max(0, ...DRAGS.map(([a, b]) => between(t, a - 0.25, b + 0.25, 0.25))));
    ZOOMS.forEach(([a, b, amount], i) => {
      const want = amount * ease((t - a) / (b - a));
      if (want !== wheel[i]) { canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: want - wheel[i], bubbles: true, cancelable: true })); wheel[i] = want; }
    });

    const name = $('.pay input') as HTMLInputElement | null;
    if (name && t > 51 && t < 53.6) { const v = 'Maxora Guest'.slice(0, Math.floor((t - 51) * 7)); if (name.value !== v) fill(name, v, 'input'); }
    const card = $('.ticket .card');
    if (card && t > 55) { card.style.setProperty('--x', String(Math.sin((t - 55) * 1.7) * 0.5)); card.style.setProperty('--y', String(Math.sin((t - 55) * 1.1) * 0.35)); }

    // The show's booking is only for show: leave the visitor's own tickets and name as they were.
    if (!tidy && useStore.getState().step === 'ticket') {
      tidy = true;
      if (kept.raw === null) localStorage.removeItem('maxora-imax.v1'); else localStorage.setItem('maxora-imax.v1', kept.raw);
      useStore.setState({ tickets: kept.tickets, name: kept.name, heat: false });
    }

    const c = CAPTIONS.find(([a, b]) => t >= a && t <= b);
    cap.style.opacity = String(c ? between(t, c[0], c[1]) : 0);
    if (c) { cap.textContent = c[2]; cap.className = c[0] > 50 ? 'side' : ''; }
    cur.style.transform = `translate(${at[0] - 4}px,${at[1] - 2}px)`;
    cur.style.opacity = CLICKS.some(([a]) => t > a - 1 && t < a + 0.6) ? '1' : '0';
    const r = t - clicked;
    ring.style.transform = `translate(${at[0]}px,${at[1]}px) scale(${0.3 + r * 1.8})`;
    ring.style.opacity = String(r >= 0 && r < 0.45 ? 1 - r / 0.45 : 0);
    black.style.opacity = String(Math.max(1 - ease(t / 0.5), ease((t - LENGTH + 0.8) / 0.7)));
    return missed;
  };

  const live = () => {
    let t0 = 0, on = true;
    const stop = () => { on = false; box.remove(); style.remove(); removeEventListener('keydown', quit, true); document.removeEventListener('fullscreenchange', shrunk); };
    // Stray clicks don't interrupt the show. Esc does, and so does leaving full screen.
    const quit = (e: KeyboardEvent) => { if (e.key === 'Escape') stop(); };
    const shrunk = () => { if (!document.fullscreenElement) stop(); };
    box.style.pointerEvents = 'auto';
    const tick = (now: number) => {
      if (!on) return;
      t0 ||= now;
      const t = (now - t0) / 1000;
      step(Math.min(t, LENGTH));
      if (t < LENGTH) { requestAnimationFrame(tick); return; }
      stop();
      const s = useStore.getState();
      s.go('pick');
      if (s.online) s.trailer(true);
    };
    addEventListener('keydown', quit, true);
    document.addEventListener('fullscreenchange', shrunk);
    requestAnimationFrame(tick);
  };
  const offer = () => {
    black.style.opacity = '0';
    for (const e of [cap, ring, hand, cur]) e.style.opacity = '0';
    const start = document.createElement('div'); start.id = 'show-start';
    start.innerHTML = '<button>Start the show</button><p>It plays by itself for one minute, then the real trailer starts. Press Esc to stop.</p>';
    box.append(start);
    start.querySelector('button')!.onclick = () => {
      start.remove();
      document.documentElement.requestFullscreen?.().catch(() => {});
      live();
    };
  };
  return { step, offer };
}
