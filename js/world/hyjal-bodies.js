// The bodies of the Hyjal Summit bosses, their adds and their companions (world/hyjal-bosses.js says who wears which).
// Built from shapes, like every model here: none of them is Blizzard's. Drawn after the few pictures there are (the Ancient of
// Decay and Anara Chillwind: Warcraft Tavern's guides, https://www.warcrafttavern.com/forever/guides/hyjal-summit/) and,
// for the rest, after what the bosses are: their race, sex, title and creature type in the same guides and on
// https://warcraft.wiki.gg/wiki/Hyjal_Summit_(instance). APPROX: everybody's colours but those two's, and Gharalis's
// whole shape (an undead Wild God; no source says which animal).
//
// makeBody(names) is one target: a group holding a model per form, of which one shows (showForm). Its userData has what
// the arena reads off any target (anim, radius, height), the shown form's. animateBody plays whichever kind it is.
import * as THREE from 'three';
import { RACE_LOOKS } from './models.js';
import { raceBody } from './race-bodies.js';
import { starterOutfit } from './appearance.js';
import { buildHumanoid } from './character-body.js';
import { animateCharacter } from './characters.js';
import { animateCompanion } from './companions.js';
import { buildHunterPet } from './hunter-pets.js';
import { buildDruidForm } from './druid-forms.js';
import { animateDragon, makeDragon } from './dragon.js';
import { bone, curve, ellipsoid, eyes, finish, horn, joint, setup, wing } from './companion-shapes.js';

const mat = (color, glow = 0, o = {}) => new THREE.MeshStandardMaterial({ color, emissive: glow ? color : 0, emissiveIntensity: glow, roughness: 0.8, ...o });
const rough = (color) => mat(color, 0, { roughness: 0.95, flatShading: true });
const ghostly = (color, opacity = 0.6) => mat(color, 0.5, { transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

function piece(parent, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], scale = null) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  parent.add(m);
  return m;
}
const cone = (r, h, n = 5) => new THREE.ConeGeometry(r, h, n);
const ball = (r, n = 10) => new THREE.SphereGeometry(r, n, Math.max(6, n - 3));

// ---- night elves ----------------------------------------------------------------------------------------------

// A night elf in clothes of their own. o: { female, skin, hair: { color, style }, beard, eye, scale } and the outfit's own
// settings (world/appearance.js: pattern, cloth, pants, leather, trim, sleeves, skirt, weapon...).
function elf(o, dress = null) {
  const bodyType = o.female ? 'body2' : 'body1';
  const base = raceBody('RaceNightElf', RACE_LOOKS.RaceNightElf, bodyType);
  const look = { ...base, custom: { markings: o.markings || 'none' } };
  if (o.skin) look.skin = o.skin;
  if (o.hair !== undefined) look.hair = o.hair;
  if (o.hair) look.brows = o.hair.color;
  if (o.eye) look.eyeGlow = o.eye;
  if (o.beard) look.beard = o.beard;
  const outfit = { ...starterOutfit('RaceNightElf', o.classId || 'druid', bodyType), offhand: null, leaves: false, ...o.outfit };
  const model = buildHumanoid(look, { outfit, classId: o.classId || 'druid', bodyType });
  model.scale.setScalar(o.scale || 2.2);
  if (dress) dress(model.userData.rig, model);
  return size(model, o.scale || 2.2, 0.75, 2.25);
}
// A model's reach and height in yards, from its scale.
function size(model, scale, radius, height) {
  model.userData.radius = radius * scale;
  model.userData.height = height * scale;
  return model;
}
// Antlers on a head: a beam and three tines a side.
function antlers(head, color = 0xd8c8a0, k = 1, glow = 0) {
  const m = mat(color, glow);
  for (const s of [-1, 1]) {
    curve(head, m, [[s * 0.07, 0.12, -0.02], [s * 0.2 * k, 0.12 + 0.2 * k, -0.1], [s * 0.3 * k, 0.12 + 0.46 * k, -0.06], [s * 0.24 * k, 0.12 + 0.66 * k, 0.02]], 0.018 * k);
    for (const [x, y, z] of [[0.17, 0.16, -0.08], [0.28, 0.36, -0.07], [0.27, 0.54, -0.02]]) horn(head, m, [s * x * k, 0.12 + y * k, z], [s * (x + 0.1) * k, 0.12 + (y + 0.16) * k, z + 0.1], 0.016 * k);
  }
}
// A cloak from the shoulders to the heels, a little open.
function cloak(j, color, trim = null, length = 1.25) {
  const cloth = mat(color, 0, { side: THREE.DoubleSide, roughness: 0.95 });
  const back = new THREE.CylinderGeometry(0.22, 0.4, length, 14, 4, true, Math.PI * 0.62, Math.PI * 0.76);
  piece(j.spine, back, cloth, [0, 0.46 - length / 2, 0.02]);
  if (trim) piece(j.spine, new THREE.CylinderGeometry(0.4, 0.405, 0.05, 14, 1, true, Math.PI * 0.62, Math.PI * 0.76), mat(trim, 0, { side: THREE.DoubleSide }), [0, 0.46 - length, 0.02]);
}
// Leaves or feathers laid over both shoulders.
function mantle(j, colors, n = 6, len = 0.26, r = 0.06) {
  for (const s of ['L', 'R']) {
    const out = s === 'L' ? 1 : -1;
    for (let k = 0; k < n; k++) piece(j[`shoulder${s}`], cone(r, len, 4), mat(colors[k % colors.length]), [out * (0.02 + (k % 3) * 0.03), 0.07 - Math.floor(k / 3) * 0.05, (k % 3 - 1) * 0.07], [(k % 3 - 1) * 0.5, 0, out * -(1.7 + Math.floor(k / 3) * 0.5)]);
  }
}
const circlet = (j, color, gem) => {
  piece(j.head, new THREE.TorusGeometry(0.135, 0.012, 6, 24), mat(color, 0.15, { metalness: 0.7, roughness: 0.3 }), [0, 0.1, 0.005], [Math.PI / 2 - 0.12, 0, 0]);
  if (gem) piece(j.head, new THREE.OctahedronGeometry(0.03), mat(gem, 1.4), [0, 0.115, 0.145]);
};
// A crescent moon of light floating behind the shoulders.
const crescent = (j, color, glow = 1.6) => piece(j.spine, new THREE.TorusGeometry(0.3, 0.03, 6, 24, Math.PI * 1.25), mat(color, glow), [0, 0.42, -0.24], [0, 0, -Math.PI * 0.12]);

