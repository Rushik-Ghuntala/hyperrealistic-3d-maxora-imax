import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AISLE, rowZ, type Hall } from './hall';

const tint = (g: THREE.BufferGeometry, hex: string) => {
  const flat = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex);
  const n = flat.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(a, 3));
  flat.deleteAttribute('uv');
  return flat;
};
const pad = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, hex = '#ffffff', tilt = 0, seg = 2) => {
  const g = new RoundedBoxGeometry(w, h, d, seg, r);
  if (tilt) g.rotateX(tilt);
  return tint(g.translate(x, y, z), hex);
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex = '#ffffff') =>
  tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);

/** Leather parts of a seat, facing the screen (-z). White takes the seat colour in full. */
export function leatherGeometry(recliner: boolean, fine: boolean) {
  const w = recliner ? 0.74 : 0.54;
  const s = fine ? 3 : 2;
  const parts = [
    // Seat: a main cushion with a rolled front edge and two bolsters
    pad(w * 0.74, 0.17, 0.5, 0.07, 0, 0.43, -0.03, '#ffffff', 0.07, s),
    pad(w, 0.13, 0.13, 0.06, 0, 0.425, -0.26, '#f0f0f0', 0, 2),
    ...[-1, 1].map((k) => pad(w * 0.17, 0.2, 0.5, 0.05, k * w * 0.42, 0.45, -0.02, '#dedede', 0.07, 1)),
    // Back: three stitched pads over a full shell
    pad(w * 0.72, 0.27, 0.12, 0.055, 0, 0.62, 0.2, '#ffffff', 0.15, 2),
    pad(w * 0.72, 0.27, 0.12, 0.055, 0, 0.87, 0.238, '#ffffff', 0.15, 2),
    ...[-1, 1].map((k) => pad(w * 0.17, 0.56, 0.17, 0.055, k * w * 0.42, 0.75, 0.21, '#dedede', 0.15, 1)),
    pad(w * 1.02, 0.66, 0.11, 0.05, 0, 0.74, 0.3, '#c9c9c9', 0.15, s),
    // Headrest: one fat pillow, the part you see most from behind
    pad(w * 1.04, 0.25, 0.21, 0.095, 0, 1.12, 0.315, '#ffffff', 0.1, s),
    // Armrest pads
    ...[-1, 1].map((k) => pad(0.095, 0.075, 0.44, 0.034, k * (w / 2 + 0.055), 0.645, 0.05, '#b8b8b8', 0, 2)),
  ];
  if (recliner) parts.push(pad(w * 0.94, 0.1, 0.44, 0.045, 0, 0.35, -0.48, '#f0f0f0', 0.32, 2));
  // The outer shell stays black on booked seats; the cushions and headrest turn red.
  const shell = parts.map((g, i) => new Float32Array(g.attributes.position.count).fill(i === 8 ? 1 : 0));
  parts.forEach((g, i) => g.setAttribute('shell', new THREE.BufferAttribute(shell[i], 1)));
  return mergeGeometries(parts)!;
}

/** Brushed metal: posts, feet and cup rings. */
export function metalGeometry(recliner: boolean) {
  const arm = (recliner ? 0.74 : 0.54) / 2 + 0.055;
  const parts: THREE.BufferGeometry[] = [box(arm * 1.7, 0.05, 0.2, 0, 0.3, 0.05, '#3a3d45')];
  for (const k of [-1, 1]) {
    parts.push(
      box(0.035, 0.6, 0.07, k * arm, 0.31, 0.12, '#565b66'),
      box(0.05, 0.022, 0.36, k * arm, 0.012, 0.08, '#4a4e58'),
      tint(new THREE.TorusGeometry(0.05, 0.011, 6, 18).rotateX(Math.PI / 2).translate(k * arm, 0.668, -0.215), '#e6ebf2'),
      tint(new THREE.CylinderGeometry(0.046, 0.04, 0.07, 14, 1, true).translate(k * arm, 0.632, -0.215), '#4a4e58'),
    );
  }
  return mergeGeometries(parts)!;
}

/** Small name tag on the front of the headrest. */
export const tagGeometry = () => new THREE.PlaneGeometry(0.2, 0.05).rotateY(Math.PI).rotateX(0.1).translate(0, 1.13, 0.2);

export function personGeometry() {
  const head = new THREE.SphereGeometry(0.105, 16, 14).scale(0.88, 1.18, 1).translate(0, 1.19, 0.05);
  const neck = new THREE.CylinderGeometry(0.05, 0.065, 0.14, 10).translate(0, 1.04, 0.08);
  const chest = new THREE.CapsuleGeometry(0.15, 0.3, 6, 14).scale(1.25, 1, 0.8).translate(0, 0.74, 0.1);
  const yoke = new THREE.CapsuleGeometry(0.085, 0.27, 6, 12).rotateZ(Math.PI / 2).translate(0, 0.92, 0.1);
  return mergeGeometries([head, neck, chest, yoke].map((g) => tint(g, '#ffffff')))!;
}

