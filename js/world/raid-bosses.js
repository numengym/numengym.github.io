// The classic raid bosses' own looks on the Brute's rig, so they still swing, walk and fall as it does: pieces of their
// own fixed to its joints (world/character-body.js: head, neck, spine, hips, shoulder/elbow/wrist and the weapon hands).
//   Broodlord Lashlayer: a dragonkin with wings, swept horns and a tail.
//   Patchwerk: a swollen, stitched abomination with a meat hook.
//   More: Vaelastrasz and Nefarian great dragons,
//   Chromaggus a two-headed hound of many colours, Gluth a rotting hound, Grobbulus a slime abomination, Loatheb a fungal
//   giant under its cap.
//   Ruins of Ahn'Qiraj: Kurinnaxx and Ayamiss silithid on six legs (a wasp's wings and stinger for Ayamiss), Rajaxx a
//   plated qiraji general, Moam an obsidian giant glowing with arcane, Buru a bloated beetle-worm, Ossirian crystal-grown.
import * as THREE from 'three';

const mat = (color, emissive = 0x000000, glow = 0) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: glow, roughness: 0.75, flatShading: true });

function piece(parent, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], scale = null) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// The Brute's own weapon put away (a boss with a weapon of its own).
function emptyHand(j, side) {
  const w = j[`weapon${side}`] || j[`wrist${side}`];
  if (w) for (const c of w.children) c.visible = false;
  return w;
}

function horns(head, color, curl = 0.9, size = 1) {
  for (const s of [-1, 1]) {
    const h = piece(head, new THREE.TorusGeometry(0.11 * size, 0.035 * size, 6, 10, Math.PI * curl), mat(color), [s * 0.13, 0.12, -0.02], [0, s > 0 ? 0 : Math.PI, s * 0.6]);
    h.rotation.order = 'YXZ';
  }
}

