// Bandalar's and his Treants' looks on the Brute's rig, so they still swing, walk and fall as it does: pieces of their own
// fixed to its joints (world/character-body.js: head, neck, spine, hips, shoulder/elbow/wrist and the weapon hands). The
// other Hyjal Summit bosses have bodies of their own (world/hyjal-bodies.js).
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

const SHAPES = {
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
};

// Gives a boss model its own pieces (a key of SHAPES).
export function shapeBoss(model, kind, skin) {
  const j = model && model.userData.rig;
  if (!j || !SHAPES[kind]) return;
  model.userData.skin = skin;
  SHAPES[kind](model, j);
}

const BRUTE_SKIN = 0xb5442c; // models.js RACE_LOOKS.brute, recoloured for each boss

// Bandalar's body, or a Treant's: the Brute's, in its own skin colour, size and pieces.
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
