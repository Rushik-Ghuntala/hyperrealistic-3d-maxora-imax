import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { FILMS, artOf } from './data';
import { Projector } from './films';
import {
  carpetTexture, ceilingGeometry, facetWalls, floorGeometry, labelTexture, leatherGeometry, metalGeometry, personGeometry, railGeometry, screenGeometry, stepLights, tagGeometry,
} from './geometry';
import type { Hall, Seat } from './hall';
import { sound } from './sound';
import { useStore, type Mode } from './store';

RectAreaLightUniformsLib.init();
export const projector = new Projector();

const COARSE = matchMedia('(pointer: coarse)').matches;
const STILL = matchMedia('(prefers-reduced-motion: reduce)');
const LEATHER = new THREE.Color('#23262e');
const CYAN = new THREE.Color('#00cfee');
const RED = new THREE.Color('#c8102e');

/** Cold to warm: indigo, teal, yellow. Shared with the 2D map. */
const RAMP = ['#39407f', '#2b8f93', '#f5e663'].map((c) => new THREE.Color(c));
export const heatColor = (s: number, out = new THREE.Color()) => {
  const t = THREE.MathUtils.clamp((s - 10) / 85, 0, 1) * 2;
  return t < 1 ? out.lerpColors(RAMP[0], RAMP[1], t) : out.lerpColors(RAMP[1], RAMP[2], t - 1);
};

// ---- Camera -------------------------------------------------------------------------------------

interface Pose { pos: THREE.Vector3; quat: THREE.Quaternion; fov: number }
const look = { yaw: 0, pitch: 0, zoom: 1 };
const resetLook = () => { look.yaw = 0; look.pitch = 0; look.zoom = 1; };
const E = new THREE.Euler(0, 0, 0, 'YXZ');
const DEG = Math.PI / 180;
const vfov = (h: number, aspect: number, lo: number, hi: number) =>
  THREE.MathUtils.clamp((2 * Math.atan(Math.tan((h * DEG) / 2) / aspect)) / DEG, lo, hi);

function aim(pose: Pose, at: THREE.Vector3, yaw = 0, pitch = 0) {
  const d = at.clone().sub(pose.pos);
  E.set(THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)) + pitch, -1.1, 1.2), Math.atan2(-d.x, -d.z) + yaw, 0);
  pose.quat.setFromEuler(E);
}
function seatPose(hall: Hall, seat: Seat, aspect: number, free: boolean): Pose {
  const pose: Pose = { pos: new THREE.Vector3(...seat.eye), quat: new THREE.Quaternion(), fov: vfov(78, aspect, 38, 82) };
  aim(pose, new THREE.Vector3(...hall.screenMid), free ? look.yaw : 0, free ? look.pitch : 0);
  if (free) pose.fov = THREE.MathUtils.clamp(pose.fov * look.zoom, 18, 90);
  return pose;
}
function roomPose(hall: Hall, mode: Mode, aspect: number): Pose {
  const pose: Pose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 50 };
  const { screen, firstRow } = hall.def;
  if (mode === 'screen') {
    pose.pos.set(0, hall.topY + 3.6, 2.2);
    pose.fov = vfov(80, aspect, 46, 80) * look.zoom;
    aim(pose, new THREE.Vector3(0, hall.topY * 0.3, (firstRow + hall.back) * 0.5), look.yaw, look.pitch);
    return pose;
  }
  // Orbit a point in front of the picture, staying inside the walls.
  const vip = mode === 'balcony';
  const tall = screen.h > 14; // a giant screen needs a wider, lower shot to fit with the seats
  const pivot = new THREE.Vector3(0, hall.screenMid[1] - screen.h * (tall ? 0.13 : vip ? 0.1 : 0.15), 2);
  const start = new THREE.Vector3(0, hall.topY + (vip ? 2.3 : tall ? 3.1 : 3.7), hall.back - (vip ? 3.6 : 0.8)).sub(pivot);
  const sph = new THREE.Spherical().setFromVector3(start);
  sph.theta = THREE.MathUtils.clamp(look.yaw, -0.9, 0.9);
  sph.phi = THREE.MathUtils.clamp(sph.phi + look.pitch, 0.7, 1.62);
  sph.radius *= THREE.MathUtils.clamp(look.zoom, 0.45, 1);
  pose.pos.setFromSpherical(sph).add(pivot);
  const wall = hall.width / 2 - 1.6;
  pose.pos.x = THREE.MathUtils.clamp(pose.pos.x, -wall, wall);
  pose.pos.y = THREE.MathUtils.clamp(pose.pos.y, 1.5, hall.height - 1.1);
  pose.pos.z = THREE.MathUtils.clamp(pose.pos.z, 2.5, hall.back - 0.6);
  pose.fov = vfov(vip ? 88 : 82, aspect, tall ? (vip ? 57 : 54) : 42, aspect < 0.8 && tall ? 96 : 78); // upright phones need more height to fit the width
  aim(pose, pivot);
  return pose;
}