class Mesher {
  p: number[] = [];
  c: number[] = [];
  tri(a: number[], b: number[], c: number[], col?: THREE.Color) {
    this.p.push(...a, ...b, ...c);
    if (col) for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b);
  }
  quad(a: number[], b: number[], c: number[], d: number[], col?: THREE.Color) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /** `uv` metres per texture repeat; maps floors by x and z, risers by x and y. */
  build(uv = 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (uv) {
      const t: number[] = [];
      for (let i = 0; i < this.p.length; i += 3) t.push(this.p[i] / uv, (this.p[i + 2] + this.p[i + 1]) / uv);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
    }
    g.computeVertexNormals();
    return g;
  }
}

/** Stepped floor: one tread and one riser per row. */
export function floorGeometry(hall: Hall) {
  const q = new Mesher();
  const { def, width, back } = hall;
  const x0 = -width / 2;
  const x1 = width / 2;
  const front = (r: number) => (r >= def.rows ? back : rowZ(def, r, 0) - 0.66);
  q.quad([x0, 0, front(0)], [x1, 0, front(0)], [x1, 0, -1], [x0, 0, -1]);
  for (let r = 0; r < def.rows; r++) {
    const y = r * def.rowRise;
    q.quad([x0, y, front(r + 1)], [x1, y, front(r + 1)], [x1, y, front(r)], [x0, y, front(r)]);
    if (r) q.quad([x0, y, front(r)], [x1, y, front(r)], [x1, y - def.rowRise, front(r)], [x0, y - def.rowRise, front(r)]);
  }
  return q.build(3.2);
}

/** White light strips on the step noses, at the ends of each run of seats. */
export function stepLights(hall: Hall) {
  const parts: THREE.BufferGeometry[] = [];
  const { def } = hall;
  for (let r = 1; r < def.rows; r++) {
    const row = hall.rows[r];
    const ends = new Set<number>();
    row.forEach((s, i) => {
      if (row[i - 1]?.block !== s.block) ends.add(s.pos[0] - def.pitch / 2 - 0.42);
      if (row[i + 1]?.block !== s.block) ends.add(s.pos[0] + def.pitch / 2 + 0.42);
    });
    for (const x of ends) parts.push(new THREE.BoxGeometry(AISLE * 0.42, 0.022, 0.03).translate(x, r * def.rowRise - 0.02, rowZ(def, r, 0) - 0.665));
  }
  return mergeGeometries(parts)!;
}

function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sculpted walls of hexagonal blocks. Each rises to an off-centre peak, with a three-way light line
 * running down its ridges and twelve flat facets that each catch the light differently.
 */
export function facetWalls(hall: Hall) {
  const faces = new Mesher();
  const lines: THREE.BufferGeometry[] = [];
  const { width, height, back, def } = hall;
  const R = def.id === 'studio' ? 1.15 : 1.5;
  const dx = Math.sqrt(3) * R;
  const dy = 1.5 * R;
  // Not real colours: red says how light a panel is, green marks an accent panel. The film's mood paints them in Scene.tsx.
  const shades = [0.75, 0.4, 0.2, 1, 0.05, 0.85].map((l) => new THREE.Color(l, 0, 0));
  const bronze = new THREE.Color(0, 1, 0);
  const Y = new THREE.Vector3(0, 1, 0);

  for (const side of [-1, 1]) {
    const rand = dice(7);
    const at = (u: number, v: number, d: number) => [side * (width / 2 - 0.04 - d), v, u];
    for (let j = 0; j * dy < height + R; j++) {
      for (let i = 0; i * dx < back + R; i++) {
        const cu = 2.9 + i * dx + (j % 2 ? dx / 2 : 0);
        const cv = height - 0.5 - j * dy;
        const floor = Math.max(0, Math.min(def.rows - 1, (cu - def.firstRow) / def.rowDepth)) * def.rowRise;
        if (cv < floor + R * 0.95 + 0.7 || cu > back - R * 0.6) { rand(); continue; }
        // Doors stand beside the screen, so leave that corner clear.
        if (cu < 5 && cv < 4.4) continue;
        const k = 0.965 * R;
        const corner = (n: number, d: number) => { const a = (Math.PI / 6) + (n * Math.PI) / 3; return [cu + Math.cos(a) * k, cv + Math.sin(a) * k, d]; };
        const peak = [cu + (rand() - 0.5) * 0.3 * R, cv + (rand() - 0.5) * 0.24 * R, 0.56 + rand() * 0.2];
        const P = (v: number[]) => at(v[0], v[1], v[2]);
        for (const n of [0, 2, 4]) { // corners on the light lines: upper right, upper left, bottom
          const a = corner(n, 0.16);
          const low = corner(n + 1, 0.02);
          const b = corner(n + 2, 0.16);
          const t = 0.42 + rand() * 0.16;
          const mid = [THREE.MathUtils.lerp(peak[0], low[0], t), THREE.MathUtils.lerp(peak[1], low[1], t), 0.17 + rand() * 0.16];
          const shade = () => (rand() < 0.13 ? bronze : shades[Math.floor(rand() * shades.length)]);
          faces.tri(P(peak), P(a), P(mid), shade());
          faces.tri(P(a), P(low), P(mid), shade());
          faces.tri(P(low), P(b), P(mid), shade());
          faces.tri(P(b), P(peak), P(mid), shade());
          // Skirt closes the gap to the wall
          for (const [s, e] of [[a, low], [low, b]]) faces.quad(P(s), P(e), P([e[0], e[1], -0.1]), P([s[0], s[1], -0.1]), shades[2]);

          const from = new THREE.Vector3(...P([peak[0], peak[1], peak[2] + 0.012]));
          const end = new THREE.Vector3(...P([a[0], a[1], a[2] + 0.012]));
          const to = from.clone().lerp(end, 0.78);
          const bar = new THREE.BoxGeometry(0.034, from.distanceTo(to), 0.034);
          bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, to.clone().sub(from).normalize()));
          const mid3 = from.clone().add(to).multiplyScalar(0.5);
          lines.push(bar.translate(mid3.x, mid3.y, mid3.z));
        }
      }
    }
  }
  return { faces: faces.build(), lines: mergeGeometries(lines)! };
}