const ELVES = {
  // Anara Chillwind, Priestess of the Eclipse (her picture): a pale-blue gown, dark blue-purple hair, a silver
  // circlet, red markings on her face, bronze bracers, a curved blade on her back.
  anara: () => elf({ female: true, classId: 'priest', skin: 0xb9a8d8, hair: { color: 0x3a3468, style: 'long' }, markings: 'warpaint', scale: 2.3,
    outfit: { pattern: 'robe', cloth: 0xa9cbe4, pants: 0xa9cbe4, trim: 0xd6e4f0, leather: 0x7a5a34, sleeves: 'bands', skirt: true, weapon: null } }, (j) => {
    circlet(j, 0xd8dee8, 0x8ad0ff);
    for (const s of ['L', 'R']) piece(j[`elbow${s}`], new THREE.CylinderGeometry(0.062, 0.052, 0.16, 12), mat(0xa8743a, 0, { metalness: 0.6, roughness: 0.4 }), [0, -0.18, 0]);
    const red = mat(0x9a2a3a);
    for (const s of [-1, 1]) piece(j.head, cone(0.014, 0.12, 4), red, [s * 0.06, -0.02, 0.142], [0.1, 0, Math.PI + s * 0.25]);
    cloak(j, 0x86aed2, 0xe8f0f8, 1.3);
    piece(j.spine, new THREE.TorusGeometry(0.42, 0.028, 5, 24, Math.PI * 0.9), mat(0xc8d4e4, 0.1, { metalness: 0.7, roughness: 0.3 }), [0, 0.25, -0.26], [0, 0, 0.6]);
  }),
  // Elder Minderel: an old druid of the summit, a white beard, antlers, a mantle of leaves and a gnarled staff.
  minderel: () => elf({ skin: 0x8a78b8, hair: { color: 0xd8dce0, style: 'long' }, beard: 0xd8dce0, scale: 2.3,
    outfit: { cloth: 0x33502c, pants: 0x2c4426, trim: 0xb08a3a, leather: 0x5b4930, leaves: true, weapon: '2h8' } }, (j) => {
    antlers(j.head, 0xcdb88a, 0.9);
    mantle(j, [0x4f7a34, 0x7a9a3a, 0x35562a]);
    cloak(j, 0x2a4224, 0xb08a3a);
  }),
  // Tracker Stillwind: a ranger in dark leathers and a hood, a sword in each hand, his bow on his back. Fire or frost on
  // the blades by the armaments he carries.
  stillwindFire: () => stillwind(0xff7a20),
  stillwindFrost: () => stillwind(0x6ac8ff),
  // The Council of Thorns.
  mave: () => elf({ female: true, skin: 0xa994cc, hair: { color: 0x3a8a5a, style: 'long' }, scale: 2.1,
    outfit: { pattern: 'robe', cloth: 0x4a7a4a, pants: 0x4a7a4a, trim: 0xd8c87a, sleeves: 'bell', skirt: true, weapon: '2h8' } }, (j) => {
    for (let k = 0; k < 9; k++) piece(j.head, ball(0.028, 7), mat([0xf0a0c0, 0xffe08a, 0xffffff][k % 3], 0.2), [Math.sin(k * 0.7 - 2.8) * 0.13, 0.125, Math.cos(k * 0.7 - 2.8) * 0.13]); // a wreath of flowers
    mantle(j, [0x6aa04a, 0x4a7a34], 6, 0.2, 0.05);
  }),
  baelin: () => elf({ skin: 0x7d6bb0, hair: { color: 0x2a4a3a, style: 'braid' }, scale: 2.2,
    outfit: { pattern: 'vest', cloth: 0x5a4030, pants: 0x3c3028, trim: 0x8a9a5a, sleeves: 'none', skirt: false, bootHeight: 0.27, weapon: 5, offhand: 5 } }, (j) => {
    mantle(j, [0x4a3826, 0x6a5036], 6, 0.24, 0.07);
    for (let k = 0; k < 5; k++) piece(j.spine, cone(0.018, 0.09, 4), mat(0xe8dcc0), [(k - 2) * 0.05, 0.38 - Math.abs(k - 2) * -0.012, 0.17], [Math.PI, 0, 0]); // a necklace of claws
  }),
  starsong: () => elf({ female: true, classId: 'priest', skin: 0xc4b4e4, hair: { color: 0xe8ecff, style: 'long' }, scale: 2.1,
    outfit: { pattern: 'robe', cloth: 0x2c2f6e, pants: 0x2c2f6e, trim: 0xaebcff, sleeves: 'bell', skirt: true, weapon: '2h8' } }, (j) => {
    circlet(j, 0xe0e4ff, 0xb090ff);
    crescent(j, 0xaec4ff);
    for (let k = 0; k < 14; k++) piece(j.hips, ball(0.012, 6), mat(0xdfe6ff, 1.6), [Math.sin(k * 2.4) * 0.27, -0.12 - (k / 14) * 0.6, Math.cos(k * 2.4) * 0.19]); // stars on her gown
  }),
  sendariel: () => elf({ skin: 0x6f7fb0, hair: { color: 0xb8c0a8, style: 'long' }, beard: 0xb8c0a8, scale: 2.3,
    outfit: { cloth: 0x5a4a2c, pants: 0x4a3c24, trim: 0x7a9a4a, leather: 0x4a3626, weapon: '2h8' } }, (j) => {
    const bark = rough(0x5a4028);
    for (const s of ['L', 'R']) { // shoulders of bark with shoots on them
      piece(j[`shoulder${s}`], new THREE.DodecahedronGeometry(0.15, 0), bark, [0, 0.06, 0], [0, 0, 0], [1.2, 0.7, 1.1]);
      for (let k = 0; k < 3; k++) piece(j[`shoulder${s}`], cone(0.03, 0.22, 4), mat(0x6a9a3a), [(k - 1) * 0.07, 0.2, 0], [0, 0, (k - 1) * -0.5]);
    }
    antlers(j.head, 0x5a4028, 0.7);
    cloak(j, 0x3a4a24, null);
  }),
  // Valdrus Blackthorne, the Wild King, as an elf: black leathers and thorns, a great crown of antlers glowing green.
  valdrus: () => elf({ skin: 0x5c4f92, hair: { color: 0x14181c, style: 'long' }, eye: 0x9aff6a, scale: 2.6,
    outfit: { cloth: 0x1c2620, pants: 0x18201c, trim: 0x5a8a3a, leather: 0x241c18, weapon: '2h8' } }, (j) => {
    antlers(j.head, 0x2c2a22, 1.35, 0.05);
    const thorn = mat(0x1a1612);
    for (let k = 0; k < 7; k++) piece(j.head, cone(0.02, 0.16, 4), thorn, [Math.sin(k * 0.9) * 0.13, 0.17, Math.cos(k * 0.9) * 0.13], [Math.cos(k * 0.9) * 0.4, 0, -Math.sin(k * 0.9) * 0.4]);
    mantle(j, [0x1e2a20, 0x2e4a2a], 9, 0.34, 0.06);
    cloak(j, 0x141c18, 0x5a8a3a, 1.35);
    piece(j.spine, ball(0.045), mat(0x8aff5a, 1.8), [0, 0.34, 0.17]);
  }),
  // Sylvestris Dusksong: an archer of the Sentinels, dusk-purple mail, a bow in hand. Kneeling is her bowing her head
  // on one knee (kneel, below).
  sylvestris: () => sylvestris(),
  sylvestrisKneeling: () => kneel(sylvestris()),
  // Vaelorian the Sightless, a demon hunter: bare-chested, green runes, a blindfold over burning eyes, horns, warglaives.
  vaelorian: () => demonHunter(false),
  vaelorianDemon: () => demonHunter(true),
  // The elven adds.
  archer: () => elf({ female: true, classId: 'hunter', scale: 1.3, hair: { color: 0x4a6ab0, style: 'ponytail' }, outfit: { cloth: 0x5a4a7a, trim: 0xb0b8c8, weapon: 'bow' } }),
  huntress: () => elf({ female: true, classId: 'warrior', scale: 1.4, hair: { color: 0x3a8a8a, style: 'braid' }, outfit: { cloth: 0x4a3a6a, pants: 0x3a3050, trim: 0xb8c0d0, weapon: 5, offhand: 'buckler' } }, (j) => mantle(j, [0x9aa4b8], 3, 0.2, 0.06)),
  sentinel: () => elf({ female: true, classId: 'warrior', scale: 1.3, hair: { color: 0x2a3a6a, style: 'ponytail' }, outfit: { cloth: 0x2a3040, pants: 0x222834, trim: 0x8a94a8, weapon: '2h6' } }),
  talon: () => elf({ scale: 1.4, hair: { color: 0x1c1c24, style: 'long' }, outfit: { cloth: 0x2a2a3a, pants: 0x242430, trim: 0x6a6a8a, weapon: '2h8' } }, (j) => { mantle(j, [0x1c1c28, 0x34344a], 9, 0.36, 0.07); cloak(j, 0x1a1a26, null); }),
  // A dryad: a night elf woman's body on a doe's.
  dryad: () => elf({ female: true, scale: 1.4, skin: 0xb89ad8, hair: { color: 0x5a9a4a, style: 'long' }, outfit: { pattern: 'vest', cloth: 0x4a7a3a, pants: 0x9a6a3a, trim: 0xb0c86a, sleeves: 'none', skirt: false, weapon: null } }, (j) => {
    const hide = mat(0x9a6a3a);
    piece(j.hips, new THREE.CapsuleGeometry(0.17, 0.5, 4, 10), hide, [0, -0.03, -0.42], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) piece(j.hips, new THREE.CylinderGeometry(0.07, 0.035, 0.88, 6), hide, [s * 0.11, -0.48, -0.7], [0.1, 0, 0]);
    piece(j.hips, cone(0.05, 0.18), mat(0xf0e4cc), [0, 0.05, -0.88], [-2.2, 0, 0]);
  }),
};

