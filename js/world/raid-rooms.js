// The classic bosses' rooms, each about fifty times the training ring's floor (its radius 22; these 280-340 yards
// across): Blackwing Lair's dragonkin hall with a black
// dragon's bones, iron chandeliers and forge grates, and Naxxramas's Construct Quarter with slime, cages, chains and
// meat hooks under gothic vaults, and the Ruins of Ahn'Qiraj under the open sky; and Hyjal Summit's four, small and round. Like Onyxia's lair (world/lair.js) each is a layout the arena reads (heightAt,
// inside, clamp: the floor and the walls, for you, the camera and a fear) and a build of its meshes; the boss stands at
// the origin facing +Z, the raid around it.
import * as THREE from 'three';

// Small deterministic random generator so a room looks the same every load.
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function canvasTexture(size, repeat, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// The same colour and options give the same material, so the room's still pieces merge into a mesh per material
// (Environment.mergeStatic). Options holding objects (a texture) get a material of their own.
const materials = new Map();
const shared = (key, make) => { if (!materials.has(key)) materials.set(key, make()); return materials.get(key); };
const mat = (color, opts = {}) => (Object.values(opts).some((v) => v && typeof v === 'object')
  ? new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, ...opts })
  : shared(`m${color}${JSON.stringify(opts)}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, ...opts })));
const glow = (color, k = 2) => shared(`g${color}|${k}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }));
const molten = (color, emissive, intensity) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.6 });

function add(root, geo, material, x, y, z, { rx = 0, ry = 0, rz = 0, shadow = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = shadow;
  m.receiveShadow = true;
  root.add(m);
  return m;
}

// A fire on a stand that flickers (environment.js animates `torches`).
function brazier(root, torches, x, z, color, look, { height = 1.4, size = 0.45, reach = 26 } = {}) {
  add(root, new THREE.CylinderGeometry(size * 0.9, size * 0.6, height, 8), mat(0x2a2624, { metalness: 0.4 }), x, height / 2, z);
  add(root, new THREE.CylinderGeometry(size * 1.3, size * 0.9, 0.3, 10), mat(0x3a332e, { metalness: 0.5 }), x, height + 0.1, z);
  const flame = add(root, new THREE.SphereGeometry(size * 0.9, 12, 8), glow(color, 2.4), x, height + 0.55, z, { shadow: false });
  const light = new THREE.PointLight(color, look.torch, reach, 1.7);
  light.position.set(x, height + 1.2, z);
  root.add(light);
  torches.push({ flame, light, phase: x * 0.37 + z * 0.11 });
}

// A light with no flame (lava's glow, slime's).
function lamp(root, color, intensity, reach, x, y, z) {
  const l = new THREE.PointLight(color, intensity, reach, 1.6);
  l.position.set(x, y, z);
  root.add(l);
}

// The raid around a boss at the origin: melee at its flanks, casters and hunters further back.
const RAID_SPOTS = [[-8, -2], [-8.5, 1.5], [-7.5, -4.5], [8.5, 2.5], [8, -4.5], [-16, 6], [-15, 11], [-20, 3], [16, 7], [15, 12], [20, 3]];
const COMMON = { center: { x: 0, z: 0 }, onyxia: { x: 0, z: 0 }, start: { x: 9.5, z: -1 }, hover: { x: 0, z: 2, height: 13 }, raidSpots: RAID_SPOTS };

// A round room: the wall at radius r(theta).
function roundLayout(wallRadius, heightAt = () => 0) {
  return {
    ...COMMON, heightAt,
    inside(x, z, margin = 0) { return Math.hypot(x, z) <= wallRadius(Math.atan2(z, x)) - margin; },
    clamp(p, margin = 1.2) {
      const d = Math.hypot(p.x, p.z);
      const max = wallRadius(Math.atan2(p.z, p.x)) - margin;
      if (d > max) { p.x *= max / d; p.z *= max / d; }
      return p;
    },
    randomFloor(rnd = Math.random) { const a = rnd() * Math.PI * 2; const r = Math.sqrt(rnd()) * 60; return { x: Math.cos(a) * r, z: Math.sin(a) * r }; },
  };
}

// A hall: a rectangle of half-widths hx (x) and hz (z).
function hallLayout(hx, hz) {
  return {
    ...COMMON, heightAt: () => 0,
    inside(x, z, margin = 0) { return Math.abs(x) <= hx - margin && Math.abs(z) <= hz - margin; },
    clamp(p, margin = 1.2) {
      p.x = Math.max(-hx + margin, Math.min(hx - margin, p.x));
      p.z = Math.max(-hz + margin, Math.min(hz - margin, p.z));
      return p;
    },
    randomFloor(rnd = Math.random) { return { x: (rnd() * 2 - 1) * Math.min(hx, 60), z: (rnd() * 2 - 1) * Math.min(hz, 60) }; },
  };
}

// A floor plane with a texture.
function floor(root, w, d, tex, color = 0xffffff) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, color, roughness: 0.95 }));
  m.receiveShadow = true;
  root.add(m);
  return m;
}