/** Coffered ceiling grid and its downlights. */
export function ceilingGeometry(hall: Hall) {
  const { width, height, back } = hall;
  const bars: THREE.BufferGeometry[] = [];
  const spots: THREE.BufferGeometry[] = [];
  const step = 1.9;
  const nx = Math.ceil(width / step / 2);
  for (let i = -nx; i <= nx; i++) bars.push(new THREE.BoxGeometry(0.1, 0.24, back).translate(i * step, height - 0.12, back / 2));
  for (let z = 0.4; z < back; z += step) bars.push(new THREE.BoxGeometry(width, 0.24, 0.1).translate(0, height - 0.12, z));
  for (let i = -nx; i < nx; i += 2)
    for (let z = 0.4 + step * 1.5; z < back - 1; z += step * 2) spots.push(new THREE.BoxGeometry(0.34, 0.03, 0.17).translate((i + 0.5) * step, height - 0.1, z));
  return { bars: mergeGeometries(bars)!, spots: mergeGeometries(spots)! };
}

/** Handrails: along the front row and down both side walls. */
export function railGeometry(hall: Hall) {
  const { def, width } = hall;
  const parts: THREE.BufferGeometry[] = [];
  const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    const m = a.clone().add(b).multiplyScalar(0.5);
    parts.push(g.translate(m.x, m.y, m.z));
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const half = hall.rows[0][hall.rows[0].length - 1].pos[0] + 0.7;
  const z = def.firstRow - 1.5;
  tube(V(-half, 0.86, z), V(half, 0.86, z), 0.026);
  tube(V(-half, 0.46, z), V(half, 0.46, z), 0.014);
  for (let i = 0; i <= 8; i++) { const x = -half + (i / 8) * half * 2; tube(V(x, 0, z), V(x, 0.86, z), 0.02); }
  const last = def.rows - 1;
  for (const s of [-1, 1]) {
    const x = s * (width / 2 - 1.15);
    tube(V(x, 0.95, def.firstRow - 0.6), V(x, last * def.rowRise + 0.95, def.firstRow + last * def.rowDepth), 0.026);
    for (let r = 0; r <= last; r += 2) tube(V(x, r * def.rowRise, def.firstRow + r * def.rowDepth - 0.3), V(x, r * def.rowRise + 0.88, def.firstRow + r * def.rowDepth - 0.3), 0.018);
  }
  return mergeGeometries(parts)!;
}

export function screenGeometry(hall: Hall, grow = 0, z = 0) {
  const { w, h, bottom, curve } = hall.def.screen;
  const g = new THREE.PlaneGeometry(w + grow * 2, h + grow * 2, 48, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, curve * (p.getX(i) / (w / 2)) ** 2 + z);
  g.translate(0, bottom + h / 2, 0);
  return g;
}

/** Dark carpet with blue, grey and gold flecks. */
export function carpetTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = '#171a24';
  g.fillRect(0, 0, 1024, 1024);
  const rand = dice(3);
  const tones = ['#1b1f2b', '#242a3a', '#2c4a8c', '#3a62b8', '#6f7686', '#8b7748', '#171a23', '#20263a'];
  for (let i = 0; i < 5200; i++) {
    g.save();
    g.translate(rand() * 1024, rand() * 1024);
    g.rotate(rand() * Math.PI);
    g.fillStyle = tones[Math.floor(rand() * tones.length)];
    g.globalAlpha = 0.35 + rand() * 0.6;
    g.fillRect(0, 0, 4 + rand() * 14, 2 + rand() * 5);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function labelTexture(text: string, color: string, back?: string, px = 84) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  const draw = () => {
    g.clearRect(0, 0, 512, 128);
    if (back) { g.fillStyle = back; g.fillRect(0, 0, 512, 128); }
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${px}px "Sora Variable", sans-serif`;
    g.fillText(text, 256, 68, 480);
  };
  draw();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  document.fonts?.load('700 40px "Sora Variable"').then(() => { draw(); t.needsUpdate = true; }, () => {});
  return t;
}