const SHAPES = {
  broodlord(model, j) {
    horns(j.head, 0x2a2420, 0.6, 1.4);
    // Wings: two membranes from the back.
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.9, 0.35);
    shape.lineTo(0.75, -0.25);
    shape.lineTo(0.45, -0.1);
    shape.lineTo(0.3, -0.45);
    shape.lineTo(0, -0.15);
    const wing = new THREE.ShapeGeometry(shape);
    const membrane = new THREE.MeshStandardMaterial({ color: 0x2a1828, side: THREE.DoubleSide, roughness: 0.8 });
    for (const s of [-1, 1]) piece(j.spine, wing, membrane, [s * 0.08, 0.38, -0.14], [0.3, s > 0 ? -0.5 : Math.PI + 0.5, 0], [1.4, 1.4, 1]);
    piece(j.hips, new THREE.ConeGeometry(0.09, 1.1, 6), mat(model.userData.skin || 0x2a2e6a), [0, -0.05, -0.5], [-1.2, 0, 0]); // a tail
    piece(j.head, new THREE.BoxGeometry(0.15, 0.11, 0.26), mat(model.userData.skin || 0x3a4aa0), [0, -0.03, 0.2]); // a dragon's snout
    for (let k = 0; k < 6; k++) piece(j.spine, new THREE.ConeGeometry(0.04, 0.16, 4), mat(0x1a1420), [0, 0.5 - k * 0.08, -0.15], [-1.1, 0, 0]); // spines
  },
  patchwerk(model, j) {
    // A swollen gut, stitched shut, and a meat hook.
    const skin = mat(model.userData.skin || 0x8c9a72);
    piece(j.spine, new THREE.SphereGeometry(0.38, 14, 12), skin, [0, 0.16, 0.12], [0, 0, 0], [1.25, 1.05, 1]);
    for (let k = 0; k < 6; k++) piece(j.spine, new THREE.BoxGeometry(0.2, 0.014, 0.014), mat(0x1a1a14), [0, 0.0 + k * 0.07, 0.49]);
    piece(j.spine, new THREE.BoxGeometry(0.014, 0.42, 0.014), mat(0x1a1a14), [0, 0.18, 0.5]);
    piece(j.spine, new THREE.SphereGeometry(0.2, 10, 8), skin, [0, 0.5, -0.12], [0, 0, 0], [1.4, 0.9, 1]); // a hunched back
    j.head.scale.multiplyScalar(0.8); // a small head on the bulk
    const cleaver = emptyHand(j, 'L');
    if (cleaver) {
      piece(cleaver, new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), mat(0x3a3028), [0, -0.05, 0]);
      piece(cleaver, new THREE.BoxGeometry(0.03, 0.26, 0.3), mat(0x7a7a80, 0x000000, 0), [0, -0.3, 0.1]);
    }
    const hand = emptyHand(j, 'R');
    if (hand) {
      piece(hand, new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), mat(0x3a3028), [0, -0.05, 0]);
      piece(hand, new THREE.TorusGeometry(0.12, 0.022, 6, 12, Math.PI * 1.3), mat(0x6a6a70), [0.06, -0.35, 0], [0, 0, Math.PI / 2]);
    }
  },

  // ---- Ruins of Ahn'Qiraj: the silithid and the qiraji ----

  // Kurinnaxx: a silithid on six legs, a segmented carapace, mandibles and two scything forelimbs.
  kurinnaxx(model, j) {
    const shell = mat(model.userData.skin || 0x9a7a4a);
    const dark = mat(0x4a3a22);
    const body = bug(model, j, shell, dark, 6);
    for (const s of [-1, 1]) piece(body, new THREE.ConeGeometry(0.07, 0.9, 5), dark, [s * 0.32, 0.25, 0.85], [-0.6, 0, s * 0.35]); // scythes
  },
  // General Rajaxx: a qiraji general, carapace plates on his shoulders and back, an insect's mandibles.
  rajaxx(model, j) {
    const plate = mat(0x6a4a2a);
    for (const s of ['L', 'R']) {
      piece(j[`shoulder${s}`], new THREE.SphereGeometry(0.15, 8, 6), plate, [0, 0.06, 0], [0, 0, 0], [1.3, 0.7, 1.3]);
      piece(j[`shoulder${s}`], new THREE.ConeGeometry(0.05, 0.3, 5), mat(0x2a1a0e), [0, 0.22, -0.04], [-0.3, 0, 0]);
    }
    for (let k = 0; k < 4; k++) piece(j.spine, new THREE.BoxGeometry(0.4 - k * 0.04, 0.08, 0.06), plate, [0, 0.45 - k * 0.12, -0.17]);
    for (const s of [-1, 1]) piece(j.head, new THREE.ConeGeometry(0.03, 0.2, 4), mat(0x2a1a0e), [s * 0.07, -0.08, 0.16], [-1.2, 0, s * 0.5]); // mandibles
    piece(j.head, new THREE.ConeGeometry(0.16, 0.34, 6), plate, [0, 0.18, -0.04], [-0.5, 0, 0]); // a crested helm
  },
  // Moam: an obsidian giant, black stone with arcane light in its cracks, boulders on its shoulders.
  moam(model, j) {
    const rock = mat(0x2a2a34);
    const arcane = mat(0x6a3aff, 0x8a4aff, 2);
    for (const s of ['L', 'R']) piece(j[`shoulder${s}`], new THREE.DodecahedronGeometry(0.2, 0), rock, [0, 0.12, 0]);
    for (let k = 0; k < 5; k++) piece(j.spine, new THREE.BoxGeometry(0.03, 0.18, 0.03), arcane, [((k % 3) - 1) * 0.1, 0.12 + k * 0.08, 0.2], [0, 0, (k % 2 ? 0.5 : -0.5)]);
    piece(j.head, new THREE.SphereGeometry(0.04, 6, 5), arcane, [-0.06, 0.04, 0.15]);
    piece(j.head, new THREE.SphereGeometry(0.04, 6, 5), arcane, [0.06, 0.04, 0.15]);
    piece(j.spine, new THREE.DodecahedronGeometry(0.22, 0), rock, [0, 0.5, -0.18]);
  },
  // Buru the Gorger: a huge, bloated beetle-worm with a gaping maw.
  buru(model, j) {
    model.traverse((o) => { if (o.isMesh) o.visible = false; });
    const skin = mat(model.userData.skin || 0x6a5a3a);
    const body = new THREE.Group();
    j.hips.add(body);
    piece(body, new THREE.SphereGeometry(0.75, 14, 10), skin, [0, -0.1, -0.2], [0, 0, 0], [1, 0.85, 1.25]);
    for (let k = 0; k < 5; k++) piece(body, new THREE.TorusGeometry(0.68 - Math.abs(k - 2) * 0.08, 0.04, 6, 16), mat(0x3a2e1a), [0, -0.1, -0.7 + k * 0.25]);
    for (const [x, z] of [[-0.5, 0.3], [0.5, 0.3], [-0.55, -0.3], [0.55, -0.3], [-0.45, -0.75], [0.45, -0.75]]) piece(body, new THREE.CylinderGeometry(0.07, 0.05, 0.5, 5), mat(0x3a2e1a), [x, -0.7, z]);
    const head = new THREE.Group();
    head.position.set(0, -0.6, 0.6);
    j.head.add(head);
    piece(head, new THREE.SphereGeometry(0.42, 12, 9), skin, [0, 0, 0]);
    piece(head, new THREE.CircleGeometry(0.24, 14), mat(0x3a0a0a, 0x5a0a0a, 0.6), [0, -0.05, 0.4]); // the maw
    for (const s of [-1, 1]) piece(head, new THREE.ConeGeometry(0.06, 0.4, 5), mat(0xd8c8a0), [s * 0.22, -0.1, 0.4], [1.3, 0, s * 0.4]);
  },
  // Ayamiss the Hunter: a giant wasp, its abdomen and stinger, four glassy wings.
  ayamiss(model, j) {
    const shell = mat(model.userData.skin || 0x8a6a1a);
    const dark = mat(0x2a1a0a);
    const body = bug(model, j, shell, dark, 6);
    piece(body, new THREE.ConeGeometry(0.06, 0.5, 6), dark, [0, 0.0, -1.55], [-Math.PI / 2, 0, 0]); // the stinger
    const glass = new THREE.MeshStandardMaterial({ color: 0xc8e0ff, transparent: true, opacity: 0.4, side: THREE.DoubleSide, roughness: 0.2 });
    for (const s of [-1, 1]) for (const k of [0, 1]) piece(body, new THREE.PlaneGeometry(1.2, 0.35), glass, [s * 0.7, 0.55 + k * 0.08, 0.2 - k * 0.35], [-Math.PI / 2 + 0.2, 0, s * (0.3 + k * 0.15)]);
  },
  // Ossirian the Unscarred: a towering qiraji wrapped in a sash, crystals of power growing from his back and shoulders.
  ossirian(model, j) {
    const crystal = mat(0x7ae0ff, 0x4ac8ff, 1.4);
    for (const s of ['L', 'R']) for (let k = 0; k < 3; k++) piece(j[`shoulder${s}`], new THREE.ConeGeometry(0.05, 0.3 + k * 0.08, 5), crystal, [(k - 1) * 0.06, 0.2, -0.04], [-0.3, 0, (k - 1) * 0.3]);
    for (let k = 0; k < 5; k++) piece(j.spine, new THREE.ConeGeometry(0.06, 0.4 + (k % 2) * 0.15, 5), crystal, [((k % 3) - 1) * 0.12, 0.4 - k * 0.05, -0.22], [-0.8, 0, ((k % 3) - 1) * 0.3]);
    piece(j.spine, new THREE.TorusGeometry(0.24, 0.04, 6, 16), mat(0xc8a03a), [0, 0.0, 0], [Math.PI / 2, 0, 0]); // the sash
    horns(j.head, 0x2a1a0e, 0.5, 1.6);
  },
};

