// The letter building, its sun, its people and the camera that walks around it.
import * as T from './three.js';
import { head, data } from './model.js';
import { head as townHead, data as townData } from './town.js';
import { startCity } from './city.js';

const mix = (a, b, k) => a + (b - a) * k;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const step = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const PAINT = { pink: '#f4516c', cream: '#ffe9da', wall: '#ffc9b3', glass: '#27455e', yellow: '#ffc21f', blue: '#2546d6', white: '#ffffff', green: '#2f8f63', leaf: '#58ad57', dark: '#33213d', wood: '#b9723f', plum: '#5c2a5e', sand: '#f3d0b0', mint: '#b2dccb', butter: '#f7dc9f', ice: '#bcdcef', lilac: '#cbbfec', grass: '#82bb70', water: '#79cfe8', road: '#ffffff', mark: '#ffffff', pane: '#4a7393', roof: '#ff9d72', clay: '#eda07a', pave: '#e2ccbd', honey: '#f3bf55', azure: '#6ea9dd', jade: '#56b592' };

// Unpacks a model file: numbers in, geometry out. Every part shares the same points.
// pack.py wrote each number as a step from the one before, low bytes and high bytes apart, and deflated it all.
const unpack = async (head, data) => {
  const zip = new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const raw = new Uint8Array(await new Response(zip).arrayBuffer()), { n, i: ni, lo, hi, steps, mats } = head;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), u16 = new Uint16Array(n * 2), n8 = new Int8Array(n * 3), index = new Uint32Array(ni), list = mats.map((m) => new T.Color(PAINT[m]));
  let at = 0;
  const steady = (put) => { for (let k = 0, v = 0; k < n; k += 1) { const z = raw[at + k] | raw[at + n + k] << 8; v = (v + ((z >> 1) ^ -(z & 1))) & 65535; put(k, v); } at += n * 2; };
  for (let a = 0; a < 3; a += 1) { const size = (hi[a] - lo[a]) / steps[a]; steady((k, v) => { pos[k * 3 + a] = lo[a] + v * size; }); }
  for (let a = 0; a < 2; a += 1) steady((k, v) => { u16[k * 2 + a] = v * 8; });
  for (let a = 0; a < 3; a += 1, at += n) for (let k = 0; k < n; k += 1) n8[k * 3 + a] = raw[at + k];
  for (let k = 0; k < n; k += 1) list[raw[at + k]].toArray(col, k * 3);
  at += n;
  for (let k = 0, top = 0; k < ni; k += 1) { const back = raw[at + k] | raw[at + ni + k] << 8; index[k] = top - back; if (!back) top += 1; }
  const normal = new T.BufferAttribute(n8, 3, true), uv = new T.BufferAttribute(u16, 2, true), colour = new T.BufferAttribute(col, 3);
  return (from, count, glass, moveX = 0) => { // some of the triangles, the glass ones last
    const g = new T.BufferGeometry();
    if (!moveX) {
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', normal); g.setAttribute('uv', uv); g.setAttribute('color', colour);
      g.setIndex(new T.BufferAttribute(index.slice(from, from + count), 1));
    } else { // a thing that moves gets its own few points, standing at 0
      const map = new Map(), idx = [], P = [], N = [], U = [], C = [];
      for (let i = from; i < from + count; i += 1) {
        const v = index[i];
        if (!map.has(v)) { map.set(v, map.size); P.push(pos[v * 3] - moveX, pos[v * 3 + 1], pos[v * 3 + 2]); N.push(n8[v * 3], n8[v * 3 + 1], n8[v * 3 + 2]); U.push(u16[v * 2], u16[v * 2 + 1]); C.push(col[v * 3], col[v * 3 + 1], col[v * 3 + 2]); }
        idx.push(map.get(v));
      }
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(N), 3, true));
      g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(U), 2, true)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(C), 3));
      g.setIndex(new T.BufferAttribute(new Uint32Array(idx), 1));
    }
    g.addGroup(0, count - glass, 0); if (glass) g.addGroup(count - glass, glass, 1);
    return g;
  };
};