// ---- Ticket photo: the next frame is drawn once from a seat and copied out ----------------------

let wanted: { seat: string; done: (url: string) => void } | null = null;
export const photoFrom = (seat: string) => new Promise<string>((done) => {
  wanted = { seat, done };
  setTimeout(() => { if (wanted?.done === done) { wanted = null; done(''); } }, 1500);
});

// ---- Room ---------------------------------------------------------------------------------------

const live = { house: 1 };
/** Picture brightness: higher when the filmic tone curve follows, plain when drawn straight to the page. */
const gain = { value: 1.5 };
/** The screen goes dark behind the trailer player. */
const lit = { value: 1 };
/** The hall's colours, easing towards the chosen film's. */
type Mood = (typeof FILMS)[number]['mood'];
const TONES = ['deep', 'mid', 'accent', 'key', 'fill'] as const;
const colours = (m: Mood) => Object.fromEntries(TONES.map((k) => [k, new THREE.Color(m[k])])) as Record<keyof Mood, THREE.Color>;
const MOODS = Object.fromEntries(FILMS.map((f) => [f.id, colours(f.mood)]));
const mood = colours(useStore.getState().showing.film.mood);
const LINES = new THREE.Color(2.7, 3.0, 3.3);

/** A tiny lit set that leather and metal reflect: cool picture ahead, warm wash above, light lines at the sides. */
function useReflections() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const set = new THREE.Scene();
    const glow = (w: number, h: number, c: THREE.Color, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); set.add(m);
    };
    set.background = new THREE.Color('#05070c');
    glow(9, 4, new THREE.Color(0.7, 1.5, 2.6), 0, 2, -7);
    glow(7, 0.9, new THREE.Color(5, 3.3, 1.2), 0, 6.5, -4);
    for (const x of [-7, 7]) for (const y of [1, 3, 5]) glow(1.6, 0.12, new THREE.Color(4, 4.4, 5), x, y, 0);
    for (const x of [-3, 0, 3]) glow(0.7, 0.35, new THREE.Color(4, 4, 4), x, 7, 2);
    const gen = new THREE.PMREMGenerator(gl);
    const map = gen.fromScene(set, 0.03).texture;
    scene.environment = map;
    gen.dispose();
    return () => { scene.environment = null; map.dispose(); };
  }, [gl, scene]);
  useFrame(() => { scene.environmentIntensity = 0.04 + 0.26 * live.house; });
}