function stillwind(glow) {
  return elf({ classId: 'rogue', skin: 0x8f82bc, hair: { color: 0x5a7ab0, style: 'long' }, scale: 2.2,
    outfit: { pattern: 'vest', cloth: 0x3a4438, pants: 0x2c342c, leather: 0x2a241e, trim: 0x8a8f98, sleeves: 'bands', bootHeight: 0.29, weapon: 9, offhand: 9 } }, (j) => {
    cloak(j, 0x2c3a34, 0x8a8f98, 1.15);
    piece(j.head, new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), mat(0x2c3a34, 0, { side: THREE.DoubleSide }), [0, 0.03, -0.05], [-0.6, 0, 0], [0.95, 1.1, 1.05]); // the hood
    piece(j.spine, new THREE.TorusGeometry(0.5, 0.02, 5, 20, Math.PI * 0.8), mat(0x6a4a2a), [0.05, 0.2, -0.27], [0, 0, 0.9]); // the bow
    for (const w of [j.weaponR, j.weaponL]) if (w) piece(w, new THREE.BoxGeometry(0.05, 0.13, 0.7), mat(glow, 1.8, { transparent: true, opacity: 0.55, depthWrite: false }), [0, 0, 0.5]); // the armaments
  });
}
function sylvestris() {
  return elf({ female: true, classId: 'hunter', skin: 0xb7a0dc, hair: { color: 0x6a5ac0, style: 'ponytail' }, scale: 2.1,
    outfit: { cloth: 0x4a3a78, pants: 0x322850, leather: 0x2c2434, trim: 0xc0c8dc, weapon: 'bow' } }, (j) => {
    circlet(j, 0xd0d8ec, 0xb08aff);
    mantle(j, [0x9aa4c0, 0x5a4a8a], 6, 0.24, 0.06);
    cloak(j, 0x3a2e62, 0xc0c8dc, 1.1);
  });
}
// On one knee, head bowed: the legs folded, the whole body lower. still: animateBody leaves the pose alone.
function kneel(model) {
  const { rig: j, body } = model.userData;
  j.thighL.rotation.x = -1.45; j.kneeL.rotation.x = 1.5;
  j.thighR.rotation.x = 0.1; j.kneeR.rotation.x = 1.55;
  j.spine.rotation.x = 0.35; j.head.rotation.x = 0.4;
  for (const s of ['L', 'R']) { j[`shoulder${s}`].rotation.x = -0.6; j[`elbow${s}`].rotation.x = -0.9; }
  body.position.y = -0.46;
  model.userData.still = true;
  return model;
}
function demonHunter(demon) {
  const scale = demon ? 2.8 : 2.2;
  return elf({ classId: 'rogue', skin: demon ? 0x3a2a52 : 0x8a6fc0, hair: demon ? null : { color: 0x1c2438, style: 'long' }, eye: 0x7aff3a, scale,
    outfit: { pattern: 'harness', cloth: 0x2a2030, pants: demon ? 0x201828 : 0x3a2a4a, leather: 0x2a1c1a, trim: 0x6a8a3a, sleeves: 'none', bootHeight: 0.2, weapon: null } }, (j) => {
    const fel = mat(0x6aff2a, 1.8);
    if (!demon) piece(j.head, new THREE.CylinderGeometry(0.15, 0.15, 0.06, 18, 1, true), mat(0x5a1a2a, 0, { side: THREE.DoubleSide }), [0, 0.03, 0.02]); // the blindfold
    const k = demon ? 1.5 : 0.8;
    for (const s of [-1, 1]) {
      curve(j.head, rough(0x2a201c), [[s * 0.08, 0.12, 0.05], [s * 0.18 * k, 0.24 * k, 0.02], [s * 0.2 * k, 0.4 * k, -0.1], [s * 0.1 * k, 0.5 * k, -0.18]], 0.028 * k);
      for (let i = 0; i < 4; i++) piece(j.spine, new THREE.BoxGeometry(0.014, 0.09, 0.014), fel, [s * (0.05 + (i % 2) * 0.05), 0.14 + i * 0.075, 0.165], [0, 0, s * (i % 2 ? 0.6 : -0.5)]); // the runes
    }
    if (demon) for (const s of [-1, 1]) {
      const w = wing(j.spine, rough(0x2a1a34), s, { bat: true, size: 1.9 });
      w.position.set(s * 0.08, 0.4, -0.14);
      w.rotation.set(0.2, s * 0.35, s * 0.25);
    }
    // The warglaives: a crescent blade through each fist, its back to the arm, edged in fel light.
    const blade = new THREE.Shape();
    blade.moveTo(-0.72, 0.1); blade.quadraticCurveTo(0, -0.42, 0.72, 0.1); blade.quadraticCurveTo(0, -0.12, -0.72, 0.1);
    const edge = new THREE.Shape();
    edge.moveTo(-0.72, 0.1); edge.quadraticCurveTo(0, -0.47, 0.72, 0.1); edge.quadraticCurveTo(0, -0.42, -0.72, 0.1);
    for (const s of ['L', 'R']) {
      const g = joint(j[`wrist${s}`], [0, -0.02, 0.05]);
      g.rotation.y = Math.PI / 2;
      piece(g, new THREE.ExtrudeGeometry(blade, { depth: 0.02, bevelEnabled: false }), mat(0xa8c0ac, 0.1, { metalness: 0.7, roughness: 0.3 }), [0, 0.02, -0.01]);
      piece(g, new THREE.ExtrudeGeometry(edge, { depth: 0.024, bevelEnabled: false }), fel, [0, 0.02, -0.012]);
    }
  });
}

