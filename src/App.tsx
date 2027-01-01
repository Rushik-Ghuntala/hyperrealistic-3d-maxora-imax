import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { DAYS, FILMS, HALLS, PRICES, TIER_NAME, makeDay, money, titleOf, type FilmId } from './data';
import Scene, { photoFrom } from './Scene';
import SeatMap, { MiniMap } from './SeatMap';
import { verdict, type Taste } from './seatview';
import { linkFor, totalOf, useStore, type Mode, type Ticket } from './store';
import { drawTicket, ticketText } from './ticket';

const framed = (() => { try { return window.self !== window.top; } catch { return true; } })();
const touch = matchMedia('(pointer: coarse)').matches;
const count = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const pct = (n: number) => (n === 0 ? 'None' : n < 0.01 ? 'Under 1%' : `${Math.round(n * 100)}%`);

/** What the seat is like, in plain measures. */
function Readout({ id, compact }: { id: string; compact?: boolean }) {
  const { hall, views, scores, taken } = useStore((s) => s.showing);
  const seat = hall.byId.get(id);
  if (!seat) return null;
  const v = views.get(id)!;
  const sc = scores.get(id)!;
  return (
    <div className="readout">
      <p className="readout-top"><strong>{id}</strong><span>{taken.has(id) ? 'Taken' : `${TIER_NAME[seat.tier]}, ${money(PRICES[hall.def.id][seat.tier])}`}</span><b title="View score out of 100, for the taste you chose">{sc}</b></p>
      {!compact && (
        <dl>
          <div><dt>{verdict(sc)} view</dt><dd><i style={{ width: `${sc}%` }} /></dd></div>
          <div><dt>Picture width</dt><dd>{Math.round(v.fills)}° of your view</dd></div>
          <div><dt>Top of picture</dt><dd>{Math.round(v.lookUp)}° up</dd></div>
          <div><dt>Off centre</dt><dd>{Math.round(v.offAxis)}°</dd></div>
          <div><dt>Blocked by heads</dt><dd>{pct(v.hidden)}</dd></div>
          <div><dt>To the screen</dt><dd>{v.distance.toFixed(1)} m</dd></div>
        </dl>
      )}
    </div>
  );
}

const TASTES: [Taste, string][] = [['immersive', 'Immersive'], ['balanced', 'Balanced'], ['relaxed', 'Relaxed']];
const VIEWS: [Mode, string][] = [['overview', 'Overview'], ['screen', 'Screen to hall'], ['balcony', 'VIP balcony']];