// Four walls, a ceiling, of a hall.
function hallShell(root, W, D, H, wallMat, ceilColor) {
  for (const [x, z, w, d] of [[0, -D - 1, W * 2 + 4, 2], [0, D + 1, W * 2 + 4, 2], [-W - 1, 0, 2, D * 2 + 4], [W + 1, 0, 2, D * 2 + 4]]) {
    add(root, new THREE.BoxGeometry(w, H, d), wallMat, x, H / 2, z, { shadow: false });
  }
  add(root, new THREE.BoxGeometry(W * 2 + 4, 1, D * 2 + 4), mat(ceilColor), 0, H, 0, { shadow: false });
}

// ---- Blackwing Lair --------------------------------------------------------------------------------------------

const BWL = { hx: 170, hz: 110, height: 50 };

function buildBlackwingLair(root, q, look) {
  const rnd = seeded(53);
  const torches = [];
  // Big dark flagstones with worn joints.
  const tex = canvasTexture(512, 24, (ctx, s) => {
    ctx.fillStyle = '#1c1a1c';
    ctx.fillRect(0, 0, s, s);
    const n = 8;
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
      const g = 34 + rnd() * 24;
      ctx.fillStyle = `rgb(${g + 4},${g},${g + 2})`;
      ctx.fillRect(i * s / n + 2, k * s / n + 2, s / n - 4, s / n - 4);
    }
    for (let i = 0; i < 2500; i++) { ctx.fillStyle = `rgba(0,0,0,${rnd() * 0.25})`; ctx.fillRect(rnd() * s, rnd() * s, 2, 2); }
  });
  floor(root, BWL.hx * 2.2, BWL.hz * 2.2, tex, 0xd8d0d8);
  const { hx: W, hz: D, height: H } = BWL;
  hallShell(root, W, D, H, mat(0x2e2a2e), 0x121012);
  // The black dragonflight's banners: red cloth, black dragon, down both long walls.
  const red = new THREE.MeshStandardMaterial({ color: look.emblem || 0xa01818, roughness: 0.9, side: THREE.DoubleSide });
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0a0c, roughness: 0.9, side: THREE.DoubleSide });
  for (let k = -6; k <= 6; k++) {
    for (const side of [-1, 1]) {
      const b = add(root, new THREE.PlaneGeometry(7, 20), red, k * 24, H - 16, side * (D - 0.05), { ry: side > 0 ? Math.PI : 0, shadow: false });
      add(b, new THREE.CircleGeometry(2.2, 6), black, 0, 1.5, 0.02, { shadow: false });
    }
  }
  // Two rows of massive columns down the hall.
  const col = mat(0x3a3438);
  for (let x = -150; x <= 150; x += 30) {
    if (Math.abs(x) < 20) continue;
    for (const z of [-62, 62]) {
      add(root, new THREE.CylinderGeometry(3.6, 4.2, H, 8), col, x, H / 2, z);
      add(root, new THREE.BoxGeometry(10, 2.4, 10), col, x, 1.2, z);
      add(root, new THREE.BoxGeometry(10, 2.4, 10), col, x, H - 1.2, z);
    }
  }
  // Forge grates down the middle, glowing from below, and braziers along the columns.
  const forge = molten(0x4a1808, 0xff5a10, 0.9);
  for (let x = -140; x <= 140; x += 28) {
    if (Math.abs(x) < 24) continue;
    for (const z of [-30, 30]) {
      add(root, new THREE.BoxGeometry(10, 0.08, 6), forge, x, 0.04, z, { shadow: false });
      for (let k = -2; k <= 2; k++) add(root, new THREE.BoxGeometry(10, 0.12, 0.25), mat(0x141012, { metalness: 0.6 }), x, 0.1, z + k * 1.2, { shadow: false });
    }
  }
  for (const x of [-120, -60, 60, 120]) for (const z of [-62, 62]) brazier(root, torches, x + 15, z, look.torchColor || 0xff5030, look, { height: 2, size: 0.7, reach: 36 });
  for (const [x, z] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) brazier(root, torches, x, z, look.torchColor || 0xff5030, look, { reach: 30 });
  // Iron chandeliers hanging from the vault, ringed with candles.
  const iron = mat(0x1a1a1c, { metalness: 0.7, roughness: 0.4 });
  for (const [x, z] of [[-80, 0], [80, 0], [0, -60], [0, 60]]) {
    add(root, new THREE.CylinderGeometry(0.15, 0.15, 14, 4), iron, x, H - 7, z, { shadow: false });
    add(root, new THREE.TorusGeometry(5, 0.3, 6, 20), iron, x, H - 14, z, { rx: Math.PI / 2, shadow: false });
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      add(root, new THREE.SphereGeometry(0.3, 6, 5), glow(0xffb060, 2.2), x + Math.cos(a) * 5, H - 13.5, z + Math.sin(a) * 5, { shadow: false });
    }
    lamp(root, 0xffa060, 22, 60, x, H - 15, z);
  }
  // A black dragon's bones on the floor of the hall: spine, ribs and skull.
  const bone = mat(0xbfb6a0, { roughness: 0.8 });
  const bx = -95;
  const bz = 32;
  for (let k = 0; k < 26; k++) {
    const t = k / 25;
    const x = bx + t * 70;
    const z = bz + Math.sin(t * Math.PI * 1.4) * 8;
    add(root, new THREE.SphereGeometry(1.4 - t * 0.6, 8, 6), bone, x, 1.1 - t * 0.3, z);
    if (k > 4 && k < 18) for (const s of [-1, 1]) add(root, new THREE.TorusGeometry(5 - Math.abs(k - 11) * 0.3, 0.35, 5, 10, Math.PI * 0.9), bone, x, 0.3, z + s * 0.6, { rx: s * -Math.PI / 2, ry: Math.PI / 2, shadow: false });
  }
  const skull = add(root, new THREE.BoxGeometry(5, 3, 8), bone, bx - 5, 1.6, bz, { ry: Math.PI / 2 });
  for (const s of [-1, 1]) add(skull, new THREE.ConeGeometry(0.6, 5, 5), bone, s * 1.8, 2.2, -2, { rx: -0.8 });
  // Clutches of black dragon eggs in the far corners.
  const egg = mat(0x2a1a2e, { roughness: 0.5, emissive: 0x3a0a2a, emissiveIntensity: 0.4, flatShading: false });
  for (const [cx, cz] of [[-145, -90], [145, -90], [-145, 90], [145, 90], [-150, 0], [150, 0]]) {
    for (let i = 0; i < 14; i++) {
      const e = add(root, new THREE.SphereGeometry(1.1, 12, 10), egg, cx + (rnd() - 0.5) * 16, 1.2, cz + (rnd() - 0.5) * 12);
      e.scale.set(1, 1.35, 1);
    }
  }
  return torches;
}