export const startScene = async ({ canvas, handle, calm, setTime, fullAt, sky }) => {
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFShadowMap;
  const load = (u, srgb) => new T.TextureLoader().loadAsync(u).then((t) => { t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 4; return t; });
  const [build, part, ao, townAo, ground] = await Promise.all([unpack(head, data), unpack(townHead, townData), ...['shade', 'town', 'ground'].map((n) => load(new URL(`img/${n}.webp`, import.meta.url).href))]);
  const S = new T.Scene(), cam = new T.PerspectiveCamera(22, 1, 4, 260), fog = new T.Fog('#fff', 40, 100), small = canvas.clientWidth <= 820;
  S.fog = fog;

  // ---------- building and ground ----------
  const town = new T.MeshLambertMaterial({ vertexColors: true, aoMap: ao });
  const glass = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, emissive: '#ffae4a', emissiveIntensity: 0 });
  const B = new T.Mesh(build(0, head.i, head.glass), [town, glass]);
  B.castShadow = B.receiveShadow = true;
  S.add(B);
  const at = townHead.parts.reduce((a, p) => [...a, a[a.length - 1] + p[2]], [0]);
  const city = startCity({ S, head: townHead, ao: townAo, ground, calm, parts: townHead.parts.map((p, i) => [at[i], p[2], p[3], p[1]]), geometry: (p) => part(...p) });

  // ---------- light ----------
  const sun = new T.DirectionalLight('#fff', 3), air = new T.HemisphereLight('#fff', '#fff', 1.6);
  const mid = new T.Vector3(-3.4, 1.4, -4.6), east = new T.Vector3(-1, 0, 1).normalize(), south = new T.Vector3(1, 0, 1).normalize();
  sun.castShadow = true;
  // Drawing the shadows costs more than drawing the town, so the map is no bigger than it must be and is drawn anew every second time.
  sun.shadow.mapSize.set(small ? 1536 : 2560, small ? 1280 : 1920);
  sun.shadow.autoUpdate = false;
  Object.assign(sun.shadow.camera, small ? { left: -17, right: 17, top: 14, bottom: -14, near: 1, far: 90 } : { left: -31, right: 31, top: 24, bottom: -22, near: 1, far: 110 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035; sun.shadow.radius = small ? 2.4 : 2;
  sun.target.position.copy(mid);
  S.add(sun, sun.target, air);
  const lamps = [[-1.3, 2.4, -1.7], ...head.lamps, [townHead.stage[0], 3.3, townHead.stage[1] + 0.6]].map(([x, y, z], i) => { const l = new T.PointLight('#ffb259', 0, i === 4 ? 10 : i ? 7 : 6, 1.6); l.position.set(x, y, z); S.add(l); return l; });

  // ---------- the path of the sun ----------
  // The ring is drawn facing the visitor, so the sun is always easy to reach.
  // The light itself keeps its true direction: it rises over the left street.
  const TILT = 58 * Math.PI / 180, ring = new T.Group();
  const onArc = (t, out = new T.Vector3()) => {
    const a = clamp((t - 6) / 14, 0, 1) * Math.PI;
    return out.set(-Math.cos(a), Math.sin(a) * Math.sin(TILT), Math.sin(a) * Math.cos(TILT)).multiplyScalar(10);
  };
  S.add(ring);
  class Path extends T.Curve { getPoint(k, out) { return onArc(6 + k * 14, out); } }
  const line = new T.MeshBasicMaterial({ color: '#2a1233' });
  ring.add(new T.Mesh(new T.TubeGeometry(new Path(), 120, 0.022, 6), line));
  for (let h = 6; h <= 20; h += 1) {
    const m = new T.Mesh(new T.SphereGeometry(h % 3 ? 0.055 : 0.1, 12, 8), line);
    onArc(h, m.position); ring.add(m);
  }
  const ballColor = new T.MeshBasicMaterial({ color: '#ffc21f' });
  const ball = new T.Mesh(new T.SphereGeometry(0.62, 40, 28), ballColor);
  ring.add(ball);

  // ---------- people ----------
  const bodyShape = new T.LatheGeometry([[0, 0], [0.135, 0], [0.15, 0.05], [0.13, 0.35], [0.085, 0.56], [0.05, 0.62], [0, 0.63]].map(([a, b]) => new T.Vector2(a, b)), 10);
  const headShape = new T.SphereGeometry(0.105, 10, 8);
  const N = small ? 46 : 74, cloth = new T.MeshLambertMaterial(), skin = new T.MeshLambertMaterial();
  const bodies = new T.InstancedMesh(bodyShape, cloth, N + 4), heads = new T.InstancedMesh(headShape, skin, N + 4);
  bodies.castShadow = heads.castShadow = bodies.receiveShadow = true;
  bodies.frustumCulled = heads.frustumCulled = false;
  const CLOTH = ['#2546d6', '#ffc21f', '#ffffff', '#5c2a5e', '#2f8f63', '#ff7a3d', '#1d1b4b', '#f7a8c4'].map((c) => new T.Color(c));
  const SKIN = ['#f2c7a5', '#c98f63', '#8a5636', '#e3ad84', '#5f3a26'].map((c) => new T.Color(c));
  for (let i = 0; i < N + 4; i += 1) { bodies.setColorAt(i, CLOTH[(i * 5 + (i >> 3)) % CLOTH.length]); heads.setColorAt(i, SKIN[(i * 3) % SKIN.length]); }
  S.add(bodies, heads);
  // Guests sit on the chairs of the model. Walkers follow the street, and some go in at the door.
  const SEATS = [[-1, 1.33, -2.35], [-1, 1.33, -1.15], [1.35, 0.46, -9.17], [1.35, 0.46, -7.73], [1.35, 0.46, -11.07], [1.35, 0.46, -9.63], [-5.35, 0.46, 1.25], [-3.85, 0.46, 1.25]];
  const ORDER = [0, 3, 6, 1, 4, 7, 2, 5];
  const band = townHead.stage, PLAY = [[-0.67, -0.22], [0.75, -1.2], [0.18, 0.78], [-0.75, 0.9]];
  const door = head.x.zA - 1.5;
  const K = townHead.blocks;
  const LANES = [
    [[K.X0 + 0.6, 2.75], [1.5, 2.75], [2.75, 1.5], [2.75, K.Z0 + 0.6]],
    [[3.05, K.Z0 + 0.6], [3.05, 1.6], [1.6, 3.05], [K.X0 + 0.6, 3.05]],
    [[K.X0 + 0.6, 2.75], [1.4, 2.75], [2.75, 1.4], [2.75, door], [0.5, door], [-1.3, door]],
    [[-1.3, door], [0.5, door + 0.25], [3.05, door + 0.25], [3.05, 1.6], [1.6, 3.05], [K.X0 + 0.6, 3.05]],
    [[K.X0 + 0.6, K.sz0 + 0.5], [K.X1 - 0.5, K.sz0 + 0.5], [K.X1 - 0.5, K.sz0 + 11]],
    [[K.ex0 + 0.5, K.Z0 + 0.8], [K.ex0 + 0.5, 1.4], [K.ex0 + 1.4, 1.95], [K.ex1 - 1, 1.95]],
    [[K.wx1 - 0.35, K.Z0 + 0.5], [K.wx1 - 0.35, 1.6], [K.wx1 - 1, 2.05], [K.wx0 + 1, 2.05]],
    [[K.X1 - 0.35, K.nz0 + 1], [K.X1 - 0.35, K.nz1 - 0.35], [K.X0 + 1, K.nz1 - 0.35]],
    [[K.ex0 + 0.6, K.sz0 + 10], [K.ex0 + 0.6, K.sz0 + 0.6], [K.ex1 - 1, K.sz0 + 0.6]],
  ].map((pts) => { let len = 0; const at = pts.map((p, i) => (i ? (len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])) : 0)); return { pts, at, len }; });
  const walkers = Array.from({ length: N - SEATS.length }, (_, i) => ({ lane: LANES[i < 16 ? i % 4 : 4 + (i % 5)], s: (i * 0.618 % 1) * 34, v: 0.75 + (i * 0.37 % 1) * 0.45, off: ((i * 0.77) % 1 - 0.5) * 0.3, size: 0 }));
  const seated = SEATS.map(() => 0);
  const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), Z = new T.Vector3();
  const put = (i, x, y, z, s, lean = 0) => {
    Q.setFromAxisAngle(Z.set(0, 0, 1), lean);
    bodies.setMatrixAt(i, M.compose(P.set(x, y, z), Q, Z.set(s, s, s)));
    heads.setMatrixAt(i, M.compose(P.set(x - Math.sin(lean) * 0.72 * s, y + 0.735 * s, z), Q, Z.set(s, s, s)));
  };
  const people = (t, full, dt, ms) => {
    const sit = Math.round(full * 8.4), evening = step(18.9, 19.6, t);
    ORDER.forEach((seat, k) => {
      seated[seat] = mix(seated[seat], k < sit ? 1 : 0, 1 - Math.exp(-dt * 7));
      const [x, y, z] = SEATS[seat], s = seated[seat];
      put(seat, x, y - 0.1, z, s * 0.98, Math.sin(ms / 900 + seat * 2) * 0.05);
    });
    walkers.forEach((w, k) => {
      const L = w.lane;
      if (!calm) w.s += w.v * dt * (k % 2 && k > 15 ? -1 : 1);
      if (w.s > L.len) w.s -= L.len; else if (w.s < 0) w.s += L.len;
      let i = 1;
      while (i < L.at.length - 1 && w.s > L.at[i]) i += 1;
      const a = L.pts[i - 1], b = L.pts[i], q = (w.s - L.at[i - 1]) / (L.at[i] - L.at[i - 1]);
      const nx = b[1] - a[1], nz = a[0] - b[0], l = Math.hypot(nx, nz);
      const out = k < 16 ? (t > 19.3 ? k < 9 : k < 3 + full * 13) : k - 16 < 10 + full * 40 + evening * 30;
      w.size = mix(w.size, out ? 1 : 0, 1 - Math.exp(-dt * 5));
      const ends = Math.min(1, w.s / 0.7, (L.len - w.s) / 0.7), s = w.size * Math.max(0.001, ends);
      const x = mix(a[0], b[0], q) + nx / l * w.off, z = mix(a[1], b[1], q) + nz / l * w.off, onKerb = 0.09;
      put(SEATS.length + k, x, onKerb + Math.abs(Math.sin(w.s * 5.2)) * 0.05, z, s < 0.03 ? 0 : s * (0.94 + (k % 5) * 0.035), Math.sin(w.s * 5.2) * 0.06);
    });
    PLAY.forEach(([x, z], k) => put(N + k, band[0] + x, 0.33 + (calm ? 0 : Math.abs(Math.sin(ms / 260 + k)) * 0.04 * evening), band[1] + z, evening * 1.02, calm ? 0 : Math.sin(ms / 520 + k * 1.3) * 0.09));
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
  };
  // Steam from the roof
  const puffs = Array.from({ length: 7 }, () => { const m = new T.Mesh(new T.SphereGeometry(0.2, 16, 12), new T.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false })); S.add(m); return m; });
  const pipe = new T.Vector3(-2.2, 4.6, head.x.zF - 1.2);

  // ---------- camera: corner, left street, right street, terrace ----------
  // turn (degrees from the left street to the right one), height angle, target, what must fit (width, height), where the picture sits (-1 to 1)
  const wideViews = [
    { turn: 45, up: 19, at: [-3.6, 2.6, -4.6], fit: [29, 18.4], pos: [0.2, 0.05], ring: [-3.6, 0, -4.4, 1.02] },
    { turn: 9, up: 12, at: [-4.3, 2.9, -0.6], fit: [14.8, 11.4], pos: [-0.4, -0.06], ring: [-4.3, 0, -1.5, 0.66] },
    { turn: 80, up: 12, at: [-0.6, 2.9, -5.9], fit: [17.6, 11.4], pos: [0.4, -0.06], ring: [-1.5, 0, -5.9, 0.74] },
    { turn: 47, up: 13, at: [-1.0, 2.5, -1.4], fit: [8.2, 7.4], pos: [-0.38, -0.04], ring: [-1.1, 2.3, -1.5, 0.35] },
    { turn: 42, up: 22, at: [3.4, 1.0, 2.8], fit: [20, 17.6], pos: [0.36, 0.02], ring: [-3.6, 0, -4.4, 1.02] },
  ];
  const tallViews = [
    { turn: 45, up: 27, at: [-3.4, 2.4, -4.4], fit: [18.4, 15], pos: [0, 0.2], ring: [-3.5, 0, -4.4, 0.8] },
    { turn: 9, up: 11, at: [-4.6, 3.2, -0.6], fit: [12.6, 13], pos: [0, 0.46], ring: [-4.6, 0, -1.5, 0.55] },
    { turn: 80, up: 11, at: [-0.6, 3.2, -6.2], fit: [15.4, 13], pos: [0, 0.46], ring: [-1.5, 0, -6.2, 0.68] },
    { turn: 47, up: 13, at: [-1.0, 2.4, -1.4], fit: [6.4, 9], pos: [0, 0.46], ring: [-1.1, 2.3, -1.5, 0.27] },
    { turn: 40, up: 27, at: [4.4, 1.0, 3.4], fit: [16, 13], pos: [0, 0.46], ring: [-3.6, 0, -4.4, 0.8] },
  ];
  let W = 0, H = 0, spin = 0, spinTo = 0, pushX = 0, pushY = 0, pX = 0, pY = 0, quality = Math.min(devicePixelRatio || 1, small ? 2 : 1.5);
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w === W && h === H) return;
    W = w; H = h;
    r.setPixelRatio(quality); r.setSize(w, h, false);
    cam.aspect = w / h;
  };
  const view = { turn: 45, up: 17, at: new T.Vector3(), dist: 40, x: 0, y: 0 };
  const TAN = Math.tan(cam.fov * Math.PI / 360);
  const aim = (at) => {
    const V = W > 820 ? wideViews : tallViews, i = Math.min(V.length - 2, Math.floor(at)), k = step(0.12, 0.88, at - i), a = V[i], b = V[i + 1];
    const m = (f) => mix(f(a), f(b), k), share = (v) => (W > 820 && Math.abs(v.pos[0]) > 0.3 ? 0.58 : 1);
    const low = (v) => (v === wideViews[0] ? Math.min(1.24, Math.max(1, 830 / H)) : 1); // a low window needs room for the words
    const far = (v) => Math.max(v.fit[0] / (2 * TAN * cam.aspect * share(v)), low(v) * v.fit[1] / (2 * TAN * (W > 820 ? 1 : v.pos[1] > 0.3 ? 0.62 : 1)));
    view.turn = m((v) => v.turn); view.up = m((v) => v.up);
    // Going from one street to the other, step back so that the whole corner is seen.
    view.dist = m(far) * (1 + (i === 1 ? Math.sin(k * Math.PI) * 0.32 : 0));
    view.at.set(m((v) => v.at[0]), m((v) => v.at[1]), m((v) => v.at[2]));
    view.x = m((v) => v.pos[0]); view.y = m((v) => v.pos[1]);
    spin = mix(spin, spinTo, 0.12); pushX = mix(pushX, pX, 0.05); pushY = mix(pushY, pY, 0.05);
    const t = clamp(view.turn + spin + pushX * 3.2, -8, 98) * Math.PI / 180, u = (view.up + pushY * 2) * Math.PI / 180;
    fog.near = view.dist + 6; fog.far = view.dist + 62;
    cam.position.set(Math.sin(t) * Math.cos(u), Math.sin(u), Math.cos(t) * Math.cos(u)).multiplyScalar(view.dist).add(view.at);
    cam.lookAt(view.at);
    ring.position.set(m((v) => v.ring[0]), m((v) => v.ring[1]), m((v) => v.ring[2]));
    ring.scale.setScalar(m((v) => v.ring[3]));
    ring.rotation.y = t;
    if (W <= 820) { const tall = 1.55 - 0.45 * clamp(at, 0, 1); ring.scale.y *= tall; ball.scale.y = 1 / tall; } else ball.scale.y = 1;
    cam.setViewOffset(W, H, -view.x * W / 2, view.y * H / 2, W, H);
    cam.updateMatrixWorld(); ring.updateMatrixWorld(true);
  };

  // ---------- hands: turn the building, drag the sun ----------
  let turning = null;
  canvas.addEventListener('pointerdown', (e) => { turning = { x: e.clientX, from: spinTo }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (turning) spinTo = clamp(turning.from - (e.clientX - turning.x) * 0.16, -52, 52); });
  ['pointerup', 'pointercancel'].forEach((n) => canvas.addEventListener(n, () => { turning = null; }));
  if (!calm) addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { pX = e.clientX / innerWidth * 2 - 1; pY = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
  const flatten = (v) => { v.project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
  let hold = false;
  const nearest = (x, y) => { let best = 6, d = 1e9; for (let t = 6; t <= 20; t += 0.05) { const [a, b] = flatten(ring.localToWorld(onArc(t, P))), q = (a - x) ** 2 + (b - y) ** 2; if (q < d) { d = q; best = t; } } return best; };
  handle.addEventListener('pointerdown', (e) => { hold = true; handle.setPointerCapture(e.pointerId); e.preventDefault(); });
  handle.addEventListener('pointermove', (e) => { if (hold) setTime(nearest(e.clientX, e.clientY)); });
  ['pointerup', 'pointercancel'].forEach((n) => handle.addEventListener(n, () => { hold = false; }));
  handle.addEventListener('click', (e) => e.preventDefault());

  // ---------- one picture ----------
  const cA = new T.Color(), cB = new T.Color(), warm = new T.Color('#ff9a4d'), noon = new T.Color('#fff4e2'), dim = new T.Color('#6f7bff');
  let slow = 0, seen = 0, count = 0, before = -1;
  const draw = (t, at, dt) => {
    size(); if (!W || !H) return;
    const ms = performance.now(), day = step(6, 6.9, t) * (1 - step(18.7, 19.7, t)), night = step(18.3, 19.6, t) + (1 - step(6, 6.8, t)), el = Math.sin(clamp((t - 6) / 14, 0, 1) * Math.PI);
    onArc(t, ball.position);
    const a = clamp((t - 6) / 14, 0, 1) * Math.PI, L = Z.copy(east).multiplyScalar(Math.cos(a)).addScaledVector(south, Math.sin(a) * 0.5);
    L.y = Math.max(Math.sin(a) * 0.86, 0.17);
    sun.position.copy(mid).addScaledVector(L.normalize(), 50);
    sun.color.copy(warm).lerp(noon, step(0.15, 0.75, el));
    sun.intensity = day * mix(2.4, 3.3, step(0.1, 0.7, el));
    cA.setRGB(...sky(t).map((v) => v / 255), T.SRGBColorSpace);
    air.color.copy(cB.set('#fff')).lerp(cA, 0.35); air.groundColor.copy(cA).lerp(cB.set('#ffd9c9'), 0.45);
    air.intensity = mix(0.8, 2.25, day);
    if (night > 0.5) air.color.lerp(dim, 0.35);
    const lit = clamp(night, 0, 1);
    glass.emissiveIntensity = lit * 1.5;
    lamps.forEach((l, i) => { l.visible = lit > 0.01; l.intensity = lit * (i === 4 ? 26 : i ? 11 : 9); }); // by day they cost nothing
    fog.color.copy(cA); city.draw({ t, dt, ms, lit, day, tint: cA, fogTint: air.color });
    line.color.set(lit > 0.75 ? '#fff3df' : '#2a1233');
    ballColor.color.set('#ffc21f').lerp(cB.set('#ff7a3d'), step(0.45, 0.05, el)).lerp(cB.set('#fff3df'), step(19.2, 19.9, t));
    people(t, fullAt(t), dt, ms);
    puffs.forEach((m, i) => { const k = ((ms / 5200 + i / puffs.length) % 1); m.position.set(pipe.x + Math.sin(k * 5 + i) * 0.16 + k * 0.5, pipe.y + k * 2.1, pipe.z); m.scale.setScalar(0.5 + k * 1.7); m.material.opacity = Math.sin(k * Math.PI) * 0.55 * day; });
    aim(at);
    count += 1; sun.shadow.needsUpdate = calm || count % 2 === 0 || count < 3 || Math.abs(t - before) > 0.002; before = t;
    r.render(S, cam);
    const [x, y] = flatten(ball.getWorldPosition(P));
    const [, y2] = flatten(ball.localToWorld(P.set(0, 0.62, 0)));
    handle.style.setProperty('--r', `${Math.abs(y - y2).toFixed(1)}px`);
    handle.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    // On a slow phone, draw fewer dots.
    seen += 1; slow = mix(slow, dt, 0.06);
    if (seen > 40 && slow > 0.024 && quality > 0.8) { quality = Math.max(0.8, quality - 0.25); seen = 0; W = 0; }
  };
  // The browser prepares the materials on the side, first for the day or the night it is now, later for the other one.
  const prepare = (dark) => { lamps.forEach((l) => { l.visible = dark; }); return r.compileAsync(S, cam); };
  return { draw, prepare, S, cam, info: () => ({ quality, slow, calls: r.info.render.calls, tris: r.info.render.triangles }) };
};