// ---- Hyjal Summit ----
Object.assign(SHAPES, {
  // Bandalar: a keeper of the grove, a night elf's body on a stag's: antlers, a beard and mantle of leaves, the stag's
  // barrel and hind legs behind him.
  bandalar(model, j) {
    const hide = mat(0x6a4a2e);
    const horn = mat(0xd8c8a0);
    const leaf = mat(0x4a7a34);
    for (const s of [-1, 1]) {
      piece(j.head, new THREE.CylinderGeometry(0.015, 0.03, 0.5, 5), horn, [s * 0.18, 0.36, -0.04], [-0.2, 0, -s * 0.6]);
      for (let k = 0; k < 3; k++) piece(j.head, new THREE.CylinderGeometry(0.008, 0.018, 0.24, 4), horn, [s * (0.17 + k * 0.08), 0.42 + k * 0.08, 0.03], [0.5, 0, s * (0.35 - k * 0.3)]);
    }
    for (let k = 0; k < 5; k++) piece(j.head, new THREE.ConeGeometry(0.045, 0.22, 4), leaf, [(k - 2) * 0.05, -0.17, 0.12], [Math.PI, 0, 0]);
    for (const s of ['L', 'R']) for (let k = 0; k < 5; k++) piece(j[`shoulder${s}`], new THREE.ConeGeometry(0.07, 0.24, 4), leaf, [(k - 2) * 0.06, 0.08, 0], [0, 0, (k - 2) * 0.5]);
    piece(j.hips, new THREE.CapsuleGeometry(0.24, 0.62, 4, 10), hide, [0, -0.02, -0.5], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      piece(j.hips, new THREE.CylinderGeometry(0.11, 0.06, 0.5, 6), hide, [s * 0.17, -0.28, -0.82], [0.25, 0, 0]);
      piece(j.hips, new THREE.CylinderGeometry(0.05, 0.05, 0.46, 6), hide, [s * 0.17, -0.7, -0.86], [-0.15, 0, 0]);
    }
    piece(j.hips, new THREE.ConeGeometry(0.06, 0.24, 5), mat(0xe8dcc0), [0, 0.08, -1.08], [-2.3, 0, 0]);
    emptyHand(j, 'L');
    emptyHand(j, 'R');
  },
  // A Treant: a walking tree, bark plates for a body and a crown of leaves.
  treant(model, j) {
    const bark = mat(0x4a3420);
    const leaf = mat(0x3f6a2c);
    piece(j.spine, new THREE.CylinderGeometry(0.24, 0.3, 0.8, 7), bark, [0, 0.18, 0]);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      piece(j.head, new THREE.CylinderGeometry(0.012, 0.03, 0.42, 4), bark, [Math.cos(a) * 0.12, 0.26, Math.sin(a) * 0.12], [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6]);
      piece(j.head, new THREE.DodecahedronGeometry(0.17, 0), leaf, [Math.cos(a) * 0.26, 0.46, Math.sin(a) * 0.26]);
    }
    piece(j.head, new THREE.DodecahedronGeometry(0.24, 0), leaf, [0, 0.56, 0]);
    for (const s of ['L', 'R']) piece(j[`shoulder${s}`], new THREE.DodecahedronGeometry(0.14, 0), leaf, [0, 0.1, 0]);
    emptyHand(j, 'L');
    emptyHand(j, 'R');
  },
});