// ---- Naxxramas: the Construct Quarter ----------------------------------------------------------------------------

const NAXX = { hx: 140, hz: 140, height: 55 };

function buildNaxxramas(root, q, look) {
  const rnd = seeded(67);
  const torches = [];
  // A floor of dark iron grates.
  const tex = canvasTexture(512, 36, (ctx, s) => {
    ctx.fillStyle = '#1a201c';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#2c3630';
    ctx.lineWidth = 6;
    for (let i = 0; i <= 8; i++) {
      ctx.beginPath(); ctx.moveTo(i * s / 8, 0); ctx.lineTo(i * s / 8, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * s / 8); ctx.lineTo(s, i * s / 8); ctx.stroke();
    }
    for (let i = 0; i < 3000; i++) { const g = 20 + rnd() * 30; ctx.fillStyle = `rgba(${g},${g + 12},${g + 4},0.6)`; ctx.fillRect(rnd() * s, rnd() * s, 2, 2); }
  });
  floor(root, NAXX.hx * 2.2, NAXX.hz * 2.2, tex, 0xa8b8ac);
  const { hx: W, hz: D, height: H } = NAXX;
  hallShell(root, W, D, H, mat(0x2c3430, { metalness: 0.3 }), 0x0e1210);
  // Gothic buttresses along the walls with pointed arches between, and ribs across the vault.
  const rib = mat(0x3a4440, { metalness: 0.35 });
  for (let k = -6; k <= 6; k++) {
    for (const [x, z, ry] of [[k * 22, -D + 2, 0], [k * 22, D - 2, 0], [-W + 2, k * 22, Math.PI / 2], [W - 2, k * 22, Math.PI / 2]]) {
      add(root, new THREE.BoxGeometry(3, H, 4), rib, x, H / 2, z, { ry, shadow: false });
      const arch = add(root, new THREE.ConeGeometry(9, 15, 4), rib, x, H - 10, z, { ry: ry + Math.PI / 4, shadow: false });
      arch.scale.set(1, 1, 0.2);
    }
  }
  for (let k = -3; k <= 3; k++) add(root, new THREE.BoxGeometry(W * 2, 2, 2.5), rib, 0, H - 2, k * 40, { shadow: false });
  // Pools of slime, the channels feeding them, and slime falling from spouts in the walls.
  const slime = new THREE.MeshStandardMaterial({ color: 0x4aff5a, emissive: 0x2aff4a, emissiveIntensity: 1.1, roughness: 0.3 });
  for (const [x, z, r] of [[-85, -85, 20], [85, -85, 20], [-85, 85, 18], [85, 85, 18]]) {
    add(root, new THREE.CircleGeometry(r, 36), slime, x, 0.04, z, { rx: -Math.PI / 2, shadow: false });
    add(root, new THREE.RingGeometry(r, r + 2.5, 36), mat(0x1a221c), x, 0.05, z, { rx: -Math.PI / 2, shadow: false });
    lamp(root, 0x5aff6a, 26, 60, x, 6, z);
    // A channel from the pool to the wall, and the fall into it.
    const sx = Math.sign(x);
    add(root, new THREE.BoxGeometry(W - Math.abs(x), 0.06, 3), slime, sx * (Math.abs(x) + (W - Math.abs(x)) / 2), 0.03, z, { shadow: false });
    add(root, new THREE.PlaneGeometry(4, 28), slime, sx * (W - 0.6), 14, z, { ry: -sx * Math.PI / 2, shadow: false });
  }
  // Cages along the walls, the larder's chains and meat hooks hanging from the vault.
  const chain = mat(0x4a4a50, { metalness: 0.7, roughness: 0.4 });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + 0.25;
    const x = Math.cos(a) * 112;
    const z = Math.sin(a) * 112;
    add(root, new THREE.BoxGeometry(6, 0.4, 6), chain, x, 0.2, z);
    add(root, new THREE.BoxGeometry(6, 0.4, 6), chain, x, 7.8, z);
    for (let i = 0; i < 8; i++) {
      const b = (i / 8) * Math.PI * 2;
      add(root, new THREE.CylinderGeometry(0.08, 0.08, 7.6, 4), chain, x + Math.cos(b) * 2.8, 4, z + Math.sin(b) * 2.8, { shadow: false });
    }
  }
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 30 + rnd() * 95;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.abs(x) > W - 8 || Math.abs(z) > D - 8) continue;
    const len = 10 + rnd() * 25;
    add(root, new THREE.CylinderGeometry(0.1, 0.1, len, 4), chain, x, H - len / 2, z, { shadow: false });
    add(root, new THREE.TorusGeometry(0.7, 0.1, 6, 10, Math.PI * 1.4), chain, x, H - len - 0.5, z, { rz: Math.PI / 2, ry: rnd() * Math.PI, shadow: false });
  }
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    brazier(root, torches, Math.cos(a) * 44, Math.sin(a) * 44, look.torchColor || 0x6aff8a, look, { height: 1.8, size: 0.6, reach: 34 });
  }
  return torches;
}

