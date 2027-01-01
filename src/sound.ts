import type { FilmId } from './data';
import type { Hall, V3 } from './hall';

/** A small synthesised score played from three speakers behind the screen and two at the back, heard from your seat. */
const SCORE: Record<FilmId, { chords: number[][]; noise: number; cutoff: number; swell: number; wave: OscillatorType }> = {
  odyssey: { chords: [[110, 164.8, 220, 261.6], [98, 146.8, 196, 246.9], [87.3, 130.8, 174.6, 220]], noise: 0.5, cutoff: 480, swell: 0.16, wave: 'triangle' },
  dune: { chords: [[55, 82.4, 164.8, 246.9], [49, 73.4, 146.8, 233.1]], noise: 0.16, cutoff: 190, swell: 0.07, wave: 'sawtooth' },
  spiderman: { chords: [[146.8, 220, 293.7, 370], [130.8, 196, 261.6, 329.6], [123.5, 185, 246.9, 293.7]], noise: 0.14, cutoff: 900, swell: 0.4, wave: 'triangle' },
  doomsday: { chords: [[36.7, 73.4, 110, 174.6], [34.6, 69.3, 103.8, 164.8]], noise: 0.3, cutoff: 260, swell: 0.3, wave: 'sawtooth' },
};

export class Sound {
  private ctx?: AudioContext;
  private out?: GainNode;
  private pans: PannerNode[] = [];
  private stopFilm?: () => void;
  private key = '';

  private start() {
    const ctx = (this.ctx = new AudioContext());
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    const limit = ctx.createDynamicsCompressor();
    this.out.connect(limit).connect(ctx.destination);
    for (let i = 0; i < 5; i++) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 7; p.rolloffFactor = 0.9;
      p.connect(this.out);
      this.pans.push(p);
    }
  }
  set(on: boolean, film: FilmId, hall: Hall) {
    if (!on) {
      if (this.ctx && this.out) this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      return;
    }
    if (!this.ctx) this.start();
    const ctx = this.ctx!;
    void ctx.resume();
    this.out!.gain.setTargetAtTime(0.55, ctx.currentTime, 0.5);
    const { w, bottom, h } = hall.def.screen;
    const y = bottom + h * 0.5;
    const at: V3[] = [[-w * 0.42, y, 0], [0, y, 0], [w * 0.42, y, 0], [-hall.width / 2, hall.topY + 2.5, hall.back - 2], [hall.width / 2, hall.topY + 2.5, hall.back - 2]];
    at.forEach((p, i) => { this.pans[i].positionX.value = p[0]; this.pans[i].positionY.value = p[1]; this.pans[i].positionZ.value = p[2]; });
    const key = `${film}-${hall.def.id}`;
    if (key === this.key) return;
    this.key = key;
    this.stopFilm?.();
    this.stopFilm = this.play(film);
  }
  private play(film: FilmId) {
    const ctx = this.ctx!;
    const s = SCORE[film];
    const now = ctx.currentTime;
    const bus = this.pans.map((p, i) => { const g = ctx.createGain(); g.gain.value = i > 2 ? 0.35 : 1; g.connect(p); return g; });
    const nodes: AudioScheduledSourceNode[] = [];
    const oscs = s.chords[0].map((f, i) => {
      const o = ctx.createOscillator(); const lp = ctx.createBiquadFilter(); const g = ctx.createGain();
      o.type = s.wave; o.frequency.value = f; o.detune.value = (i % 2 ? 1 : -1) * 5;
      lp.type = 'lowpass'; lp.frequency.value = 700;
      g.gain.value = 0.13 / (1 + i * 0.25);
      o.connect(lp).connect(g).connect(bus[i % 3]);
      if (i === 3) g.connect(bus[3]);
      o.start(now); nodes.push(o);
      return o;
    });
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    bus.forEach((b, i) => {
      const n = ctx.createBufferSource(); const lp = ctx.createBiquadFilter(); const g = ctx.createGain(); const lfo = ctx.createOscillator(); const depth = ctx.createGain();
      n.buffer = buf; n.loop = true; n.loopStart = 0; n.loopEnd = 4;
      lp.type = 'lowpass'; lp.frequency.value = s.cutoff;
      g.gain.value = s.noise * 0.3; depth.gain.value = s.noise * 0.22;
      lfo.frequency.value = s.swell * (1 + i * 0.07);
      lfo.connect(depth).connect(g.gain);
      n.connect(lp).connect(g).connect(b);
      n.start(now, i * 0.7); lfo.start(now); nodes.push(n, lfo);
    });
    let step = 0;
    const timer = setInterval(() => {
      step = (step + 1) % s.chords.length;
      oscs.forEach((o, i) => o.frequency.setTargetAtTime(s.chords[step][i], ctx.currentTime, 0.5));
    }, 6500);
    return () => { clearInterval(timer); nodes.forEach((n) => n.stop()); bus.forEach((b) => b.disconnect()); };
  }
  listen(pos: V3, fwd: V3, up: V3) {
    const l = this.ctx?.listener;
    if (!l?.positionX) return;
    const t = this.ctx!.currentTime;
    const put = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.03);
    put(l.positionX, pos[0]); put(l.positionY, pos[1]); put(l.positionZ, pos[2]);
    put(l.forwardX, fwd[0]); put(l.forwardY, fwd[1]); put(l.forwardZ, fwd[2]);
    put(l.upX, up[0]); put(l.upY, up[1]); put(l.upZ, up[2]);
  }
}
export const sound = new Sound();