// ---- more of Blackwing Lair and Naxxramas ----
Object.assign(SHAPES, {
  // Vaelastrasz the Corrupt and Nefarian: great dragons, wings spread, horns, a tail and spines (on the Brute's rig).
  vaelastrasz(model, j) { dragon(model, j, 0x5a1a12, 1.9); },
  nefarian(model, j) { dragon(model, j, 0x161216, 2.2); },
  // Chromaggus: a two-headed hound of many colours.
  chromaggus(model, j) { hound(model, j, 2); },
  // Gluth: a rotting hound, ribs showing.
  gluth(model, j) { hound(model, j, 1, true); },
  // Grobbulus: a slime abomination, swollen and stitched, oozing green.
  grobbulus(model, j) {
    SHAPES.patchwerk(model, j);
    const slime = mat(0x5aff4a, 0x3aff2a, 0.9);
    for (let k = 0; k < 8; k++) piece(j.spine, new THREE.SphereGeometry(0.06 + (k % 3) * 0.02, 8, 6), slime, [Math.sin(k * 1.7) * 0.3, 0.05 + k * 0.07, Math.cos(k * 1.7) * 0.32]);
  },
  // Loatheb: a fungal giant, a great cap over a swollen stalk, tendrils trailing.
  loatheb(model, j) {
    model.traverse((o) => { if (o.isMesh) o.visible = false; });
    const flesh = mat(model.userData.skin || 0x6a7a4a);
    const body = new THREE.Group();
    j.hips.add(body);
    piece(body, new THREE.CylinderGeometry(0.42, 0.6, 1.5, 12), flesh, [0, -0.2, 0]);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      piece(body, new THREE.CylinderGeometry(0.05, 0.03, 0.9, 5), mat(0x4a5a2a), [Math.cos(a) * 0.55, -0.6, Math.sin(a) * 0.55], [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6]);
    }
    const cap = new THREE.Group();
    j.head.add(cap);
    piece(cap, new THREE.SphereGeometry(0.85, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x5a3a5a), [0, 0, 0], [0, 0, 0], [1, 0.55, 1]);
    for (let k = 0; k < 9; k++) piece(cap, new THREE.SphereGeometry(0.07, 8, 6), mat(0xc8ff6a, 0x9aff3a, 1.2), [Math.cos(k * 2.4) * 0.5, 0.35, Math.sin(k * 2.4) * 0.5]);
    for (const s of [-1, 1]) piece(cap, new THREE.SphereGeometry(0.06, 8, 6), mat(0xffe03a, 0xffd020, 2), [s * 0.2, -0.15, 0.62]);
  },
});