// ---- Ruins of Ahn'Qiraj ----------------------------------------------------------------------------------------
// The desert under an open sky: a sand floor with sandstone paving showing through, broken walls and toppled pillars,
// obelisks carved with glyphs, the glowing crystals Ossirian is weakened at, two colossal qiraji statues by the gate of
// Ahn'Qiraj behind the boss, and dunes all around.

const AQ_R = 150;
const aqWall = (a) => AQ_R + 5 * Math.sin(3 * a + 0.2) + 3 * Math.sin(7 * a + 1.7);

function buildRuinsOfAhnQiraj(root, q, look) {
  const rnd = seeded(97);
  const torches = [];
  // Sand, with the old paving showing through.
  const tex = canvasTexture(512, 30, (ctx, s) => {
    ctx.fillStyle = '#c8a46a';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) {
      const g = 150 + rnd() * 30;
      ctx.fillStyle = `rgba(${g},${g - 30},${g - 70},0.55)`;
      ctx.fillRect(rnd() * s, rnd() * s, 30 + rnd() * 50, 20 + rnd() * 40);
    }
    for (let i = 0; i < 5000; i++) {
      const g = 170 + rnd() * 60;
      ctx.fillStyle = `rgba(${g},${g - 30},${g - 80},0.4)`;
      ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
    }
  });
  add(root, new THREE.CircleGeometry(AQ_R + 20, 72), new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 1 }), 0, 0, 0, { rx: -Math.PI / 2 });
  add(root, new THREE.CircleGeometry(520, 48), mat(0xc8a066), 0, -0.06, 0, { rx: -Math.PI / 2, shadow: false });
  const sandstone = mat(0xb08a5a);
  const darkSand = mat(0x8a6a44);
  // Dunes ringing the ruins.
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rnd() * 0.1;
    const d = aqWall(a) + 10 + rnd() * 30;
    const dune = add(root, new THREE.SphereGeometry(22 + rnd() * 18, 12, 8), mat(0xd0a86a), Math.cos(a) * d, -6, Math.sin(a) * d, { shadow: false });
    dune.scale.set(1.4, 0.45 + rnd() * 0.3, 1);
    dune.rotation.y = -a;
  }
  // The gate of Ahn'Qiraj behind the boss, two colossal qiraji statues beside it.
  const gz = -230;
  add(root, new THREE.BoxGeometry(18, 50, 14), sandstone, -26, 25, gz, { shadow: false });
  add(root, new THREE.BoxGeometry(18, 50, 14), sandstone, 26, 25, gz, { shadow: false });
  add(root, new THREE.BoxGeometry(76, 12, 16), darkSand, 0, 54, gz, { shadow: false });
  add(root, new THREE.PlaneGeometry(34, 48), mat(0x2a1a10), 0, 24, gz + 7.2, { shadow: false });
  for (const s of [-1, 1]) {
    const x = s * 70;
    add(root, new THREE.BoxGeometry(14, 8, 14), darkSand, x, 4, gz + 20);
    add(root, new THREE.CylinderGeometry(4, 5.5, 26, 8), sandstone, x, 21, gz + 20);       // the body
    add(root, new THREE.SphereGeometry(5, 10, 8), sandstone, x, 37, gz + 20);              // the head
    for (const t of [-1, 1]) add(root, new THREE.ConeGeometry(1.2, 9, 5), darkSand, x + t * 3, 42, gz + 22, { rx: -0.5, rz: t * 0.3 }); // its mandible horns
    add(root, new THREE.CylinderGeometry(0.8, 0.8, 34, 6), darkSand, x - s * 7, 17, gz + 24); // a spear
  }
  // Broken walls and toppled pillars.
  for (let i = 0; i < 22; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 50 + rnd() * 85;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.abs(x) < 20 && Math.abs(z) < 20) continue;
    if (rnd() < 0.5) add(root, new THREE.BoxGeometry(10 + rnd() * 14, 3 + rnd() * 8, 2.4), rnd() < 0.5 ? sandstone : darkSand, x, 2.5, z, { ry: rnd() * Math.PI });
    else {
      const h = 4 + rnd() * 14;
      add(root, new THREE.CylinderGeometry(1.8, 2.1, h, 10), sandstone, x, h / 2, z);
      if (rnd() < 0.5) add(root, new THREE.CylinderGeometry(1.8, 1.8, 10, 10), sandstone, x + 5, 1.8, z + 2, { rz: Math.PI / 2, ry: rnd() * Math.PI });
    }
  }
  // Obelisks carved with glyphs, and the crystals of Ossirian glowing at their feet.
  const glyph = glow(0x5ac8ff, 1.6);
  const crystal = new THREE.MeshStandardMaterial({ color: 0x7ae0ff, emissive: 0x4ac8ff, emissiveIntensity: 1.3, roughness: 0.2, transparent: true, opacity: 0.9 });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.4;
    const x = Math.cos(a) * 100;
    const z = Math.sin(a) * 100;
    const o = add(root, new THREE.CylinderGeometry(1.2, 2.4, 22, 4), darkSand, x, 11, z, { ry: Math.PI / 4 });
    for (let g = 0; g < 4; g++) add(o, new THREE.BoxGeometry(0.6, 0.6, 0.1), glyph, 0, 6 - g * 3, 1.25, { shadow: false });
    for (let c = 0; c < 4; c++) add(root, new THREE.ConeGeometry(0.6 + rnd() * 0.5, 3 + rnd() * 3, 6), crystal, x + (rnd() - 0.5) * 6, 1.5, z + (rnd() - 0.5) * 6, { rx: (rnd() - 0.5) * 0.6, rz: (rnd() - 0.5) * 0.6, shadow: false });
    lamp(root, 0x5ac8ff, 14, 26, x, 3, z);
  }
  // Braziers around the boss, burning gold.
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    brazier(root, torches, Math.cos(a) * 46, Math.sin(a) * 46, look.torchColor || 0xffb040, look, { height: 1.8, size: 0.6, reach: 30 });
  }
  return torches;
}