// ---- hulks: trees, stone and swamp on the Brute's rig ------------------------------------------------------------------

// A heavy body of rough lumps on the Brute's joints, so that it walks, swings and falls as he does. o: { skin, dark, arm,
// leg, chest, geo } (thickness factors; geo: the lumps' geometry), dress(j, lump): its own pieces.
function hulk(makeBrute, scale, o, dress) {
  const model = makeBrute();
  model.traverse((x) => { if (x.isMesh) x.visible = false; });
  const j = model.userData.rig;
  const skin = o.material || rough(o.skin);
  const dark = rough(o.dark);
  const geo = o.geo || (() => new THREE.DodecahedronGeometry(1, 1));
  const lump = (parent, material, pos, sc, rot) => piece(parent, geo(), material, pos, rot, sc);
  const A = o.arm || 1, L = o.leg || 1, C = o.chest || 1;
  lump(j.hips, skin, [0, 0, 0], [0.24 * C, 0.2, 0.2 * C]);
  lump(j.spine, skin, [0, 0.3, 0.02], [0.36 * C, 0.34, 0.27 * C]);
  for (const s of ['L', 'R']) {
    lump(j[`thigh${s}`], skin, [0, -0.2, 0], [0.12 * L, 0.27, 0.13 * L]);
    lump(j[`knee${s}`], dark, [0, -0.18, 0], [0.11 * L, 0.24, 0.12 * L]);
    lump(j[`ankle${s}`], dark, [0, -0.03, 0.07], [0.13 * L, 0.07, 0.2 * L]);
    lump(j[`shoulder${s}`], skin, [0, -0.1, 0], [0.13 * A, 0.24, 0.14 * A]);
    lump(j[`elbow${s}`], skin, [0, -0.13, 0], [0.13 * A, 0.24, 0.14 * A]);
    lump(j[`wrist${s}`], dark, [0, -0.08, 0.02], [0.13 * A, 0.15, 0.13 * A]);
  }
  dress(j, lump);
  model.scale.setScalar(scale);
  return size(model, scale, o.radius || 0.85, o.height || 2.2);
}
const glowEyes = (j, color, x = 0.07, y = 0.04, z = 0.16, r = 0.03) => { for (const s of [-1, 1]) piece(j.head, ball(r, 8), mat(color, 2.4), [s * x, y, z]); };