// A great dragon on the Brute's rig: wide wings, swept horns, a long tail and spines, a snout (size: the wings').
function dragon(model, j, skin, size) {
  horns(j.head, 0x1a1410, 0.6, 1.6);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(1.0, 0.45);
  shape.lineTo(0.85, -0.2);
  shape.lineTo(0.55, -0.05);
  shape.lineTo(0.4, -0.45);
  shape.lineTo(0.18, -0.2);
  shape.lineTo(0, -0.3);
  const wing = new THREE.ShapeGeometry(shape);
  const membrane = new THREE.MeshStandardMaterial({ color: skin, side: THREE.DoubleSide, roughness: 0.8 });
  for (const s of [-1, 1]) piece(j.spine, wing, membrane, [s * 0.08, 0.38, -0.14], [0.3, s > 0 ? -0.5 : Math.PI + 0.5, 0], [size, size, 1]);
  for (let k = 0; k < 8; k++) piece(j.hips, new THREE.SphereGeometry(0.14 - k * 0.013, 8, 6), mat(skin), [Math.sin(k * 0.6) * 0.15, -0.3 - k * 0.07, -0.35 - k * 0.2]); // the tail
  piece(j.head, new THREE.BoxGeometry(0.17, 0.12, 0.3), mat(skin), [0, -0.03, 0.22]); // the snout
  for (let k = 0; k < 7; k++) piece(j.spine, new THREE.ConeGeometry(0.045, 0.2, 4), mat(0x1a1410), [0, 0.52 - k * 0.08, -0.16], [-1.1, 0, 0]);
  for (const s of [-1, 1]) piece(j.head, new THREE.SphereGeometry(0.03, 6, 5), mat(0xff8a1a, 0xff6a08, 2.5), [s * 0.07, 0.04, 0.17]);
}

// A hound on four legs hung on the Brute's rig (the humanoid hidden), with `heads` heads (Chromaggus has two); rotting:
// gray-green with its ribs showing (Gluth).
function hound(model, j, heads, rotting = false) {
  model.traverse((o) => { if (o.isMesh) o.visible = false; });
  const skin = mat(model.userData.skin || (rotting ? 0x6a7a5a : 0x8a5a2a));
  const dark = mat(rotting ? 0x2a2e22 : 0x2a1a10);
  const body = new THREE.Group();
  j.hips.add(body);
  piece(body, new THREE.BoxGeometry(0.66, 0.52, 1.6), skin, [0, 0.05, -0.05]);
  piece(body, new THREE.BoxGeometry(0.76, 0.62, 0.62), skin, [0, 0.12, 0.62]);
  for (const [x, z] of [[-0.27, 0.62], [0.27, 0.62], [-0.27, -0.64], [0.27, -0.64]]) {
    piece(body, new THREE.CylinderGeometry(0.11, 0.08, 0.82, 6), skin, [x, -0.5, z]);
    piece(body, new THREE.BoxGeometry(0.18, 0.08, 0.26), dark, [x, -0.9, z + 0.06]);
  }
  if (rotting) for (let k = 0; k < 5; k++) piece(body, new THREE.TorusGeometry(0.3, 0.025, 5, 10, Math.PI), mat(0xd8d0b8), [0, 0.05, -0.4 + k * 0.18], [0, Math.PI / 2, 0]);
  else for (let k = 0; k < 8; k++) piece(body, new THREE.ConeGeometry(0.06, 0.3, 5), mat([0x3a6aff, 0xff3a2a, 0x3aff5a, 0xffd03a, 0x9a4aff][k % 5]), [0, 0.4, -0.7 + k * 0.19], [-0.55, 0, 0]);
  piece(body, new THREE.ConeGeometry(0.08, 0.9, 6), skin, [0, 0.1, -1.2], [-1.9, 0, 0]);
  for (let h = 0; h < heads; h++) {
    const head = new THREE.Group();
    head.position.set(heads > 1 ? (h ? 0.42 : -0.42) : 0, -0.5, 0.88);
    head.rotation.y = heads > 1 ? (h ? -0.4 : 0.4) : 0;
    j.head.add(head);
    piece(head, new THREE.BoxGeometry(0.42, 0.36, 0.5), skin, [0, 0, 0]);
    piece(head, new THREE.BoxGeometry(0.3, 0.16, 0.38), skin, [0, -0.12, 0.38]);
    piece(head, new THREE.BoxGeometry(0.28, 0.05, 0.3), mat(rotting ? 0x3a5a2a : 0x5a1010, rotting ? 0x2a4a1a : 0x3a0808, 0.6), [0, -0.21, 0.36]);
    for (const s of [-1, 1]) {
      piece(head, new THREE.SphereGeometry(0.045, 6, 5), mat(rotting ? 0x9aff6a : 0xffd040, rotting ? 0x6aff3a : 0xffb020, 2), [s * 0.12, 0.08, 0.25]);
      piece(head, new THREE.ConeGeometry(0.07, 0.32, 5), dark, [s * 0.16, 0.26, -0.1], [-0.4, 0, s * 0.35]);
    }
  }
}

