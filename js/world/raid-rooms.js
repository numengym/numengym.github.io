// Hyjal Summit's rooms: the Rootspire, the Undergrove, the Verdant Labyrinth and the Southern Peaks, each round. Like
// Onyxia's lair (world/lair.js) each is a layout the arena reads (heightAt, inside, clamp: the floor and the walls, for
// you, the camera and a fear) and a build of its meshes; the boss stands at the origin facing +Z, the raid around it.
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
};