const HULKS = {
  // The Ancient of Decay (his picture): a huge walking tree of dark bark, hunched, rust-red and orange foliage like a mane
  // over his shoulders and arms, club-like fists, white eyes, broken branches on his back.
  ancient: (brute) => hulk(brute, 4.2, { skin: 0x3a2a20, dark: 0x2a1e18, arm: 1.5, leg: 1.5, chest: 1.15, radius: 0.8, height: 2.3 }, (j, lump) => {
    const bark = rough(0x3a2a20);
    const leaves = [rough(0xa8401c), rough(0xc8662a), rough(0x7a2c18)];
    lump(j.head, bark, [0, 0, 0.05], [0.15, 0.2, 0.15]);
    piece(j.head, cone(0.07, 0.36, 6), bark, [0, -0.2, 0.12], [Math.PI - 0.2, 0, 0]); // a beard of root
    glowEyes(j, 0xffffff, 0.065, 0.05, 0.18, 0.028);
    for (let k = 0; k < 22; k++) { // the mane
      const a = (k / 22) * Math.PI * 2;
      lump(j.spine, leaves[k % 3], [Math.sin(a) * 0.4, 0.5 + (k % 3) * 0.07, Math.cos(a) * 0.24 - 0.12], [0.13, 0.11, 0.13], [k, k * 2, 0]);
    }
    for (const s of ['L', 'R']) for (let k = 0; k < 9; k++) lump(j[k < 5 ? `shoulder${s}` : `elbow${s}`], leaves[k % 3], [Math.sin(k * 2.4) * 0.17, 0.05 - (k % 5) * 0.08, Math.cos(k * 2.4) * 0.16], [0.1, 0.08, 0.1], [k, 0, k]);
    for (let k = 0; k < 6; k++) piece(j.spine, new THREE.CylinderGeometry(0.02, 0.055, 0.42 + (k % 3) * 0.14, 5), bark, [(k - 2.5) * 0.12, 0.74, -0.24], [-0.7 + (k % 2) * 0.3, 0, (2.5 - k) * 0.22]);
    for (const s of ['L', 'R']) for (let k = 0; k < 4; k++) piece(j[`wrist${s}`], cone(0.04, 0.22, 5), bark, [(k - 1.5) * 0.07, -0.2, 0.08], [Math.PI - 0.4, 0, 0]);
    for (let k = 0; k < 7; k++) piece(j.spine, new THREE.SphereGeometry(0.06, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xc8b05a, 0.15), [Math.sin(k * 2.1) * 0.33, 0.12 + (k % 4) * 0.09, 0.2 + (k % 2) * 0.06]); // mushrooms: the decay
  }),
  // Basaltus the Colossus: a mountain giant of grey stone, moss and crystal on his shoulders.
  basaltus: (brute) => hulk(brute, 4.0, { skin: 0x7a7672, dark: 0x57534f, arm: 1.55, leg: 1.35, chest: 1.25, radius: 0.8, geo: () => new THREE.DodecahedronGeometry(1, 0) }, (j, lump) => {
    const stone = rough(0x7a7672);
    const moss = rough(0x5a7a3a);
    lump(j.head, stone, [0, 0, 0.03], [0.16, 0.17, 0.15]);
    lump(j.head, stone, [0, -0.12, 0.09], [0.14, 0.08, 0.1]);
    piece(j.head, new THREE.BoxGeometry(0.26, 0.05, 0.08), rough(0x57534f), [0, 0.09, 0.14]);
    glowEyes(j, 0xffc860, 0.06, 0.035, 0.16, 0.022);
    for (const s of ['L', 'R']) {
      lump(j[`shoulder${s}`], stone, [0, 0.1, 0], [0.24, 0.18, 0.22]);
      lump(j[`shoulder${s}`], moss, [0, 0.22, 0], [0.2, 0.07, 0.18]);
      for (let k = 0; k < 3; k++) piece(j[`shoulder${s}`], cone(0.05, 0.3 - k * 0.05, 5), mat(0x7ab8d8, 0.7), [(k - 1) * 0.08, 0.32, -0.04], [-0.3, 0, (k - 1) * -0.35]);
    }
    for (let k = 0; k < 5; k++) lump(j.spine, k % 2 ? stone : moss, [Math.sin(k * 2) * 0.2, 0.3 + k * 0.08, -0.24], [0.15, 0.1, 0.11]);
  }),
  // Old Gloomlurker, a lurker of the mist: a stooped mound of peat and hanging weed, arms to the ground, fog about it.
  gloomlurker: (brute) => lurker(brute, 3.9, 0x3c4a44, 0x8affd0),
  foglurker: (brute) => lurker(brute, 2.4, 0x4a5854, 0xb0ffe0),
  // The Mist-Forgotten Horror: the same peat, thinner, violet.
  horror: (brute) => lurker(brute, 1.9, 0x3a3048, 0xc88aff),
  // Bandalar's Treant again, for Sendariel's Force of Nature and the Time-Lost Battalion's saplings.
  treant: (brute) => tree(brute, 1.7, 0x5a4026, [0x4a7a34, 0x35562a]),
  sapling: (brute) => tree(brute, 1.1, 0x6a5030, [0x7aa84a, 0x5a8a3a]),
};
function lurker(brute, scale, color, eye) {
  return hulk(brute, scale, { skin: color, dark: 0x232c28, arm: 1.35, leg: 1.15, chest: 1.25, radius: 0.8, height: 2.1, geo: () => new THREE.IcosahedronGeometry(1, 1) }, (j, lump) => {
    const peat = rough(color);
    const weed = rough(0x4f6a44);
    lump(j.head, peat, [0, -0.02, 0.06], [0.17, 0.15, 0.18]);
    glowEyes(j, eye, 0.075, 0.02, 0.21, 0.032);
    piece(j.head, new THREE.BoxGeometry(0.2, 0.02, 0.03), mat(0x0c100e), [0, -0.075, 0.22]);
    lump(j.spine, peat, [0, 0.52, -0.16], [0.34, 0.24, 0.28]); // the hump
    for (let k = 0; k < 34; k++) piece(j.spine, cone(0.03, 0.42 + (k % 4) * 0.12, 4), weed, [Math.sin(k * 0.7) * 0.43, 0.3 - (k % 4) * 0.05, Math.cos(k * 0.7) * 0.36 - 0.06], [Math.PI, 0, 0]); // hanging weed
    for (const s of ['L', 'R']) for (let k = 0; k < 7; k++) piece(j[`elbow${s}`], cone(0.018, 0.34, 4), weed, [Math.sin(k) * 0.13, -0.18, Math.cos(k) * 0.13], [Math.PI, 0, 0]);
    for (let k = 0; k < 5; k++) piece(j.hips, ball(0.42, 10), ghostly(0xb8d0c8, 0.12), [Math.sin(k * 1.3) * 0.5, -0.65, Math.cos(k * 1.3) * 0.5], [0, 0, 0], [1.4, 0.5, 1.4]).castShadow = false; // the fog
  });
}
function tree(brute, scale, bark, leafColors) {
  return hulk(brute, scale, { skin: bark, dark: 0x3a2a1c, arm: 0.85, leg: 0.95, chest: 0.68, radius: 0.7, geo: () => new THREE.CylinderGeometry(0.85, 1, 2, 7) }, (j, lump) => {
    const wood = rough(bark);
    lump(j.head, wood, [0, 0, 0.02], [0.13, 0.17, 0.13]);
    glowEyes(j, 0xc8ff6a, 0.055, 0.03, 0.15, 0.022);
    piece(j.head, cone(0.03, 0.14, 5), wood, [0, -0.02, 0.17], [Math.PI / 2, 0, 0]); // a nose of twig
    const leaf = (parent, pos, r, k) => piece(parent, new THREE.IcosahedronGeometry(r, 0), rough(leafColors[k % 2]), pos, [k, k * 2, 0]);
    for (let k = 0; k < 16; k++) leaf(j.head, [Math.sin(k * 2.4) * 0.24 * (1 - k / 26), 0.18 + k * 0.022, Math.cos(k * 2.4) * 0.24 * (1 - k / 26) - 0.03], 0.13, k);
    for (const s of ['L', 'R']) {
      piece(j[`shoulder${s}`], new THREE.CylinderGeometry(0.012, 0.035, 0.36, 5), wood, [(s === 'L' ? 1 : -1) * 0.09, 0.2, -0.04], [-0.2, 0, (s === 'L' ? -1 : 1) * 0.5]);
      for (let k = 0; k < 3; k++) leaf(j[`shoulder${s}`], [(s === 'L' ? 1 : -1) * (0.14 + k * 0.04), 0.32 + (k % 2) * 0.08, -0.06], 0.085, k);
    }
  });
}