// A silithid's body hung on the Brute's rig (the humanoid hidden): a segmented thorax and abdomen, `legs` legs, and a
// head with mandibles on the head joint. Returns the body group (for more pieces).
function bug(model, j, shell, dark, legs) {
  model.traverse((o) => { if (o.isMesh) o.visible = false; });
  const body = new THREE.Group();
  j.hips.add(body);
  piece(body, new THREE.SphereGeometry(0.42, 12, 9), shell, [0, 0.05, 0.25], [0, 0, 0], [1, 0.8, 1.1]); // the thorax
  for (let k = 0; k < 4; k++) piece(body, new THREE.SphereGeometry(0.44 - k * 0.06, 12, 9), k % 2 ? dark : shell, [0, 0.1 + k * 0.02, -0.35 - k * 0.32]); // the abdomen
  for (let i = 0; i < legs; i++) {
    const side = i % 2 ? 1 : -1;
    const z = 0.45 - Math.floor(i / 2) * 0.35;
    piece(body, new THREE.CylinderGeometry(0.03, 0.04, 0.6, 5), dark, [side * 0.42, 0.05, z], [0, 0, side * 1.0]);
    piece(body, new THREE.CylinderGeometry(0.02, 0.03, 0.9, 5), dark, [side * 0.78, -0.45, z + 0.05], [0, 0, -side * 0.25]);
  }
  const head = new THREE.Group();
  head.position.set(0, -0.55, 0.7);
  j.head.add(head);
  piece(head, new THREE.SphereGeometry(0.26, 10, 8), shell, [0, 0, 0], [0, 0, 0], [1, 0.85, 1.1]);
  for (const s of [-1, 1]) {
    piece(head, new THREE.ConeGeometry(0.05, 0.32, 5), dark, [s * 0.12, -0.1, 0.25], [1.3, 0, s * 0.5]);
    piece(head, new THREE.SphereGeometry(0.06, 8, 6), mat(0x1a1a0a, 0x2a2a0a, 0.5), [s * 0.14, 0.08, 0.16]);
  }
  return body;
}

// Gives a boss model its own pieces (a key of SHAPES).
export function shapeBoss(model, kind, skin) {
  const j = model && model.userData.rig;
  if (!j || !SHAPES[kind]) return;
  model.userData.skin = skin;
  SHAPES[kind](model, j);
}

const BRUTE_SKIN = 0xb5442c; // models.js RACE_LOOKS.brute, recoloured for each boss

// A classic boss's body (or an add's: Bandalar's Treants): the Brute's, in its own skin colour, size and pieces.
// look: { skin, scale, width, shape }. Here rather than in encounter.js so the adds' module can use it too.
export function dressBoss(model, look) {
  if (!model || !look) return;
  if (look.skin != null) {
    model.traverse((o) => {
      for (const m of [].concat(o.material || [])) if (m.color && m.color.getHex() === BRUTE_SKIN) m.color.setHex(look.skin);
    });
  }
  if (look.scale) {
    const k = look.scale / model.scale.x;
    model.scale.setScalar(look.scale);
    model.userData.height *= k;
    model.userData.radius *= k;
  }
  if (look.width) { model.scale.x *= look.width; model.scale.z *= look.width; model.userData.radius *= look.width; }
  if (look.shape) shapeBoss(model, look.shape, look.skin);
}