function Top() {
  const s = useStore();
  const { film, day, time, hall, taken } = s.showing;
  return (
    <>
      <header>
        <h1><span style={{ fontStretch: '150%' }}>MAXORA</span>{' '}<small>IMAX</small></h1>
        <div className="top-right">
          <button aria-pressed={!s.house} onClick={() => s.flip('house')}>Lights {s.house ? 'on' : 'off'}</button>
          <button aria-pressed={s.sound} onClick={() => s.flip('sound')}>Sound {s.sound ? 'on' : 'off'}</button>
          {s.tickets.length > 0 && <button onClick={() => s.go('wallet')}>{count(s.tickets.length, 'ticket')}</button>}
          <span className="free">{hall.seats.length - taken.size}/{hall.seats.length} seats available</span>
        </div>
      </header>
      <div className="strip">
        <div className="film">
          <i style={{ backgroundImage: `var(--still-${film.id})` }} />
          <label>
            <select id="film" aria-label="Film" value={film.id} onChange={(e) => s.choose(e.target.value as FilmId)}>
              {FILMS.map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
            </select>
            <small>{film.director} • {hall.def.format}</small>
          </label>
        </div>
        <div className="when">
          <div className="days" role="group" aria-label="Day">
            {DAYS.map((d) => <button key={d.key} aria-pressed={d.key === day.key} aria-label={d.long} onClick={() => s.choose(film.id, d.key, time)}><b>{d.num.padStart(2, '0')}</b><small>{d.short.toUpperCase()}</small></button>)}
          </div>
          <div className="times" role="group" aria-label="Time">
            {film.shows.map((w) => <button key={w.time} aria-pressed={w.time === time} title={HALLS[w.hall].name} onClick={() => s.choose(film.id, day.key, w.time)}>{w.time}{w.hall === 'grand' && <em>IMAX</em>}</button>)}
          </div>
        </div>
        <div className="reel">
          {s.online
            ? <button aria-pressed={s.playing} onClick={() => s.trailer(!s.playing)}>{s.playing ? 'Stop trailer' : 'Play trailer'}</button>
            : <a href={`https://www.youtube.com/watch?v=${film.trailers[0]}`} target="_blank" rel="noreferrer">Watch trailer</a>}
          <small>{film.studio}</small>
        </div>
        <nav aria-label="Viewpoint">
          {VIEWS.map(([m, label]) => <button key={m} aria-pressed={s.mode === m} onClick={() => s.view(m)}>{label}</button>)}
          {s.focus && !s.showing.taken.has(s.focus) && <button aria-pressed={s.mode === 'seat'} onClick={() => s.sit(s.seat ?? s.focus!)}>Seat {s.seat ?? s.focus}</button>}
        </nav>
      </div>
    </>
  );
}

function MapPanel() {
  const s = useStore();
  if (!s.mapOpen)
    return (
      <button className="mini" onClick={() => s.flip('mapOpen')} aria-label="Open the large seat map">
        <span><b>{s.showing.hall.def.id === 'grand' ? 'IMAX SCREEN' : 'SCREEN'}</b><em>Expand</em></span>
        <MiniMap />
      </button>
    );
  return (
    <section className="panel" aria-label="Seat map">
      <div className="panel-head">
        <div><h2>Auditorium seat map</h2><p>Click a seat to select it. Double-click for its 3D view.</p></div>
        <button onClick={() => s.flip('mapOpen')}>Minimize</button>
      </div>
      <SeatMap />
      <div className="finder">
        <div className="party" role="group" aria-label="Group size">
          <button aria-label="Fewer people" disabled={s.party < 2} onClick={() => s.setParty(s.party - 1)}>−</button>
          <output>{s.party}</output>
          <button aria-label="More people" disabled={s.party > 7} onClick={() => s.setParty(s.party + 1)}>+</button>
        </div>
        <div className="seg" role="group" aria-label="How close you like to sit">
          {TASTES.map(([t, label]) => <button key={t} aria-pressed={s.taste === t} onClick={() => s.setTaste(t)}>{label}</button>)}
        </div>
        <button aria-pressed={s.heat} onClick={() => s.flip('heat')}>View quality</button>
        <button className="solid" onClick={s.find}>{s.options.length ? `Next option (${s.optionAt + 1}/${s.options.length})` : 'Find best seats'}</button>
      </div>
    </section>
  );
}

function Stage() {
  const s = useStore();
  const { scores } = s.showing;
  const peek = s.comparing || s.step !== 'pick' ? null : s.hover ?? (s.mode === 'seat' ? null : s.selected.includes(s.focus ?? '') ? s.focus : null);
  const showPeek = peek && peek !== s.seat ? peek : null;
  const split = s.comparing && s.compare && s.seat;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const st = useStore.getState();
      if (e.key === 'Escape') {
        if (st.step !== 'pick') st.go('pick');
        else if (st.comparing) st.stopCompare();
        else if (st.mode !== 'overview') st.view('overview');
      }
      if ((e.target as HTMLElement).closest('input, select, [role=checkbox]')) return;
      const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
      if (d && st.step === 'pick' && st.mode === 'seat' && !st.comparing) { e.preventDefault(); st.stepSeat(d[0], d[1]); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const mine = (id: string) => s.selected.includes(id);
  return (
    <section className={`stage${split ? ' split' : ''}${s.mapOpen ? ' mapped' : ''}`} aria-label="Auditorium">
      <Scene />
      {s.playing && (
        <div id="trailer">
          <iframe key={s.showing.film.id} title={`${s.showing.film.title}, official trailer`} allow="autoplay; encrypted-media; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
            src={`https://www.youtube-nocookie.com/embed/${s.showing.film.trailers[0]}?autoplay=1&rel=0&playsinline=1`} />
        </div>
      )}
      <p className="opening">Opening the auditorium…</p>
      {!split && <MapPanel />}

      {showPeek && (
        <div className="peek">
          <div id="hole" data-seat={showPeek} />
          <div className="peek-foot">
            <Readout id={showPeek} compact />
            {!s.showing.taken.has(showPeek) && <button onClick={() => s.sit(showPeek)}>Sit here</button>}
          </div>
        </div>
      )}
      {s.heat && s.mode !== 'seat' && <div className="scale"><span>Weaker view</span><i /><span>Better view</span></div>}

      {split && [s.seat!, s.compare!].map((id, i) => (
        <div className={`half half-${i}`} key={i}>
          <Readout id={id} />
          <p className="half-note">{(scores.get(id) ?? 0) >= Math.max(scores.get(s.seat!)!, scores.get(s.compare!)!) ? 'Better view for your taste' : 'Weaker view for your taste'}</p>
          <button className="solid" onClick={() => s.toggle(id)}>{mine(id) ? `Remove ${id}` : `Select ${id}`}</button>
        </div>
      ))}
      {split && <button className="close-split" onClick={s.stopCompare}>Close comparison</button>}

      {s.mode === 'seat' && s.seat && !split && (
        <div className="here">
          <Readout id={s.seat} />
          <div className="row">
            <button className="solid" onClick={() => s.toggle(s.seat!)}>{mine(s.seat) ? 'Remove' : 'Select'}</button>
            <button aria-pressed={s.comparing} onClick={() => { if (s.comparing) s.stopCompare(); else { s.startCompare(); if (!s.mapOpen) s.flip('mapOpen'); } }}>{s.comparing ? 'Cancel' : 'Compare'}</button>
          </div>
          {s.comparing && <p className="hint">Now pick a second seat on the map.</p>}
        </div>
      )}
      {s.mode === 'seat' && !s.comparing && (
        <div className="pad" role="group" aria-label="Move to the next free seat">
          <button aria-label="Row in front" onClick={() => s.stepSeat(-1, 0)}>↑</button>
          <button aria-label="Seat to the left" onClick={() => s.stepSeat(0, -1)}>←</button>
          <button aria-label="Row behind" onClick={() => s.stepSeat(1, 0)}>↓</button>
          <button aria-label="Seat to the right" onClick={() => s.stepSeat(0, 1)}>→</button>
        </div>
      )}
      <p className="toast" role="status">{s.note}</p>
    </section>
  );
}

function Bottom() {
  const s = useStore();
  const n = s.selected.length;
  return (
    <footer>
      <p className="key"><span className="k-free">Available</span><span className="k-mine">Selected</span><span className="k-gone">Booked</span></p>
      <p className="hint">{n ? <><b>{s.selected.join(', ')}</b> <button className="link" onClick={s.clear}>Clear</button></> : touch ? 'Tap a seat to choose it and see its view' : 'Click seats in 3D or open the seat map • Double-click a seat for its view'}</p>
      <div className="buy">
        <p><small>Subtotal</small><b>{money(totalOf(s.showing, s.selected))}</b></p>
        <button className="solid" disabled={!n} onClick={() => s.go('pay')}>Buy {n > 1 ? 'tickets' : 'ticket'}</button>
      </div>
    </footer>
  );
}

function Pay() {
  const s = useStore();
  const [name, setName] = useState(s.name);
  const [busy, setBusy] = useState(false);
  const { showing, selected } = s;
  const best = [...selected].sort((a, b) => showing.scores.get(b)! - showing.scores.get(a)!)[0];
  return (
    <form className="pay" onSubmit={async (e) => {
      e.preventDefault();
      if (!name.trim() || busy) return;
      setBusy(true);
      s.book(name.trim(), await photoFrom(best));
    }}>
      <button type="button" className="back" onClick={() => s.go('pick')}>Back to seats</button>
      <h2>{showing.film.title}</h2>
      <p className="meta">{showing.day.long} at {showing.time}, {showing.hall.def.name}</p>
      <ul className="lines">
        {selected.map((id) => {
          const t = showing.hall.byId.get(id)!.tier;
          return <li key={id}><b>{id}</b><span>{TIER_NAME[t]}, view {showing.scores.get(id)}</span><span>{money(PRICES[showing.hall.def.id][t])}</span></li>;
        })}
        <li className="sum"><b>Total</b><span /><span>{money(totalOf(showing, selected))}</span></li>
      </ul>
      <label htmlFor="name">Name on the ticket</label>
      <input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={40} required />
      <p className="fine">Demo checkout. Nothing is charged, and your booking is kept only in this browser.</p>
      <button className="solid go" disabled={!name.trim() || busy}>{busy ? 'Taking the photo from your seat…' : 'Book these seats'}</button>
    </form>
  );
}

function TicketView({ t }: { t: Ticket }) {
  const s = useStore();
  const [src, setSrc] = useState('');
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => { let on = true; setSrc(''); void drawTicket(t).then((u) => on && setSrc(u)); return () => { on = false; }; }, [t]);
  const tilt = (e: PointerEvent) => {
    const r = card.current!.getBoundingClientRect();
    card.current!.style.setProperty('--x', String((e.clientX - r.left) / r.width - 0.5));
    card.current!.style.setProperty('--y', String((e.clientY - r.top) / r.height - 0.5));
  };
  const copy = async () => {
    const url = `${location.href.split('#')[0]}#${linkFor(t.film, t.day, t.time, [])}`;
    try { await navigator.clipboard.writeText(framed ? ticketText(t) : `${ticketText(t)} Pick a seat near us: ${url}`); s.say('Copied'); } catch { s.say('Copying is blocked in this browser'); }
  };
  return (
    <div className="ticket">
      <div className="card" ref={card} onPointerMove={tilt} onPointerLeave={() => { card.current!.style.setProperty('--x', '0'); card.current!.style.setProperty('--y', '0'); }}>
        {src ? <img src={src} alt={`Ticket. ${ticketText(t)}`} /> : <div className="blank" />}
      </div>
      <div className="row">
        {!framed && <a className="solid" href={src || undefined} download={`maxora-imax-${t.code}.png`}>Save ticket</a>}
        <button onClick={copy}>{framed ? 'Copy details' : 'Copy for a friend'}</button>
      </div>
      <button className="back" onClick={() => s.go('pick')}>Book more seats</button>
    </div>
  );
}

function Wallet() {
  const s = useStore();
  return (
    <div className="wallet">
      <button className="back" onClick={() => s.go('pick')}>Back to seats</button>
      <h2>Your tickets</h2>
      {!s.tickets.length && <p className="meta">Nothing booked yet. Your tickets will appear here, each with the view from your seat.</p>}
      <ul>
        {s.tickets.map((t) => (
          <li key={t.code}>
            <button className="stub" onClick={() => s.openTicket(t)}>
              {t.photo && <img src={t.photo} alt="" />}
              <b>{titleOf(t.film)}</b>
              <span>{makeDay(new Date(+t.day.slice(0, 4), +t.day.slice(4, 6) - 1, +t.day.slice(6, 8), 12)).long}, {t.time}<br />{t.seats.join(' ')}</span>
            </button>
            <button className="drop" onClick={() => s.cancel(t.code)}>Cancel booking</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function App() {
  const s = useStore();
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => { if (s.step !== 'pick') sheet.current?.focus(); }, [s.step]);
  return (
    <main style={{ '--mood': s.showing.film.mood.key } as CSSProperties}>
      <Stage />
      <Top />
      <Bottom />
      {s.step !== 'pick' && (
        <div className="veil" onClick={(e) => e.target === e.currentTarget && s.go('pick')}>
          <div className={`sheet ${s.step}`} role="dialog" aria-modal="true" aria-label={{ pay: 'Checkout', ticket: 'Your ticket', wallet: 'Your tickets' }[s.step]} tabIndex={-1} ref={sheet}>
            {s.step === 'pay' && <Pay />}
            {s.step === 'ticket' && s.ticket && <TicketView t={s.ticket} />}
            {s.step === 'wallet' && <Wallet />}
          </div>
        </div>
      )}
    </main>
  );
}