// ---- beasts, dragons and spirits --------------------------------------------------------------------------------------

// A hunter's pet or a druid's form enlarged, in a colour of its own.
function beast(model, scale, tint, radius, height) {
  const body = model.userData.body;
  body.scale.multiplyScalar(scale);
  body.userData.restScale = body.scale.clone();
  if (tint != null) {
    let main = null; // the pelt is the first material on the body; the rest keep theirs
    model.traverse((o) => { if (o.isMesh && !main) main = o.material; });
    if (main) main.color.setHex(tint);
  }
  model.userData.radius = radius;
  model.userData.height = height;
  return model;
}
// Pieces put on a finished companion need their resting pose too (animateCompanion puts everything back to it).
function rest(model) {
  model.userData.body.traverse((o) => {
    if (o.userData.restPosition) return;
    o.userData.restPosition = o.position.clone(); o.userData.restRotation = o.rotation.clone(); o.userData.restScale = o.scale.clone();
  });
  return model;
}

// A hippogryph: a stag's body and antlers, a raven's head and wings, feathered forelegs with talons.
function hippogryph(rider = null) {
  const root = setup('hippogryph', 'hunter');
  const { body, rig } = root.userData;
  const coat = mat(0x3a4a78), feather = mat(0x5a78b0, 0, { side: THREE.DoubleSide }), pale = mat(0xc8d4e8), beak = mat(0xd8b860), dark = mat(0x1e2438), bolt = mat(0x9ad8ff, 1.6);
  const h = 0.95;
  ellipsoid(body, coat, [0, h, -0.05], [0.24, 0.26, 0.5]);
  ellipsoid(body, feather, [0, h + 0.05, 0.32], [0.26, 0.31, 0.26]);
  bone(body, feather, [0, h + 0.12, 0.42], [0, h + 0.5, 0.62], 0.17, 0.11);
  const head = joint(body, [0, h + 0.58, 0.66]); rig.head = head;
  ellipsoid(head, pale, [0, 0, 0], [0.12, 0.13, 0.16]);
  horn(head, beak, [0, -0.01, 0.1], [0, -0.09, 0.36], 0.07);
  eyes(head, mat(0x9ad8ff, 2), 0.085, 0.04, 0.09, 0.024);
  for (const s of [-1, 1]) {
    curve(head, dark, [[s * 0.06, 0.1, -0.03], [s * 0.16, 0.26, -0.12], [s * 0.2, 0.44, -0.1]], 0.016);
    horn(head, dark, [s * 0.15, 0.24, -0.11], [s * 0.26, 0.36, 0], 0.014);
    for (const [z, front] of [[0.3, true], [-0.36, false]]) {
      const g = joint(body, [s * 0.15, h - 0.12, z]);
      rig.legs.push({ node: g, phase: (s === 1) === front ? 0 : Math.PI });
      bone(g, front ? feather : coat, [0, 0, 0], [0, -0.42, front ? 0.03 : -0.08], 0.08, 0.045);
      bone(g, front ? beak : dark, [0, -0.42, front ? 0.03 : -0.08], [0, -0.8, 0.03], 0.035, 0.03);
      if (front) for (let i = -1; i <= 1; i++) horn(g, beak, [i * 0.03, -0.79, 0.04], [i * 0.07, -0.82, 0.17], 0.022);
      else ellipsoid(g, dark, [0, -0.8, 0.05], [0.05, 0.035, 0.07]);
    }
    const w = wing(body, feather, s, { size: 1.55 });
    w.position.set(s * 0.18, h + 0.18, 0.16);
    rig.wings.push({ node: w, side: s });
    for (let i = 0; i < 3; i++) curve(w, bolt, [[0.2 + i * 0.22, 0.05, -0.1], [0.3 + i * 0.22, 0, -0.18], [0.26 + i * 0.22, -0.02, -0.26]], 0.008); // storm light in his feathers
  }
  for (let i = -1; i <= 1; i++) ellipsoid(body, feather, [i * 0.09, h + 0.02, -0.66], [0.06, 0.03, 0.26]).rotation.x = -0.35;
  if (rider) { // her model on his back, sitting
    const { rig: j } = rider.userData;
    for (const [s, o] of [['L', 1], ['R', -1]]) { j[`thigh${s}`].rotation.set(-1.0, 0, o * 0.75); j[`knee${s}`].rotation.x = 1.3; }
    j.shoulderL.rotation.x = -1.3; j.shoulderR.rotation.x = -0.9; j.elbowR.rotation.x = -1.2;
    rider.scale.setScalar(0.72);
    rider.position.set(0, h - 0.42, -0.05);
    body.add(rider);
  }
  return finish(root);
}