function Room({ hall }: { hall: Hall }) {
  useReflections();
  const geo = useMemo(() => {
    const walls = facetWalls(hall);
    const ceiling = ceilingGeometry(hall);
    return {
      floor: floorGeometry(hall), steps: stepLights(hall), faces: walls.faces, lines: walls.lines, bars: ceiling.bars, spots: ceiling.spots,
      rails: railGeometry(hall), screen: screenGeometry(hall), mask: screenGeometry(hall, 0.16, -0.05),
    };
  }, [hall]);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  const carpet = useMemo(carpetTexture, []);
  const exit = useMemo(() => labelTexture('EXIT', '#eafff2', '#0c8a4a', 92), []);
  const brand = useMemo(() => labelTexture('MAXORA IMAX', '#ffffff', undefined, 72), []);
  const wallMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide, envMapIntensity: 0.6 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { deep: { value: mood.deep }, mid: { value: mood.mid }, accent: { value: mood.accent } });
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 deep, mid, accent;').replace('#include <color_fragment>', 'diffuseColor.rgb=mix(mix(deep,mid,vColor.r),accent,vColor.g);');
    };
    return m;
  }, []);
  const screenMat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { map: { value: projector.target.texture }, gain, lit },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform float gain, lit;
      void main(){ vec3 c=pow(texture2D(map,vUv).rgb,vec3(2.2)); gl_FragColor=vec4(c*gain*lit,1.);
      #include <colorspace_fragment>
      }`,
  }), []);

  const { width, height, back, topY, def } = hall;
  const navy = <meshStandardMaterial color="#10131c" roughness={0.85} />;
  return (
    <group>
      <mesh geometry={geo.screen} material={screenMat} />
      <mesh geometry={geo.mask}><meshBasicMaterial color="#020306" /></mesh>
      <mesh position={[0, height / 2, -0.5]}><planeGeometry args={[width, height]} /><meshStandardMaterial color="#1a2136" roughness={0.9} /></mesh>
      <mesh position={[0, def.screen.bottom / 2 - 0.1, def.screen.curve * 0.5]}><boxGeometry args={[width, def.screen.bottom - 0.2, def.screen.curve + 1]} /><meshStandardMaterial color="#1d2640" roughness={0.6} /></mesh>
      <mesh geometry={geo.floor}><meshStandardMaterial map={carpet} color="#ffffff" roughness={0.95} envMapIntensity={0.15} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={geo.steps}><meshBasicMaterial color={LINES} /></mesh>
      <mesh geometry={geo.faces} material={wallMat} />
      <mesh geometry={geo.lines}><meshBasicMaterial color={LINES} /></mesh>
      <mesh geometry={geo.bars}><meshStandardMaterial color="#2a2d36" roughness={0.6} metalness={0.3} /></mesh>
      <mesh geometry={geo.spots}><meshBasicMaterial color={LINES} /></mesh>
      <mesh geometry={geo.rails}><meshStandardMaterial color="#3c414c" roughness={0.3} metalness={0.9} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[(s * width) / 2, height / 2, back / 2]} rotation-y={(-s * Math.PI) / 2}><planeGeometry args={[back + 2, height]} />{navy}</mesh>
          {/* Doors with push bars, and exit signs */}
          <mesh position={[s * (width / 2 - 0.08), 1.25, 2.9]}><boxGeometry args={[0.12, 2.5, 2]} /><meshStandardMaterial color="#090b10" roughness={0.5} /></mesh>
          {[2.42, 3.38].map((z) => <mesh key={z} position={[s * (width / 2 - 0.19), 1.1, z]}><boxGeometry args={[0.06, 0.06, 0.74]} /><meshStandardMaterial color="#9aa3b2" roughness={0.3} metalness={0.9} /></mesh>)}
          <mesh position={[s * (width / 2 - 0.2), 2.82, 2.9]} rotation-y={(-s * Math.PI) / 2}><planeGeometry args={[0.86, 0.22]} /><meshBasicMaterial map={exit} /></mesh>
        </group>
      ))}
      <mesh position={[0, height, back / 2]} rotation-x={Math.PI / 2}><planeGeometry args={[width, back + 2]} /><meshStandardMaterial color="#14161d" roughness={0.9} /></mesh>
      <mesh position={[0, height / 2, back]} rotation-y={Math.PI}><planeGeometry args={[width, height]} />{navy}</mesh>
      <mesh position={[0, topY + 2.9, back - 0.03]} rotation-y={Math.PI}><planeGeometry args={[1.7, 0.6]} /><meshBasicMaterial color="#05070b" /></mesh>
      <mesh position={[0, topY + 2.9, back - 0.05]} rotation-y={Math.PI}><circleGeometry args={[0.11, 20]} /><meshBasicMaterial color={LINES} /></mesh>
      <mesh position={[0, topY + 4, back - 0.04]} rotation-y={Math.PI}><planeGeometry args={[5, 1.25]} /><meshBasicMaterial map={brand} color={new THREE.Color(0.3, 2, 2.6)} transparent /></mesh>
    </group>
  );
}

function Lights({ hall }: { hall: Hall }) {
  const area = useRef<(THREE.RectAreaLight | null)[]>([]);
  const house = useRef<(THREE.Light | null)[]>([]);
  const { w, h, curve } = hall.def.screen;
  const { width, height, back, topY } = hall;
  const gold = useMemo(() => {
    const l = new THREE.SpotLight('#ffb640', 1, 60, 1.15, 0.9, 1.25);
    l.position.set(0, height - 0.7, 3.6);
    l.target.position.set(0, topY * 0.5, back * 0.72);
    return l;
  }, [hall]);
  // Lamp powers at full house lights, in the order they are mounted below.
  const big = Math.max(1, height / 13.4); // taller rooms need stronger lamps
  const power = [0.5, 130, 70, 52, 75, 75].map((p, i) => (i ? p * big ** 1.6 : p));

  useFrame((_, dt) => {
    const s = useStore.getState();
    const goal = s.heat && s.mode !== 'seat' ? 1 : s.house ? (s.playing ? 0.4 : s.mode === 'seat' ? 0.55 : 1) : 0.05;
    live.house += (goal - live.house) * Math.min(1, dt * 2.4);
    area.current.forEach((l, i) => l?.color.lerp(projector.spill[i], Math.min(1, dt * 5)));
    const to = MOODS[s.showing.film.id];
    for (const k of TONES) mood[k].lerp(to[k], STILL.matches ? 1 : Math.min(1, dt * 2.6));
    lit.value += ((s.playing ? 0 : 1) - lit.value) * Math.min(1, dt * 6);
    house.current.forEach((l, i) => { if (l && i) l.color.copy(i < 4 ? mood.key : mood.fill); });
    house.current.forEach((l, i) => { if (l) l.intensity = power[i] * live.house; });
  });
  const put = (i: number) => (l: THREE.Light | null) => { house.current[i] = l; };
  return (
    <>
      <hemisphereLight ref={put(0)} color="#aebfe6" groundColor="#161b2a" />
      <primitive object={gold} ref={put(1)} />
      <primitive object={gold.target} />
      {/* Gold wash on the ceiling above the picture, then cool and warm washes along the walls */}
      <pointLight ref={put(2)} position={[0, height - 1.3, 1.8]} color="#ffb13a" distance={13 * big} decay={1.6} />
      <pointLight ref={put(3)} position={[0, height * 0.72, back * 0.3]} color="#ffc873" distance={28 * big} decay={1.6} />
      {[-1, 1].map((s, i) => <pointLight key={`c${s}`} ref={put(4 + i)} position={[s * width * 0.2, height * 0.5, back * 0.78]} color="#6f9dff" distance={24 * big} decay={1.6} />)}
      {[-1, 0, 1].map((k, i) => (
        <rectAreaLight key={`${hall.def.id}${k}`} ref={(l) => { area.current[i] = l; if (l) l.lookAt(k * w * 0.2, topY * 0.4, 30); }}
          position={[(k * w) / 3, hall.screenMid[1], curve * (k * 0.66) ** 2 + 0.1]} width={w / 3} height={h} intensity={9} color="#000" />
      ))}
    </>
  );
}

// ---- Seats --------------------------------------------------------------------------------------

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const CLOTHES = ['#15181f', '#1b1a1e', '#12151d', '#1d1f26'];
/** Shown only from a seat, where a head in front matters. */
const crowd = new THREE.Group();

function Seats({ hall }: { hall: Hall }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const showing = useStore((s) => s.showing);
  const selected = useStore((s) => s.selected);
  const hover = useStore((s) => s.hover);
  const heat = useStore((s) => s.heat && s.mode !== 'seat');
  const live3d = useStore((s) => !s.comparing && s.step === 'pick');

  // Back row first: usually nearest the camera, so it hides the rest before they are shaded.
  const seats = useMemo(() => hall.seats.filter((s) => s.tier !== 'access').reverse(), [hall]);
  const spaces = useMemo(() => hall.seats.filter((s) => s.tier === 'access'), [hall]);
  const metal = useMemo(() => metalGeometry(hall.def.pitch > 0.9), [hall]);
  const tag = useMemo(tagGeometry, []);
  const label = useMemo(() => labelTexture(hall.def.id === 'grand' ? 'IMAX' : 'MAXORA', '#27d9f5', undefined, hall.def.id === 'grand' ? 116 : 78), [hall]);
  const metalMesh = useRef<THREE.InstancedMesh>(null);
  const tagMesh = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    const g = leatherGeometry(hall.def.pitch > 0.9, !COARSE);
    g.setAttribute('glow', new THREE.InstancedBufferAttribute(new Float32Array(seats.length), 1));
    return g;
  }, [hall, seats]);
  useEffect(() => () => geo.dispose(), [geo]);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, envMapIntensity: 1.1 });
    m.onBeforeCompile = (s) => {
      s.uniforms.hide = { value: LEATHER };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow, shell; varying float vGlow, vShell;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=glow; vShell=shell*(1.-step(.3,glow));');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow, vShell; uniform vec3 hide;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,hide,vShell);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb*vGlow*(1.-vShell);');
    };
    return m;
  }, []);

  useLayoutEffect(() => {
    for (const ref of [mesh, metalMesh, tagMesh]) {
      const m = ref.current!;
      seats.forEach((s, i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(...s.pos), Q.setFromAxisAngle(UP, s.rot), ONE)));
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [seats]);

  useLayoutEffect(() => {
    const m = mesh.current!;
    const glow = geo.attributes.glow as THREE.InstancedBufferAttribute;
    const c = new THREE.Color();
    const mine = new Set(selected);
    seats.forEach((s, i) => {
      const taken = showing.taken.has(s.id);
      let g = 0;
      if (mine.has(s.id)) { c.copy(CYAN); g = 0.55; }
      else if (taken) { if (heat) c.copy(LEATHER).multiplyScalar(0.4); else { c.copy(RED); g = 0.2; } }
      else if (heat) { heatColor(showing.scores.get(s.id)!, c); g = 0.42; }
      else c.copy(LEATHER);
      if (hover === s.id && !taken) { c.lerp(CYAN, 0.5); g = Math.max(g, 0.4); }
      m.setColorAt(i, c);
      glow.setX(i, g);
    });
    m.instanceColor!.needsUpdate = true;
    glow.needsUpdate = true;
  }, [seats, geo, showing, selected, hover, heat, hall]);

  const on = (id: string) => ({
    onPointerMove: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); if (live3d && e.pointerType === 'mouse' && !e.buttons) useStore.getState().setHover(id); },
    onPointerOut: () => useStore.getState().setHover(null),
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (live3d && e.delta < 7) useStore.getState().toggle(id); },
    onDoubleClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (live3d) useStore.getState().sit(id); },
  });
  const pick = (e: { instanceId?: number }) => on(seats[e.instanceId ?? 0].id);

  return (
    <>
      <instancedMesh ref={mesh} args={[geo, mat, seats.length]}
        onPointerMove={(e) => pick(e).onPointerMove(e)} onPointerOut={() => useStore.getState().setHover(null)}
        onClick={(e) => pick(e).onClick(e)} onDoubleClick={(e) => pick(e).onDoubleClick(e)} />
      <instancedMesh ref={metalMesh} args={[metal, undefined, seats.length]} raycast={() => null}><meshStandardMaterial vertexColors roughness={0.28} metalness={0.9} envMapIntensity={1.6} /></instancedMesh>
      <instancedMesh ref={tagMesh} args={[tag, undefined, seats.length]} raycast={() => null}><meshBasicMaterial map={label} transparent depthWrite={false} /></instancedMesh>
      {spaces.map((s) => {
        const mine = selected.includes(s.id);
        return (
          <mesh key={s.id} position={[s.pos[0], s.pos[1] + 0.02, s.pos[2]]} rotation-y={s.rot} {...on(s.id)}>
            <boxGeometry args={[hall.def.pitch * 0.9, 0.03, 0.95]} />
            <meshStandardMaterial color={mine || hover === s.id ? CYAN : '#5d86a6'} emissive={mine ? CYAN : '#5d86a6'} emissiveIntensity={mine ? 0.7 : 0.18} />
          </mesh>
        );
      })}
    </>
  );
}

function Audience({ hall }: { hall: Hall }) {
  const taken = useStore((s) => s.showing.taken);
  const geo = useMemo(personGeometry, []);
  const people = useMemo(() => hall.seats.filter((s) => taken.has(s.id)), [hall, taken]);
  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = mesh.current!;
    const c = new THREE.Color();
    people.forEach((s, i) => {
      const k = ((s.row * 31 + s.n * 17) % 23) / 23;
      const size = 0.95 + k * 0.1;
      Q.setFromEuler(E.set(0, s.rot + (k - 0.5) * 0.35, (k - 0.5) * 0.08));
      m.setMatrixAt(i, M.compose(new THREE.Vector3(...s.pos), Q, new THREE.Vector3(size, size, size)));
      m.setColorAt(i, c.set(CLOTHES[(s.row * 5 + s.n * 3) % CLOTHES.length]));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [people]);
  return (
    <primitive object={crowd}><instancedMesh key={people.length} ref={mesh} args={[geo, undefined, people.length]} raycast={() => null}>
      <meshStandardMaterial vertexColors roughness={0.8} />
    </instancedMesh></primitive>
  );
}

// ---- Frame loop: film, room, then any inset views ------------------------------------------------

function Director({ hall, setDpr }: { hall: Hall; setDpr: (n: number) => void }) {
  const { gl, scene, size } = useThree();
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const extra = useMemo(() => new THREE.PerspectiveCamera(60, 1, 0.08, 90), []);
  const frames = useRef(0);
  const dpr = useThree((s) => s.viewport.dpr);
  const pace = useRef({ level: 0, n: 0, sum: 0, start: 0 });
  const move = useRef({ t: 1, secs: 1, from: null as Pose | null, key: '' });

  // Drag to look or orbit, wheel or pinch to zoom.
  useEffect(() => {
    const el = gl.domElement;
    const touches = new Map<number, { x: number; y: number }>();
    let gap = 0;
    const down = (e: PointerEvent) => { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); gap = 0; };
    const drag = (e: PointerEvent) => {
      const p = touches.get(e.pointerId);
      if (!p) return;
      const { mode } = useStore.getState();
      const orbit = mode === 'overview' || mode === 'balcony';
      if (touches.size === 1) {
        const k = orbit ? 0.0026 : 0.0032 * look.zoom;
        look.yaw += (e.clientX - p.x) * k * (orbit ? -1 : 1);
        look.pitch += (e.clientY - p.y) * k * (orbit ? -0.6 : 1);
        const [y, lo, hi] = orbit ? [0.9, -0.5, 0.3] : mode === 'seat' ? [2.6, -0.9, 1] : [0.9, -0.5, 0.5];
        look.yaw = THREE.MathUtils.clamp(look.yaw, -y, y);
        look.pitch = THREE.MathUtils.clamp(look.pitch, lo, hi);
      }
      p.x = e.clientX; p.y = e.clientY;
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (gap) look.zoom = THREE.MathUtils.clamp((look.zoom * gap) / d, 0.45, 1.25);
        gap = d;
      }
    };
    const up = (e: PointerEvent) => { touches.delete(e.pointerId); gap = 0; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); look.zoom = THREE.MathUtils.clamp(look.zoom * Math.exp(e.deltaY * 0.0011), 0.45, 1.25); };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', drag);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', drag);
      window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel);
    };
  }, [gl]);

  // Posters for the film picker are frames from the films themselves, drawn one at a time once the room is up.
  const poster = (i: number) => {
    const f = FILMS[i];
    if (!f) return;
    const at = { odyssey: 12, doomsday: 9, dune: 21, spiderman: 11.5 };
    document.documentElement.style.setProperty(`--still-${f.id}`, `url(${projector.still(gl, f, at[f.id])})`);
    const art = new Image();
    art.onload = () => { if (art.width >= 400) { document.documentElement.style.setProperty(`--still-${f.id}`, `url("${artOf(f)[0]}")`); } };
    const tube = new Image();
    tube.onload = () => { if (tube.width >= 300) useStore.setState({ online: true }); };
    tube.src = `https://i.ytimg.com/vi/${f.trailers[0]}/mqdefault.jpg`;
    art.crossOrigin = 'anonymous';
    art.src = artOf(f)[0];
    setTimeout(() => poster(i + 1), 120);
  };

  const post = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
    const c = new EffectComposer(gl, target);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(16, 16), 0.13, 0.35, 2.45));
    c.addPass(new OutputPass());
    return c;
  }, [gl, scene, camera]);
  useEffect(() => { post.setPixelRatio(gl.getPixelRatio()); post.setSize(size.width, size.height); }, [post, gl, size, dpr]);
  useEffect(() => () => post.dispose(), [post]);

  const use = (cam: THREE.PerspectiveCamera, p: Pose, aspect: number) => {
    cam.position.copy(p.pos); cam.quaternion.copy(p.quat); cam.fov = p.fov; cam.aspect = aspect;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  };

  /** Stretches the trailer player over the screen, as seen from this pose. */
  const pin = (pose: Pose, aspect: number) => {
    const el = document.getElementById('trailer');
    if (!el) return;
    use(extra, pose, aspect);
    const { w, h, curve } = hall.def.screen;
    const pw = Math.min(w, (h * 16) / 9);
    const z = curve * (pw / w) ** 2 + 0.06;
    const pts = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => new THREE.Vector3((x * pw) / 2, hall.screenMid[1] + (y * pw * 9) / 32, z).applyMatrix4(extra.matrixWorldInverse));
    const seen = pts.every((p) => p.z < -0.1);
    el.style.visibility = seen ? 'visible' : 'hidden';
    if (!seen) return;
    const [a, b, c, d] = pts.map((p) => { p.applyMatrix4(extra.projectionMatrix); return [((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height]; });
    // Square to quadrilateral: the standard projective mapping, written as a CSS matrix.
    const sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1];
    const x1 = b[0] - c[0], x2 = d[0] - c[0], y1 = b[1] - c[1], y2 = d[1] - c[1];
    const den = x1 * y2 - x2 * y1;
    const g = (sx * y2 - x2 * sy) / den, k = (x1 * sy - sx * y1) / den;
    const W = el.offsetWidth, H = el.offsetHeight;
    el.style.transform = `matrix3d(${[(b[0] - a[0] + g * b[0]) / W, (b[1] - a[1] + g * b[1]) / W, 0, g / W, (d[0] - a[0] + k * d[0]) / H, (d[1] - a[1] + k * d[1]) / H, 0, k / H, 0, 0, 1, 0, a[0], a[1], 0, 1].map((n) => +n.toFixed(9)).join()})`;
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = useStore.getState();
    const scr = hall.def.screen;
    // If this device can't keep up, draw fewer pixels: a smooth room matters more than a crisp one.
    const pc = pace.current;
    pc.start ||= dpr;
    if (frames.current > 90 && rawDt < 0.25 && pc.level < 2) {
      pc.sum += rawDt;
      if (++pc.n === 50) {
        if (pc.sum / 50 > 1 / 40) setDpr(Math.max(0.7, pc.start * [0.8, 0.6][pc.level++]));
        pc.n = pc.sum = 0;
      }
    }
    projector.setSize(scr.w / scr.h, (COARSE ? 900 : 1600) * [1, 0.8, 0.65][pc.level]);
    projector.draw(gl, s.showing.film, scr.w / scr.h, STILL.matches ? 0 : dt);

    const aspect = size.width / size.height;
    const split = s.comparing && s.compare && s.seat;
    const paneAspect = split ? (aspect > 1 ? aspect / 2 : aspect * 2) : aspect;

    // Fly between poses along a lifted arc; follow the pointer directly once there.
    const key = `${hall.def.id}|${s.mode}|${s.seat}`;
    const mv = move.current;
    if (key !== mv.key) {
      const [h0, m0] = mv.key.split('|');
      const hop = m0 === 'seat' && s.mode === 'seat';
      mv.from = mv.key && h0 === hall.def.id && !STILL.matches ? { pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov } : null;
      mv.secs = hop ? 0.7 : 1.7;
      mv.t = 0; mv.key = key;
      if (!hop) resetLook();
    }
    const goal = s.mode === 'seat' && s.seat ? seatPose(hall, hall.byId.get(s.seat)!, paneAspect, true) : roomPose(hall, s.mode, aspect);
    mv.t = Math.min(1, mv.t + dt / mv.secs);
    if (mv.from && mv.t < 1) {
      const k = mv.t < 0.5 ? 4 * mv.t ** 3 : 1 - (-2 * mv.t + 2) ** 3 / 2;
      const lift = Math.sin(Math.PI * k) * Math.min(1.1, mv.from.pos.distanceTo(goal.pos) * 0.12);
      goal.pos.lerpVectors(mv.from.pos, goal.pos, k).y += lift;
      goal.quat.slerpQuaternions(mv.from.quat, goal.quat, k);
      goal.fov = THREE.MathUtils.lerp(mv.from.fov, goal.fov, k);
    }

    if (s.playing) pin(goal, paneAspect);

    crowd.visible = true;
    gain.value = 1.05;
    if (wanted) {
      lit.value = 1;
      const { seat, done } = wanted;
      wanted = null;
      const a = 16 / 9;
      const w = Math.min(size.width, size.height * a);
      const h = w / a;
      gl.setScissorTest(false);
      gl.setViewport(0, 0, w, h);
      use(extra, seatPose(hall, hall.byId.get(seat)!, a, false), a);
      gl.render(scene, extra);
      const r = gl.getPixelRatio();
      const c = document.createElement('canvas');
      c.width = 960; c.height = 540;
      c.getContext('2d')!.drawImage(gl.domElement, 0, gl.domElement.height - h * r, w * r, h * r, 0, 0, 960, 540);
      done(c.toDataURL('image/jpeg', 0.85));
    }

    use(camera, goal, paneAspect);
    if (split) {
      gl.setScissorTest(true);
      const wide = aspect > 1;
      const w = wide ? size.width / 2 : size.width;
      const h = wide ? size.height : size.height / 2;
      const other = seatPose(hall, hall.byId.get(s.compare!)!, paneAspect, true);
      use(extra, other, paneAspect);
      const panes: [THREE.Camera, number, number][] = [[camera, 0, wide ? 0 : h], [extra, wide ? w : 0, 0]];
      for (const [cam, x, y] of panes) { gl.setViewport(x, y, w, h); gl.setScissor(x, y, w, h); gl.render(scene, cam); }
      gl.setScissorTest(false);
    } else {
      gl.setViewport(0, 0, size.width, size.height);
      crowd.visible = s.mode === 'seat';
      gain.value = 2.1;
      post.render();
      crowd.visible = true;
      gain.value = 1.05;
      // Hover preview: a second camera drawn into the hole left by the preview card.
      const hole = document.getElementById('hole');
      const id = hole?.dataset.seat;
      const seat = id && hall.byId.get(id);
      if (hole && seat) {
        const r = hole.getBoundingClientRect();
        const base = gl.domElement.getBoundingClientRect();
        const y = base.bottom - r.bottom;
        use(extra, seatPose(hall, seat, r.width / r.height, false), r.width / r.height);
        const was = lit.value;
        lit.value = 1; // the preview shows the artwork even while the trailer plays
        gl.setScissorTest(true);
        gl.setViewport(r.left - base.left, y, r.width, r.height);
        gl.setScissor(r.left - base.left, y, r.width, r.height);
        gl.render(scene, extra);
        lit.value = was;
        gl.setScissorTest(false);
      }
      gl.setViewport(0, 0, size.width, size.height);
    }

    if (++frames.current === 3) { gl.domElement.closest('.stage')?.setAttribute('data-ready', String(Math.round(performance.now()))); setTimeout(() => poster(0), 60); }
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    sound.listen(camera.position.toArray(), f.toArray(), u.toArray());
  }, 1);
  return null;
}

export default function Scene() {
  const hall = useStore((s) => s.showing.hall);
  const film = useStore((s) => s.showing.film.id);
  const on = useStore((s) => s.sound && !s.playing);
  const [dpr, setDpr] = useState<number | [number, number]>([1, COARSE ? 1.5 : 1.75]);
  useEffect(() => sound.set(on, film, hall), [on, film, hall]);
  return (
    <Canvas dpr={dpr} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ near: 0.08, far: 90 }}
      onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.domElement.style.touchAction = 'none'; }}>
      <color attach="background" args={['#04060b']} />
      <Lights hall={hall} />
      <Room hall={hall} />
      <Seats key={hall.def.id} hall={hall} />
      <Audience hall={hall} />
      <Director hall={hall} setDpr={setDpr} />
    </Canvas>
  );
}