// ---- Hyjal Summit: the Rootspire (Bandalar) --------------------------------------------------------------------
// A round stone platform in the World Tree's roots: ringed flagstones, great roots arching over its edge, moonwell-blue
// fires, and the sleeping trees around it that Force of Nature wakes (world/bandalar.js TREANT_RING).
const ROOTSPIRE_R = 38;
function buildRootspire(root, q, look) {
  const rnd = seeded(61);
  const torches = [];
  const bark = mat(0x4a3626);
  const stone = mat(0x77706a);
  const tex = canvasTexture(512, 1, (ctx, s) => {
    const c = s / 2;
    ctx.fillStyle = '#4a4640';
    ctx.fillRect(0, 0, s, s);
    // Rings of slabs, each its own grey, with moss between them.
    for (let ring = 0; ring < 11; ring++) {
      const n = 6 + ring * 5;
      for (let k = 0; k < n; k++) {
        const g = 96 + rnd() * 34;
        ctx.fillStyle = `rgb(${g},${g - 4},${g - 12})`;
        ctx.beginPath();
        const a0 = ((k + 0.03) / n) * Math.PI * 2 + ring;
        const a1 = ((k + 0.97) / n) * Math.PI * 2 + ring;
        ctx.arc(c, c, (ring + 0.95) * (c / 11), a0, a1);
        ctx.arc(c, c, (ring + 0.05) * (c / 11), a1, a0, true);
        ctx.fill();
      }
    }
    for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(70,${100 + rnd() * 40},60,0.35)`; ctx.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 4, 2 + rnd() * 4); }
  });
  add(root, new THREE.CircleGeometry(ROOTSPIRE_R + 2, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), 0, 0, 0, { rx: -Math.PI / 2 });
  add(root, new THREE.CylinderGeometry(ROOTSPIRE_R + 3, ROOTSPIRE_R + 5, 4, 64, 1, true), stone, 0, -1.9, 0, { shadow: false });
  add(root, new THREE.TorusGeometry(ROOTSPIRE_R + 2, 0.7, 6, 64), stone, 0, 0.1, 0, { rx: Math.PI / 2 });
  add(root, new THREE.CircleGeometry(320, 48), mat(0x2e2a1e), 0, -3.8, 0, { rx: -Math.PI / 2, shadow: false });
  // The roots: half rings that rise from below the platform and arch over its edge.
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.2;
    const size = 9 + rnd() * 6;
    add(root, new THREE.TorusGeometry(size, 1.1 + rnd() * 0.7, 7, 18, Math.PI), bark, Math.cos(a) * (ROOTSPIRE_R + 7), -3, Math.sin(a) * (ROOTSPIRE_R + 7), { ry: -a + Math.PI / 2 + (rnd() - 0.5) * 0.7, rz: (rnd() - 0.5) * 0.3 });
  }
  // The forest below the platform.
  for (let k = 0; k < 70; k++) {
    const a = rnd() * Math.PI * 2;
    const r = ROOTSPIRE_R + 18 + rnd() * 110;
    const h = 12 + rnd() * 16;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    add(root, new THREE.CylinderGeometry(0.6, 1.3, h, 6), bark, x, h / 2 - 4, z, { shadow: false });
    add(root, new THREE.ConeGeometry(4 + rnd() * 3, h * 0.8, 7), mat(k % 3 ? 0x2a4a2c : 0x3a5230), x, h * 0.85 - 2, z, { shadow: false });
  }
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    brazier(root, torches, Math.cos(a) * (ROOTSPIRE_R - 0.5), Math.sin(a) * (ROOTSPIRE_R - 0.5), look.torchColor, look, { height: 1.8, size: 0.5, reach: 30 });
  }
  return torches;
}

// ---- Hyjal Summit's other wings --------------------------------------------------------------------------------
// Three more round rooms, one a wing. Their looks follow the wings' descriptions and the few pictures of them: shapes,
// not Blizzard's own scenery.
//
// The Undergrove: a drowned hollow, a low island of mud and moss in still green water, dead leaning trees.
const UNDERGROVE_R = 40;
const UNDERGROVE_SHORE = 26; // the island's edge; past it you stand in the water (encounters: waterAt)
function buildUndergrove(root, q, look) {
  const rnd = seeded(73);
  const torches = [];
  const bark = mat(0x3a332c);
  const moss = mat(0x46543a);
  const tex = canvasTexture(512, 5, (ctx, s) => {
    ctx.fillStyle = '#3e4230';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1500; i++) {
      const g = 50 + rnd() * 34;
      ctx.fillStyle = `rgba(${g * 0.95},${g * 1.05},${g * 0.7},0.4)`;
      ctx.beginPath(); ctx.ellipse(rnd() * s, rnd() * s, 3 + rnd() * 16, 2 + rnd() * 8, rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
  });
  const ground = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
  add(root, new THREE.CircleGeometry(170, 48), ground, 0, -0.5, 0, { rx: -Math.PI / 2 });
  add(root, new THREE.CylinderGeometry(UNDERGROVE_SHORE - 1, UNDERGROVE_SHORE + 1.5, 0.5, 56), ground, 0, -0.25, 0);
  // The water, over your ankles.
  const water = new THREE.MeshStandardMaterial({ color: 0x4a6a58, transparent: true, opacity: 0.72, roughness: 0.12, metalness: 0.25, depthWrite: false });
  add(root, new THREE.RingGeometry(UNDERGROVE_SHORE, 170, 64), water, 0, 0.1, 0, { rx: -Math.PI / 2, shadow: false });
  for (let k = 0; k < 9; k++) {
    const a = rnd() * Math.PI * 2;
    const r = 8 + rnd() * 15;
    add(root, new THREE.CircleGeometry(1.2 + rnd() * 1.8, 18), water, Math.cos(a) * r, 0.03, Math.sin(a) * r, { rx: -Math.PI / 2, shadow: false });
  }
  // Dead trees, leaning, their branches like spikes.
  for (let k = 0; k < 64; k++) {
    const a = rnd() * Math.PI * 2;
    const r = UNDERGROVE_R + 4 + rnd() * 95;
    const h = 14 + rnd() * 18;
    const tree = new THREE.Group();
    add(tree, new THREE.CylinderGeometry(0.25, 1.1 + rnd() * 0.8, h, 6), bark, 0, h / 2, 0, { shadow: r < 60 });
    for (let b = 0; b < 6; b++) {
      const len = 2.5 + rnd() * 4;
      const t = rnd() * Math.PI * 2;
      add(tree, new THREE.ConeGeometry(0.22, len, 5), bark, Math.cos(t) * len * 0.4, h * (0.45 + rnd() * 0.5), Math.sin(t) * len * 0.4, { rx: Math.sin(t) * 1.1, rz: -Math.cos(t) * 1.1, shadow: false });
    }
    tree.position.set(Math.cos(a) * r, -0.6, Math.sin(a) * r);
    tree.rotation.set((rnd() - 0.5) * 0.45, rnd() * 6, (rnd() - 0.5) * 0.45);
    root.add(tree);
  }
  // Fallen trunks and mossy stones along the shore, reeds in the shallows.
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + rnd() * 0.5;
    const r = UNDERGROVE_R - 3 + rnd() * 8;
    add(root, new THREE.CylinderGeometry(0.7, 1, 12 + rnd() * 6, 7), bark, Math.cos(a) * r, 0.4, Math.sin(a) * r, { rz: Math.PI / 2, ry: a + Math.PI / 2 + (rnd() - 0.5) });
    add(root, new THREE.DodecahedronGeometry(1.2 + rnd() * 1.6), moss, Math.cos(a + 0.3) * (r + 1), 0.2, Math.sin(a + 0.3) * (r + 1), { ry: rnd() * 3 });
  }
  for (let k = 0; k < 90; k++) {
    const a = rnd() * Math.PI * 2;
    const r = UNDERGROVE_SHORE + 1 + rnd() * 16;
    add(root, new THREE.ConeGeometry(0.07, 1.4 + rnd() * 1.2, 4), moss, Math.cos(a) * r, 0.7, Math.sin(a) * r, { rx: (rnd() - 0.5) * 0.4, rz: (rnd() - 0.5) * 0.4, shadow: false });
  }
  for (let k = 0; k < 7; k++) {
    const a = ((k + 0.5) / 7) * Math.PI * 2;
    brazier(root, torches, Math.cos(a) * UNDERGROVE_SHORE, Math.sin(a) * UNDERGROVE_SHORE, look.torchColor, look, { height: 1.6, size: 0.4, reach: 28 });
  }
  return torches;
}

// Something of the night elves' stonework, for the labyrinth and the peaks: a pillar, whole or broken, and an arch.
function pillar(root, stone, x, z, h, { broken = false, r = 0.9 } = {}) {
  add(root, new THREE.CylinderGeometry(r * 1.35, r * 1.5, 0.9, 10), stone, x, 0.45, z);
  add(root, new THREE.CylinderGeometry(r * 0.85, r, h, 10), stone, x, h / 2, z);
  if (broken) add(root, new THREE.ConeGeometry(r * 0.85, 0.9, 7), stone, x, h + 0.3, z, { rz: 0.35 });
  else add(root, new THREE.CylinderGeometry(r * 1.4, r * 0.9, 0.8, 10), stone, x, h + 0.35, z);
}
function archway(root, stone, x, z, facing, size, trim) {
  const g = new THREE.Group();
  pillar(g, stone, -size, 0, size * 1.5);
  pillar(g, stone, size, 0, size * 1.5);
  add(g, new THREE.TorusGeometry(size, 0.55, 8, 24, Math.PI), stone, 0, size * 1.5 + 0.6, 0);
  add(g, new THREE.TorusGeometry(size * 0.86, 0.12, 6, 24, Math.PI), trim, 0, size * 1.5 + 0.6, 0.3, { shadow: false });
  g.position.set(x, 0, z);
  g.rotation.y = facing;
  root.add(g);
}

// The Verdant Labyrinth: a round lawn among overgrown night elf ruins, domes and arches, tall pines behind.
const LABYRINTH_R = 40;
function buildVerdantLabyrinth(root, q, look) {
  const rnd = seeded(79);
  const torches = [];
  const stone = mat(0x8a8898);
  const roof = mat(0x4a4a78);
  const bark = mat(0x4a3626);
  const trim = mat(0xb8a060, { metalness: 0.5, roughness: 0.4 });
  const tex = canvasTexture(512, 4, (ctx, s) => {
    ctx.fillStyle = '#3c5a30';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 4200; i++) { ctx.fillStyle = `rgba(${50 + rnd() * 50},${84 + rnd() * 66},${36 + rnd() * 30},0.5)`; ctx.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 2, 3 + rnd() * 6); }
  });
  add(root, new THREE.CircleGeometry(190, 48), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }), 0, 0, 0, { rx: -Math.PI / 2 });
  // A broken ring of flagstones sunk in the grass.
  for (let k = 0; k < 40; k++) {
    if (rnd() < 0.3) continue;
    const a = (k / 40) * Math.PI * 2;
    add(root, new THREE.BoxGeometry(2.6, 0.12, 1.7), stone, Math.cos(a) * 21, 0.03, Math.sin(a) * 21, { ry: -a + Math.PI / 2 + (rnd() - 0.5) * 0.2, shadow: false });
  }
  // The ruins around the lawn: arches, pillars between them, and domed shrines behind.
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.2;
    const at = (r, da = 0) => [Math.cos(a + da) * r, Math.sin(a + da) * r];
    if (k % 2) archway(root, stone, ...at(LABYRINTH_R + 5), -a - Math.PI / 2, 5, trim);
    else {
      const [x, z] = at(LABYRINTH_R + 16);
      add(root, new THREE.CylinderGeometry(7, 7.8, 9, 12), stone, x, 4.5, z);
      add(root, new THREE.SphereGeometry(7.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), roof, x, 9, z);
      add(root, new THREE.TorusGeometry(7.5, 0.35, 6, 24), trim, x, 9, z, { rx: Math.PI / 2, shadow: false });
      add(root, new THREE.ConeGeometry(0.5, 5, 8), trim, x, 18.5, z, { shadow: false });
      add(root, new THREE.CircleGeometry(2.4, 16), mat(0x14101c), x - Math.cos(a) * 7.7, 3, z - Math.sin(a) * 7.7, { ry: -a - Math.PI / 2, shadow: false });
    }
    pillar(root, stone, ...at(LABYRINTH_R + 2, 0.32), 5 + rnd() * 5, { broken: rnd() < 0.6 });
  }
  // Ferns and bushes at the edge, then the pines.
  for (let k = 0; k < 70; k++) {
    const a = rnd() * Math.PI * 2;
    const r = LABYRINTH_R - 8 + rnd() * 22;
    add(root, new THREE.IcosahedronGeometry(0.5 + rnd() * 1.1, 0), mat(k % 2 ? 0x3e6a34 : 0x557f3a), Math.cos(a) * r, 0.3, Math.sin(a) * r, { ry: rnd() * 3, shadow: false });
  }
  for (let k = 0; k < 85; k++) {
    const a = rnd() * Math.PI * 2;
    const r = LABYRINTH_R + 27 + rnd() * 95;
    const h = 24 + rnd() * 26;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    add(root, new THREE.CylinderGeometry(0.5, 1.2, h, 6), bark, x, h / 2, z, { shadow: false });
    for (let c = 0; c < 3; c++) add(root, new THREE.ConeGeometry(5.5 - c * 1.4, h * 0.34, 7), mat(k % 3 ? 0x2c4e34 : 0x3a5e3a), x, h * (0.45 + c * 0.22), z, { shadow: false });
  }
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    brazier(root, torches, Math.cos(a) * (LABYRINTH_R - 3), Math.sin(a) * (LABYRINTH_R - 3), look.torchColor, look, { height: 2, size: 0.45, reach: 28 });
  }
  return torches;
}

// The Southern Peaks: a great round moonwell with a carved gold rim, level with the snow, a broken arch over it, a
// ruined tower and snowy pines.
const PEAKS_R = 40;
function buildSouthernPeaks(root, q, look) {
  const rnd = seeded(83);
  const torches = [];
  const stone = mat(0x9a98a8);
  const gold = mat(0xc8a050, { metalness: 0.6, roughness: 0.35 });
  const snow = mat(0xdfe6f2);
  const bark = mat(0x4a3c34);
  const tex = canvasTexture(256, 8, (ctx, s) => {
    ctx.fillStyle = '#d8e0ec';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 500; i++) { const g = 205 + rnd() * 45; ctx.fillStyle = `rgba(${g - 6},${g - 2},${g},0.4)`; ctx.beginPath(); ctx.arc(rnd() * s, rnd() * s, 2 + rnd() * 12, 0, Math.PI * 2); ctx.fill(); }
  });
  add(root, new THREE.CircleGeometry(190, 48), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), 0, -0.04, 0, { rx: -Math.PI / 2 });
  // The moonwell: water lit from below, the rim, and the moon's phases carved around it.
  add(root, new THREE.CircleGeometry(22, 64), new THREE.MeshStandardMaterial({ color: 0x5a7ac0, emissive: 0x2a4a9a, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.2 }), 0, 0, 0, { rx: -Math.PI / 2 });
  add(root, new THREE.RingGeometry(22, 25, 72), stone, 0, 0.02, 0, { rx: -Math.PI / 2 });
  for (const r of [22, 25]) add(root, new THREE.TorusGeometry(r, 0.16, 6, 90), gold, 0, 0.04, 0, { rx: Math.PI / 2, shadow: false });
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    add(root, new THREE.TorusGeometry(0.85, 0.16, 5, 16, Math.PI * (0.8 + (k % 4) * 0.4)), gold, Math.cos(a) * 23.5, 0.06, Math.sin(a) * 23.5, { rx: Math.PI / 2, rz: a, shadow: false });
  }
  // The arch: two carved columns, its crown broken off in the middle.
  for (const side of [-1, 1]) {
    pillar(root, stone, side * 13, -31, 15, { r: 1.6 });
    add(root, new THREE.TorusGeometry(13, 1.1, 8, 14, Math.PI * 0.38), stone, 0, 15.8, -31, side > 0 ? {} : { ry: Math.PI });
    add(root, new THREE.TorusGeometry(11.6, 0.2, 6, 14, Math.PI * 0.36), gold, 0, 15.8, -31, side > 0 ? { shadow: false } : { ry: Math.PI, shadow: false });
  }
  for (let k = 0; k < 5; k++) add(root, new THREE.DodecahedronGeometry(1 + rnd()), stone, -4 + k * 2.2, 0.4, -32 + rnd() * 3, { ry: rnd() * 3, rx: rnd() });
  // The ruined tower.
  add(root, new THREE.CylinderGeometry(6, 7.4, 26, 12, 1, true), mat(0x86849a, { side: THREE.DoubleSide }), 48, 13, -34);
  add(root, new THREE.TorusGeometry(6.2, 0.6, 6, 20, Math.PI * 1.4), stone, 48, 26, -34, { rx: Math.PI / 2 });
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.6; pillar(root, stone, Math.cos(a) * (PEAKS_R + 4), Math.sin(a) * (PEAKS_R + 4), 3 + rnd() * 7, { broken: rnd() < 0.7, r: 1.1 }); }
  // Snowdrifts, and pines under snow.
  for (let k = 0; k < 26; k++) {
    const a = rnd() * Math.PI * 2;
    const r = PEAKS_R + rnd() * 24;
    const drift = add(root, new THREE.SphereGeometry(3 + rnd() * 5, 10, 6), snow, Math.cos(a) * r, -0.8, Math.sin(a) * r, { shadow: false });
    drift.scale.y = 0.3;
  }
  for (let k = 0; k < 75; k++) {
    const a = rnd() * Math.PI * 2;
    const r = PEAKS_R + 12 + rnd() * 100;
    const h = 14 + rnd() * 18;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    add(root, new THREE.CylinderGeometry(0.4, 0.9, h, 6), bark, x, h / 2, z, { shadow: false });
    for (let c = 0; c < 3; c++) {
      add(root, new THREE.ConeGeometry(4.4 - c * 1.1, h * 0.32, 7), mat(0x3a5a5c), x, h * (0.38 + c * 0.24), z, { shadow: false });
      add(root, new THREE.ConeGeometry(3 - c * 0.75, h * 0.2, 7), snow, x, h * (0.46 + c * 0.24), z, { shadow: false });
    }
  }
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    brazier(root, torches, Math.cos(a) * 28, Math.sin(a) * 28, look.torchColor, look, { height: 1.8, size: 0.45, reach: 28 });
  }
  return torches;
}

export const RAID_ROOMS = {
  undergrove: { layout: roundLayout(() => UNDERGROVE_R), build: buildUndergrove },
  verdantLabyrinth: { layout: roundLayout(() => LABYRINTH_R), build: buildVerdantLabyrinth },
  southernPeaks: { layout: roundLayout(() => PEAKS_R), build: buildSouthernPeaks },
  rootspire: { layout: roundLayout(() => ROOTSPIRE_R), build: buildRootspire },
  blackwingLair: { layout: hallLayout(BWL.hx, BWL.hz), build: buildBlackwingLair },
  naxxramas: { layout: hallLayout(NAXX.hx, NAXX.hz), build: buildNaxxramas },
  ruinsOfAhnQiraj: { layout: roundLayout(aqWall), build: buildRuinsOfAhnQiraj },
};