const BEASTS = {
  stormwraith: () => beast(hippogryph(), 3.1, null, 2.2, 6),
  stormwraithRidden: () => beast(hippogryph(sylvestris()), 3.1, null, 2.2, 7),
  // Gharalis the Abyssal, an undead Wild God. APPROX: which animal he was is not known; here a great wolf, rotten, his
  // ribs and spine bare, the abyss in his eyes.
  gharalis: () => {
    const m = beast(buildHunterPet('wolf', { skin: 'dark' }), 5.4, 0x3c4440, 2.7, 5.2);
    const { body, rig } = m.userData;
    const ivory = mat(0xcfc6a8), rot = mat(0x7a3aa0, 0.7);
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) curve(body, ivory, [[0, 0.76, 0.24 - k * 0.09], [s * 0.21, 0.68, 0.25 - k * 0.09], [s * 0.24, 0.5, 0.26 - k * 0.09], [s * 0.12, 0.33, 0.26 - k * 0.09]], 0.013);
    for (let k = 0; k < 8; k++) horn(body, ivory, [0, 0.72, 0.32 - k * 0.1], [0, 0.9 - Math.abs(k - 2) * 0.02, 0.24 - k * 0.1], 0.03);
    for (const s of [-1, 1]) { ellipsoid(rig.head, mat(0xb060ff, 2.2), [s * 0.115, 0.055, 0.18], [0.034, 0.028, 0.02]); horn(rig.head, ivory, [s * 0.05, -0.08, 0.36], [s * 0.05, -0.2, 0.37], 0.02); }
    for (let k = 0; k < 6; k++) ellipsoid(body, rot, [Math.sin(k * 2.2) * 0.2, 0.46 + (k % 3) * 0.08, 0.3 - k * 0.12], [0.05, 0.05, 0.06]);
    return rest(m);
  },
  baelinCat: () => beast(buildDruidForm('cat'), 1.9, null, 2.0, 3),
  baelinBear: () => beast(buildDruidForm('bear'), 1.75, null, 2.4, 4),
  alaro: () => beast(buildDruidForm('bear'), 1.5, 0x5a4a3a, 2, 3.4),
  claw: () => beast(buildDruidForm('bear'), 1.0, 0x4a3a34, 1.3, 2.2),
  // The Wild King's animals.
  valdrusSpider: () => beast(buildHunterPet('spider', { skin: 'dark' }), 4.6, 0x2a3a2a, 2.8, 4),
  valdrusRaven: () => beast(buildHunterPet('carrion-bird', { skin: 'dark' }), 4.4, 0x1e2230, 2.2, 6),
  valdrusLizard: () => {
    const m = beast(buildHunterPet('crocolisk'), 4.4, 0x4a5a7a, 2.7, 4.2);
    const bolt = mat(0x8ad0ff, 1.7);
    for (let k = 0; k < 9; k++) horn(m.userData.body, bolt, [0, 0.42, 0.36 - k * 0.12], [0, 0.78 - Math.abs(k - 3) * 0.05, 0.3 - k * 0.12], 0.05); // storm-lit plates down his back
    return rest(m);
  },
  // Wild Form: all of them at once, a bear's bulk, a spider's legs, a raven's wings and the crown of antlers.
  valdrusWild: () => {
    const m = beast(buildDruidForm('bear'), 2.0, 0x263026, 2.8, 5);
    const { body, rig } = m.userData;
    const dark = rough(0x1a1e1a), green = mat(0x8aff5a, 1.6);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) curve(body, dark, [[s * 0.25, 0.85, 0.2 - k * 0.22], [s * 0.75, 1.35, 0.3 - k * 0.3], [s * 1.05, 0.65, 0.36 - k * 0.36], [s * 1.15, 0.02, 0.4 - k * 0.4]], 0.035);
      const w = wing(body, dark, s, { size: 1.25 });
      w.position.set(s * 0.2, 1.0, 0);
      rig.wings.push({ node: w, side: s });
      ellipsoid(rig.head, green, [s * 0.1, 0.06, 0.2], [0.03, 0.025, 0.02]);
    }
    antlers(rig.head, 0x2c2a22, 1.2, 0.05);
    for (let k = 0; k < 6; k++) ellipsoid(body, green, [Math.sin(k * 2.3) * 0.3, 0.7 + (k % 3) * 0.12, 0.25 - k * 0.12], [0.04, 0.04, 0.05]);
    return rest(m);
  },
  wildSpirit: () => { // a stag of green light
    const m = beast(buildHunterPet('fox'), 2.1, 0x8affb0, 1, 2.4);
    antlers(m.userData.rig.head, 0xc8ffd8, 0.5, 1);
    m.traverse((o) => { if (o.isMesh) o.material = ghostly(0x8affb0, 0.55); });
    return rest(m);
  },
  // Astraea, the Spritewing Matriarch: a faerie dragon, slight, rose and violet, with a butterfly's glowing wings.
  astraea: () => {
    const m = makeDragon({ scale: 0.62, colors: { hide: 0xa86ad0, belly: 0xf0c0e8, wing: 0x7ae0e8, horn: 0xf8e8a0, eye: 0x9affff } });
    const sheet = new THREE.Shape();
    sheet.moveTo(0, 0); sheet.bezierCurveTo(2, 4.4, 6.4, 4.8, 6.6, 1.6); sheet.bezierCurveTo(6.4, 0, 4, -0.6, 3, -0.6);
    sheet.bezierCurveTo(5, -1.4, 4.6, -4.2, 2.8, -4.2); sheet.bezierCurveTo(1, -4.2, 0.3, -1.6, 0, 0);
    m.userData.wings.forEach((w, i) => {
      for (const c of w.children) c.visible = false;
      const s = i ? 1 : -1;
      piece(w, new THREE.ShapeGeometry(sheet, 12), mat(0x8ae8f0, 0.45, { side: THREE.DoubleSide, transparent: true, opacity: 0.8 }), [0, 0, 0], [-Math.PI / 2 + 0.5, 0, 0], [s, 1, 1]);
      for (const [x, y, r] of [[4.6, 2.4, 0.7], [3, -2.6, 0.5], [2.4, 1.6, 0.4]]) piece(w, new THREE.CircleGeometry(r, 16), mat(0xff9ae8, 0.9, { side: THREE.DoubleSide }), [s * x, 0.06 + y * 0.47, -y * 0.88], [-Math.PI / 2 + 0.5, 0, 0]);
    });
    m.userData.radius = 2; m.userData.height = 4.2;
    return m;
  },
  // Nythus the Dreambound: a great green dragon held down by the World Tree's roots.
  nythus: () => {
    const m = makeDragon({ scale: 1.25, colors: { hide: 0x2f6a3a, belly: 0xa8b06a, wing: 0x3f7a4a, horn: 0xd8d0a0, eye: 0xb8ff6a } });
    const root = rough(0x4a3626);
    for (const [z, s, r] of [[2.4, 1, 0.24], [0.9, -1, 0.3], [-0.7, 1, 0.28], [-2.2, -1, 0.22]]) {
      const arch = (x, y) => new THREE.Vector3(x, y, z + s * x * 0.22);
      piece(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([arch(-4.4, -0.6), arch(-2.8, 3), arch(-1, 6.2), arch(1, 6.3), arch(2.8, 3.1), arch(4.4, -0.6)]), 26, r, 7), root);
      for (let k = 0; k < 5; k++) piece(m, cone(0.12, 0.6, 4), root, [(k - 2) * 1.0, 6.35 - Math.abs(k - 2) * 0.9, z + (k - 2) * 0.22 * s], [0, 0, (2 - k) * 0.35]);
    }
    m.userData.radius = 4.8; m.userData.height = 8;
    return m;
  },
};

