// The town around the café. Its neighbours are words too. A tram, cars, people,
// a balloon and birds keep it moving, and the clock on the tower shows the hour.
import * as T from './three.js';

const mix = (a, b, k) => a + (b - a) * k;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };

export const startCity = ({ S, geometry, parts, head, ao, ground, calm }) => {
  const town = new T.MeshLambertMaterial({ vertexColors: true, aoMap: ao, aoMapIntensity: 1.1 });
  const panes = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: '#ffb14f', emissiveIntensity: 0 });
  const make = (i) => { const m = new T.Mesh(geometry(parts[i]), [town, panes]); m.castShadow = m.receiveShadow = true; S.add(m); return m; };
  const { cz, cx, nz, wx } = head.streets, B = head.blocks;
  make(0);

  // ---------- the road, and the soft shade where things stand on it ----------
  const flat = (w, d) => { const g = new T.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); return g; };
  const road = new T.Mesh(flat(700, 700), new T.MeshBasicMaterial({ color: '#fff' }));
  road.position.y = -0.01;
  const [x0, x1, z0, z1] = head.ground;
  const contact = new T.Mesh(flat(x1 - x0, z1 - z0), new T.MeshBasicMaterial({ color: '#2f1450', alphaMap: ground, transparent: true, depthWrite: false, opacity: 0.7 }));
  contact.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const shade = new T.Mesh(flat(130, 130), new T.ShadowMaterial({ color: '#2c1458', opacity: 0.3 }));
  shade.position.y = 0.004; shade.receiveShadow = true;
  contact.renderOrder = 1; shade.renderOrder = 2;
  S.add(road, contact, shade);

  // ---------- trees ----------
  const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), Z = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
  const trees = head.trees, crown = new T.InstancedMesh(new T.SphereGeometry(1, 16, 11), new T.MeshLambertMaterial(), trees.length);
  const trunk = new T.InstancedMesh(new T.LatheGeometry([[0.06, 0], [0.045, 1]].map(([a, b]) => new T.Vector2(a, b)), 8), new T.MeshLambertMaterial({ color: '#b9723f' }), trees.length);
  trees.forEach(([x, z, h, , k], i) => { trunk.setMatrixAt(i, M.compose(P.set(x, 0.08, z), Q.identity(), Z.set(1, h, 1))); crown.setColorAt(i, new T.Color(k ? '#6cbd63' : '#3f9e6b')); });
  crown.castShadow = trunk.castShadow = crown.receiveShadow = true; crown.frustumCulled = trunk.frustumCulled = false;
  S.add(crown, trunk);

  // ---------- the clock on the tower ----------
  const dark = new T.MeshBasicMaterial({ color: '#33213d' }), hands = head.clock.map(([side, x, y, z]) => {
    const face = new T.Group(); face.position.set(x, y, z); if (side === 'R') face.rotation.y = Math.PI / 2;
    const [h, m] = [[0.4, 0.09], [0.6, 0.06]].map(([l, w]) => { const g = new T.BoxGeometry(w, l, 0.03); g.translate(0, l / 2 - 0.06, 0); const o = new T.Mesh(g, dark); face.add(o); return o; });
    S.add(face); return { h, m };
  });

  // ---------- traffic: each one keeps to its line and waits before a busy crossing ----------
  const crossings = [[cx, cz], [cx, nz], [wx, cz], [wx, nz]];
  const line = (axis, at, way, from, to) => ({ axis, at, way, from, to });
  const cars = [
    { part: 1, on: line('x', cz + 0.8, 1, -62, 46), long: 3.6, top: 3.1, s: 44 },
    { part: 2, on: line('x', cz - 1.0, -1, -44, 40), long: 1, top: 3.6, s: 14 },
    { part: 3, on: line('z', cx - 1.0, 1, -46, 26), long: 1, top: 3.4, s: 26 },
    { part: 4, on: line('z', cx + 1.0, -1, -46, 26), long: 1, top: 3.8, s: 8 },
    { part: 3, on: line('x', nz + 1.0, 1, -44, 40), long: 1, top: 3.2, s: 60 },
    { part: 2, on: line('z', wx - 1.0, 1, -46, 26), long: 1, top: 3.2, s: 46 },
    { part: 4, on: line('x', cz - 1.0, -1, -44, 40), long: 1, top: 3.6, s: 56 },
    { part: 3, on: line('z', cx + 1.0, -1, -46, 26), long: 1, top: 3.8, s: 44 },
  ].map((c) => ({ ...c, v: c.top, mesh: make(c.part), len: c.on.to - c.on.from }));
  const where = (c) => { const p = c.on.way > 0 ? c.on.from + c.s : c.on.to - c.s; return c.on.axis === 'x' ? [p, c.on.at] : [c.on.at, p]; };
  const traffic = (dt) => {
    const at = cars.map(where);
    cars.forEach((c, i) => {
      const a = c.on.axis === 'x' ? 0 : 1, p = at[i];
      let go = c.top;
      for (const q of crossings) {
        if (Math.abs(q[1 - a] - p[1 - a]) > 2.4) continue;
        const gap = (q[a] - p[a]) * c.on.way - c.long - 2.2; // how far to the line before the crossing
        if (gap < -0.35 || gap > 2.2) continue;
        const busy = cars.some((o, j) => j !== i && o.on.axis !== c.on.axis && Math.abs(at[j][0] - q[0]) < 2.6 + (o.on.axis === 'x' ? o.long : 0) && Math.abs(at[j][1] - q[1]) < 2.6 + (o.on.axis === 'z' ? o.long : 0));
        if (busy) go = Math.min(go, Math.max(0, gap * 1.6));
      }
      cars.forEach((o, j) => { // keep a distance to the one in front
        if (j === i || o.on.axis !== c.on.axis || o.on.at !== c.on.at) return;
        const gap = (at[j][a] - p[a]) * c.on.way - c.long - o.long - 0.6;
        if (gap > -1 && gap < 2) go = Math.min(go, Math.max(0, gap * 1.6));
      });
      c.v = mix(c.v, go, 1 - Math.exp(-dt * (go < c.v ? 9 : 2)));
      c.s += c.v * dt; if (c.s > c.len) c.s -= c.len;
      const [x, z] = where(c), end = ease(Math.min(c.s, c.len - c.s) / 3);
      c.mesh.position.set(x, 0, z); c.mesh.scale.setScalar(Math.max(0.001, end));
      c.mesh.rotation.y = c.on.axis === 'x' ? (c.on.way > 0 ? 0 : Math.PI) : (c.on.way > 0 ? -Math.PI / 2 : Math.PI / 2);
    });
  };

  // ---------- in the air ----------
  const balloon = make(5), clouds = [];
  const white = new T.MeshLambertMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: 0.25 });
  [[13, 9, -12, 0.9], [-26, 9, -16, 1]].forEach(([x, y, z, s], k) => {
    const g = new T.Group();
    [[0, 0, 0, 1], [1.05, -0.12, 0.2, 0.78], [-1.05, -0.15, 0.1, 0.72], [0.45, 0.42, -0.1, 0.72], [1.85, -0.3, 0.1, 0.48], [-1.8, -0.32, 0, 0.45]].forEach(([a, b, c, q]) => { const m = new T.Mesh(new T.SphereGeometry(q, 18, 12), white); m.position.set(a, b, c); g.add(m); });
    g.scale.set(s, s * 0.8, s); g.position.set(x, y, z); S.add(g); clouds.push({ g, x, k });
  });
  const birds = new T.InstancedMesh(new T.BoxGeometry(0.34, 0.03, 0.1), new T.MeshLambertMaterial({ color: '#fff' }), 14);
  birds.frustumCulled = false; S.add(birds);

  // ---------- strings of lights over the corner, lit in the evening ----------
  const [bx, bz] = head.stage, bulbs = [];
  const wire = [], tops = [[-0.6, 4.3, -0.6], [B.X0 + 3.4, 4.3, cz + 2.75], [cx + 2.75, 4.3, B.Z0 + 4.6], [-9.2, 4.3, -0.5], [-0.5, 4.3, -11.6], [bx - 2.6, 3.9, bz - 1.2], [bx + 2.6, 3.9, bz - 1.2], [bx, 3.9, bz + 2.8]];
  [[0, 1], [0, 2], [3, 1], [4, 2], [5, 6], [6, 7], [7, 5]].forEach(([a, b]) => {
    const p = tops[a], q = tops[b], l = Math.hypot(q[0] - p[0], q[2] - p[2]), n = Math.round(l / 0.62), at = (k) => new T.Vector3(mix(p[0], q[0], k), mix(p[1], q[1], k) - Math.sin(k * Math.PI) * l * 0.075, mix(p[2], q[2], k));
    class Hang extends T.Curve { getPoint(k, out = new T.Vector3()) { return out.copy(at(k)); } }
    wire.push(new T.Mesh(new T.TubeGeometry(new Hang(), 30, 0.012, 4), dark));
    for (let i = 1; i < n; i += 1) bulbs.push(at(i / n));
  });
  const string = [...wire];
  const pole = ([x, y, z]) => { const m = new T.Mesh(new T.LatheGeometry([[0.05, 0], [0.035, y]].map(([a, b]) => new T.Vector2(a, b)), 8), dark); m.position.set(x, 0.05, z); m.castShadow = true; wire.push(m); return m; };
  [1, 2].forEach((i) => pole(tops[i]));
  [5, 6, 7].forEach((i) => string.push(pole(tops[i]))); // the ones around the stage come out in the evening
  const glow = new T.MeshBasicMaterial({ color: '#ffd27a' }), bulb = new T.InstancedMesh(new T.SphereGeometry(0.075, 10, 8), glow, bulbs.length);
  bulbs.forEach((p, i) => bulb.setMatrixAt(i, M.makeTranslation(p.x, p.y - 0.06, p.z)));
  bulb.frustumCulled = false; S.add(bulb, ...wire);

  const dimmed = new T.Color(), on = new T.Color('#ffcf73');
  let first = true;
  const draw = ({ t, dt, ms, lit, day, tint, fogTint }) => {
    if (!calm || first) { traffic(calm ? 0.001 : dt); first = false; }
    panes.emissiveIntensity = lit * 1.25;
    string.forEach((w) => { w.visible = lit > 0.02; }); bulb.visible = lit > 0.02;
    glow.color.copy(on).multiplyScalar(0.4 + lit * 0.6);
    road.material.color.copy(tint).lerp(dimmed.set('#5a3a86'), 0.1 + lit * 0.02);
    contact.material.opacity = mix(0.85, 0.5, day);
    shade.material.opacity = mix(0.1, 0.3, day) * (day > 0.02 ? 1 : 0);
    white.emissive.copy(fogTint); white.emissiveIntensity = mix(0.5, 0.3, day);
    const h = (t % 12) / 12 * Math.PI * 2;
    hands.forEach((c) => { c.h.rotation.z = -h; c.m.rotation.z = -(t % 1) * Math.PI * 2; });
    const s = calm ? 0 : ms / 1000;
    trees.forEach(([x, z, hh, r0], i) => { const w = Math.sin(s * 1.1 + x * 0.7 + z) * 0.03; crown.setMatrixAt(i, M.compose(P.set(x + w, hh + r0 * 0.65, z + w * 0.6), Q.identity(), Z.set(r0, r0 * 1.06, r0))); });
    crown.instanceMatrix.needsUpdate = true;
    balloon.position.set(-15 + Math.sin(s * 0.05) * 1.6, 4.7 + Math.sin(s * 0.31) * 0.45, 4 + Math.cos(s * 0.05) * 2); balloon.rotation.y = s * 0.08;
    clouds.forEach((c) => { c.g.position.x = c.x + Math.sin(s * 0.03 + c.k * 2) * 3.5; });
    for (let i = 0; i < 7; i += 1) {
      const a = s * 0.22 - i * 0.16, x = -5 + Math.cos(a) * (15 + (i % 3)), y = 8.6 + Math.sin(a * 2) * 0.8 + (i % 2) * 0.5, z = -9 + Math.sin(a) * (12 + (i % 2)), f = Math.sin(s * 9 + i * 1.7) * 0.65;
      for (const d of [-1, 1]) { Q.setFromAxisAngle(UP, -a + Math.PI / 2); const q = new T.Quaternion().setFromAxisAngle(Z.set(0, 0, 1), d * f); Q.multiply(q); P.set(d * 0.15 * Math.cos(f), Math.abs(0.15) * Math.sin(f), 0).applyAxisAngle(UP, -a + Math.PI / 2); birds.setMatrixAt(i * 2 + (d > 0 ? 1 : 0), M.compose(P.add(Z.set(x, y, z)), Q, Z.set(1, 1, 1).multiplyScalar(day > 0.3 ? 1 : 0.001))); }
    }
    birds.instanceMatrix.needsUpdate = true;
  };
  return { draw, cars };
};