// Kathris the Haunted and the souls she calls: a night elf's ghost, a torn gown in place of her legs.
function banshee(scale, color, dark) {
  const m = elf({ female: true, classId: 'priest', skin: color, hair: { color: 0xe8f4ff, style: 'long' }, eye: 0xc0ffff, scale,
    outfit: { pattern: 'robe', cloth: dark, pants: dark, trim: color, sleeves: 'bell', skirt: true, weapon: null } }, (j) => {
    for (let k = 0; k < 14; k++) piece(j.hips, cone(0.06, 0.8 + (k % 4) * 0.12, 4), mat(k % 2 ? dark : color), [Math.sin(k * 0.449) * 0.22, -0.68, Math.cos(k * 0.449) * 0.16], [Math.PI, 0, 0]);
    for (const s of ['L', 'R']) { j[`thigh${s}`].visible = false; for (let k = 0; k < 3; k++) piece(j[`wrist${s}`], cone(0.012, 0.13, 4), mat(color), [(k - 1) * 0.03, -0.13, 0.03], [Math.PI, 0, 0]); }
    piece(j.head, ball(0.045, 8), mat(0x0a0c18), [0, -0.075, 0.115], [0, 0, 0], [0.7, 1.3, 0.5]); // the scream
  });
  const seen = new Map();
  m.traverse((o) => {
    if (!o.isMesh) return;
    if (!seen.has(o.material)) seen.set(o.material, Object.assign(o.material.clone(), { transparent: true, opacity: 0.72, emissiveIntensity: 0.35, emissive: new THREE.Color(color) }));
    o.material = seen.get(o.material);
    o.castShadow = false;
  });
  m.userData.body.position.y = 0.35; // she floats
  return m;
}

// Things that stand where they are: they do not move, and shrink away when destroyed.
function thing(radius, height, build) {
  const g = new THREE.Group();
  build(g);
  g.userData = { still: true, radius, height, anim: { mh: 0, dead: false } };
  return g;
}
const THINGS = {
  // Crushing Bramble: a knot of thorned roots around whoever it holds.
  bramble: () => thing(1.1, 2.6, (g) => {
    const root = rough(0x4a3a24), thorn = rough(0x2a2016);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const at = (r, y, t) => [Math.cos(a + t) * r, y, Math.sin(a + t) * r];
      curve(g, root, [at(1.2, -0.2, 0), at(1.0, 0.8, 0.5), at(0.7, 1.7, 1.1), at(0.15, 2.5, 1.8)], 0.12);
      for (let i = 0; i < 4; i++) horn(g, thorn, at(1.05 - i * 0.13, 0.4 + i * 0.5, 0.3 + i * 0.3), at(1.5 - i * 0.13, 0.55 + i * 0.5, 0.3 + i * 0.3), 0.06);
    }
  }),
  // Silken Tomb: a raider wrapped in the spider's web.
  tomb: () => thing(1, 2.4, (g) => {
    const silk = mat(0xe8ece4, 0.12, { flatShading: true });
    piece(g, new THREE.CapsuleGeometry(0.55, 1.2, 5, 12), silk, [0, 1.15, 0]);
    for (let k = 0; k < 7; k++) piece(g, new THREE.TorusGeometry(0.58, 0.035, 4, 18), silk, [0, 0.45 + k * 0.23, 0], [Math.PI / 2 + Math.sin(k * 2) * 0.35, Math.cos(k * 2) * 0.35, 0]);
    for (let k = 0; k < 6; k++) bone(g, silk, [0, 1.4, 0], [Math.cos(k * 1.05) * 1.7, 0, Math.sin(k * 1.05) * 1.7], 0.02, 0.02);
  }),
};

const SPIRITS = {
  kathris: () => size(banshee(2.4, 0xa8c8f0, 0x2c3a6a), 2.4, 0.75, 2.4),
  soul: () => size(banshee(1.3, 0xc0b0f0, 0x3a2c5a), 1.3, 0.6, 2.4),
};

const BODIES = { ...ELVES, ...HULKS, ...BEASTS, ...SPIRITS, ...THINGS };
export const BODY_NAMES = Object.keys(BODIES);

// One target or companion with the forms it takes: names of BODIES, the first showing. makeBrute: the arena's (its rig
// carries the hulks). A form is built the first time it shows, so a fight opens as fast as any other.
export function makeBody(names, makeBrute) {
  const root = new THREE.Group();
  const list = [].concat(names);
  root.userData = { hyjalBody: true, forms: {}, makeBrute };
  showForm(root, list[0]);
  return root;
}
export function showForm(root, name) {
  const u = root.userData;
  if (!u.hyjalBody || u.form === name || !BODIES[name]) return;
  if (!u.forms[name]) { u.forms[name] = BODIES[name](u.makeBrute); root.add(u.forms[name]); }
  for (const [k, m] of Object.entries(u.forms)) m.visible = k === name;
  const d = u.forms[name].userData;
  const dead = !!(u.anim && u.anim.dead);
  u.form = name;
  u.anim = d.anim;
  u.anim.dead = dead;
  u.radius = d.radius;
  u.height = d.height;
}
// Builds the forms a fight will need now, in the loading rather than in the pull (setScene).
export function prepareForms(root, names) {
  const first = root.userData.form;
  for (const n of names) showForm(root, n);
  showForm(root, first);
}
// s: { dt, speed, combat }, as animateCharacter's. fly (userData.fly): off the ground, wings beating.
export function animateBody(root, s) {
  const m = root.userData.forms[root.userData.form];
  const d = m.userData;
  if (d.still) { m.scale.setScalar(Math.max(0.01, m.scale.x + ((d.anim.dead ? 0.01 : m.userData.full ||= m.scale.x) - m.scale.x) * Math.min(1, s.dt * 6))); return; }
  if (d.dragon) { d.anim.run = s.speed ? 1 : 0; animateDragon(m, s); return; }
  if (d.category) {
    // A companion's own attack, from the swing any target is given.
    if (d.anim.mh > 0) { d.anim.attack = 1; d.anim.mh = 0; }
    if (d.anim.cheer > 0) { d.anim.cast = 1; d.anim.cheer = 0; }
    animateCompanion(m, s);
    return;
  }
  animateCharacter(m, { air: false, combat: true, ...s });
}

// Two things of the floor's, put into a ground circle (arena.groundCircle): a whirlwind, and a mushroom about to burst.
export function addFunnel(group, radius, color = 0xd8f0e0) {
  const wind = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.85, radius * 0.15, 7, 14, 6, true), wind);
  cone.position.y = 3.5;
  group.add(cone);
  for (let k = 0; k < 4; k++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * (0.3 + k * 0.17), 0.07, 5, 24), wind);
    ring.position.y = 1.2 + k * 1.7;
    ring.rotation.set(Math.PI / 2 + 0.15, 0, k);
    group.add(ring);
  }
}
export function addMushroom(group) {
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0xc8c0a0, roughness: 0.9 }));
  stalk.position.y = 0.45;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9a3a5a, emissive: 0x5a7a1a, emissiveIntensity: 0.7, roughness: 0.7 }));
  cap.position.y = 0.8;
  group.add(stalk, cap);
}
