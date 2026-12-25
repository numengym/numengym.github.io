// Boss encounters. As a DPS an NPC tank holds the boss, so it faces away from you and its melee goes to the
// tank; when a player tanks there is no NPC tank and the boss turns to and follows whoever has aggro. The mechanics hit whoever stands in the wrong place, and every hit you take gives rage
// and can proc Enrage. The Brute's damage is a share of your maximum health before armor and stance modifiers; the
// classic bosses' is their abilities' own numbers.
import { ONYXIA_WHELPS } from './onyxia.js';
import { HYJAL_BOSSES } from './hyjal-bosses.js';
import { dressBoss } from './raid-bosses.js';

// Each mechanic: its kind, first cast, repeat interval, cast time (telegraph), and what happens when it lands.
//   cleave: a cone in front of the boss; patch: fire on the ground where you stand, burning while you stay; nova: the
//   whole raid; stomp: everyone near the boss, thrown back; fear: everyone near the boss runs in fear (no casting or
//   attacking); berserk: the boss's enrage timer, a blow every few seconds that ends the raid.
//   damage: a share of your maximum health (the Brute); amount: the ability's damage (the classic bosses).
//   quiet: a steady pulse (Loatheb's Poison Aura) that is not announced each time.
const BRUTE = {
  cleave: { kind: 'cleave', name: 'Cleave', first: 6, every: 8, cast: 1.5, radius: 9, halfAngle: Math.PI / 3, damage: 0.9 },
  patch: { kind: 'patch', name: 'Flame Patch', first: 9, every: 15, cast: 1.5, radius: 3, duration: 10, tick: 1, damage: 0.1 },
  nova: { kind: 'nova', name: 'Fire Nova', first: 14, every: 20, cast: 1.2, damage: 0.12 },
  stomp: { kind: 'stomp', name: 'War Stomp', first: 25, every: 30, cast: 2, radius: 8, damage: 0.15, knockback: 12 },
};

// Each mechanic's name and icon, for the raid pack's timers and alerts (main.js).
export const BRUTE_INFO = {
  cleave: { name: 'Cleave', icon: 'ability_warrior_cleave' },
  patch: { name: 'Flame Patch', icon: 'spell_fire_fire' },
  nova: { name: 'Fire Nova', icon: 'spell_fire_sealoffire' },
  stomp: { name: 'War Stomp', icon: 'ability_warstomp' },
};

// ---- Hyjal Summit: Bandalar, Summit Guardian (world/bandalar.js runs him) ----
// first / every: when each lands after the pull, and again. Measured from two 20-player kills on Warcraft Logs, 16 and
// 21 December 2026. The later one, after the 16 December nerf, gives the damage; both give the timings (within 2 sec of
// each other). Damage is before resistances. Spell ids: Wild Slash 1250494, Force of Nature 1250316, Entangling Roots
// 1250381, Heaven's Wrath 1250396 (its mark 1250387).
//   Wild Slash: 5,377 on every hit; 18 to 22 sec apart. halfAngle from the one slash that hit others than the tank: it hit up to
//   24 degrees off his facing and missed at 28 (APPROX: one slash). radius: the guides' 15 yards; it hit at 10.
//   Heaven's Wrath: 2,370 to 2,649, six seconds after the marks. No unmarked raider was hit in either kill.
//   Entangling Roots: duration from the guides (nobody sat them out; the longest was 8.5 sec); dispelled after 0.5 to
//   8.5 sec, 3 on average.
//   cleave: BruteEncounter's; summon: wakes the Treants over its channel; roots: holds `count` raiders; mark: `count`
//   raiders go off after `fuse` seconds, on everyone within `radius` yards of them.
export const BANDALAR_MECH = {
  wildSlash: { kind: 'cleave', name: 'Wild Slash', first: 13.4, every: 20, cast: 1, radius: 15, halfAngle: (26 * Math.PI) / 180, amount: 5377, school: 'nature' },
  forceOfNature: { kind: 'summon', name: 'Force of Nature', first: 30.3, every: 60.6, cast: 10 },
  entanglingRoots: { kind: 'roots', name: 'Entangling Roots', first: 48.8, every: 60.6, cast: 3, count: 5, duration: 9, dispel: [0.5, 5.5], school: 'nature' },
  heavensWrath: { kind: 'mark', name: "Heaven's Wrath", first: 51.4, every: 60.7, cast: 2, count: 3, fuse: 6, radius: 10, amount: 2450, school: 'nature' },
};
// Thorns Aura 1330887: what each melee hit on him costs the striker (73 to 89 in the same log, before resistances).
export const BANDALAR_THORNS = { name: 'Thorns Aura', amount: 80, school: 'nature' };
// His own swing, over data/warrior.js BOSS_MELEE (engine/unit.js bossMelee): every 2 sec (2.4 under Thunder Clap), 3,873
// to 4,064 before armor and before the raid's debuffs. min leaves out the attack power share (1.46 times), so that
// Demoralizing Shout still lowers it.
const BANDALAR_MELEE = { min: 2616, speed: 2 };
export const BANDALAR_INFO = {
  wildSlash: { name: 'Wild Slash', icon: 'inv_misc_monsterclaw_03' },
  forceOfNature: { name: 'Force of Nature', icon: 'ability_druid_forceofnature' },
  entanglingRoots: { name: 'Entangling Roots', icon: 'spell_nature_stranglevines' },
  heavensWrath: { name: "Heaven's Wrath", icon: 'spell_nature_abolishmagic' },
  thornsAura: { name: 'Thorns Aura', icon: 'spell_nature_thorns' },
};
const BANDALAR_JOURNAL = [
  ['wildSlash', 'Every 20 sec, first at 12 sec', '5,377 Nature damage to everyone in front of him, up to 15 yards out, after a 1 sec cast. Only the tank stands there.'],
  ['forceOfNature', 'Every 60 sec, first at 20 sec', 'A 10 sec channel that wakes seven Treants around the edge. The off-tank brings them to him: cleave them down. (28,634 health each; the rest of the raid wears them down too.)'],
  ['entanglingRoots', 'Every 60 sec, first at 46 sec', 'A 3 sec cast. Five raiders are rooted for 9 sec, just before Heaven\'s Wrath. A healer dispels you within a few seconds here; you can still act.'],
  ['heavensWrath', 'Every 60 sec, first at 49 sec', 'Three raiders are marked after a 2 sec cast. 6 sec later each goes off for 2,450 Nature damage on everyone within 10 yards. Marked: run out. Not marked: stay away from them. (A damage dealer or healer is always one of the three here, to practise it.)'],
  ['thornsAura', 'Always', 'Every melee hit on him costs you 80 Nature damage.'],
];

// health: the boss's classic 40-man health (APPROX: no Classic database at hand gives them; Settings → Fight, "Real
// boss health", fights to the death against it). look: the boss's skin and size (the Brute's body recoloured).
export const ENCOUNTERS = {
  dummies: { name: 'Training dummies' },
  brute: {
    name: 'Ragefire Brute',
    boss: true, mechanics: BRUTE, info: BRUTE_INFO,
    description: 'Stay behind it (frontal Cleave), move out of Flame Patches, keep your distance when it starts War Stomp, and live through Fire Nova.',
  },
  // Onyxia in her lair (js/world/onyxia.js): her whelps are extra targets (adds), and the arena becomes the lair.
  onyxia: {
    name: 'Onyxia', boss: 'onyxia', adds: ONYXIA_WHELPS, addName: 'Onyxian Whelp', lair: 'onyxiasLair', health: 1110000,
    description: "Onyxia's Lair: fight from her side (Flame Breath in front, Tail Sweep behind). At 65% she flies: kill the whelps, get out of Deep Breath. At 40% she lands: Bellowing Roar fears, the lava cracks erupt.",
  },
  // ---- Hyjal Summit (20 players) ----
  // Bandalar, the raid's first boss (world/bandalar.js runs him and wakes his Treants; the numbers and their sources
  // are at BANDALAR_MECH). health: his maximum health in both logs. gameZone: he is fought in Hyjal Summit whatever the
  // zone in the top bar.
  bandalar: {
    name: 'Bandalar, Summit Guardian', raid: 'Hyjal Summit', lair: 'rootspire', gameZone: 'hyjalSummit', boss: 'bandalar', health: 1505108, melee: BANDALAR_MELEE, look: { skin: 0x7a5a3a, scale: 3.2, shape: 'bandalar' },
    adds: 7, addName: 'Treant', mechanics: BANDALAR_MECH, info: BANDALAR_INFO, journal: BANDALAR_JOURNAL,
    description: 'Bandalar, Summit Guardian: stay behind him (Wild Slash). Force of Nature wakes Treants around the Rootspire: cleave them on him. Entangling Roots come just before Heaven\'s Wrath: marked, get 10 yards away from everyone before it goes off.',
  },
  // The raid's other twelve (world/hyjal-bosses.js, run by world/hyjal.js).
  ...HYJAL_BOSSES,
  // ---- Blackwing Lair ----
  broodlord: {
    name: 'Broodlord Lashlayer', raid: 'Blackwing Lair', area: 'blackwingLair', boss: true, health: 1070000, look: { skin: 0x3a4aa0, scale: 2.8, shape: 'broodlord' },
    mechanics: {
      blastWave: { kind: 'stomp', name: 'Blast Wave', first: 10, every: 20, cast: 1, radius: 10, amount: 1300, school: 'fire', knockback: 6 },
      cleave: { kind: 'cleave', name: 'Cleave', first: 6, every: 9, cast: 1, radius: 9, halfAngle: Math.PI / 3, amount: 1800 },
    },
    info: { blastWave: { name: 'Blast Wave', icon: 'spell_holy_excorcism_02' }, cleave: { name: 'Cleave', icon: 'ability_warrior_cleave' } },
    description: 'Broodlord Lashlayer: stay out of his front (Cleave); Blast Wave hits everyone near him every 20 sec.',
  },
  vaelastrasz: {
    name: 'Vaelastrasz the Corrupt', raid: 'Blackwing Lair', area: 'blackwingLair', boss: true, health: 1000000, look: { skin: 0x9a2a1a, scale: 3.4, shape: 'vaelastrasz' },
    mechanics: {
      flameBreath: { kind: 'cleave', name: 'Flame Breath', first: 6, every: 11, cast: 1.5, radius: 14, halfAngle: Math.PI / 4, amount: 2200, school: 'fire' },
      fireNova: { kind: 'nova', name: 'Fire Nova', first: 4, every: 6, cast: 0.5, amount: 300, school: 'fire', quiet: true },
      burningAdrenaline: { kind: 'patch', name: 'Burning Adrenaline', first: 15, every: 15, cast: 1, radius: 5, duration: 3, tick: 1, amount: 900, school: 'fire' },
    },
    info: { flameBreath: { name: 'Flame Breath', icon: 'spell_fire_fire' }, fireNova: { name: 'Fire Nova', icon: 'spell_fire_sealoffire' }, burningAdrenaline: { name: 'Burning Adrenaline', icon: 'inv_gauntlets_03' } },
    description: 'Vaelastrasz the Corrupt: a race, Fire Nova never stops; never in front of him (Flame Breath), and away from the raid with Burning Adrenaline.',
  },
  chromaggus: {
    name: 'Chromaggus', raid: 'Blackwing Lair', area: 'blackwingLair', boss: true, health: 1500000, look: { skin: 0x8a5a2a, scale: 3.6, shape: 'chromaggus' },
    mechanics: {
      incinerate: { kind: 'nova', name: 'Incinerate', first: 30, every: 60, cast: 2, amount: 1500, school: 'fire' },
      corrosiveAcid: { kind: 'nova', name: 'Corrosive Acid', first: 60, every: 60, cast: 2, amount: 1200, school: 'nature' },
      frenzy: { kind: 'cleave', name: 'Frenzied Bite', first: 6, every: 8, cast: 0.5, radius: 9, halfAngle: Math.PI / 3, amount: 1400 },
    },
    info: { incinerate: { name: 'Incinerate', icon: 'spell_fire_flameshock' }, corrosiveAcid: { name: 'Corrosive Acid', icon: 'spell_nature_acid_01' }, frenzy: { name: 'Frenzied Bite', icon: 'ability_druid_ferociousbite' } },
    description: 'Chromaggus: his breaths (Incinerate, Corrosive Acid) hit the whole raid every 30 seconds in turn; keep out of his front.',
  },
  nefarian: {
    name: 'Nefarian', raid: 'Blackwing Lair', area: 'blackwingLair', boss: true, health: 2000000, look: { skin: 0x1a1418, scale: 3.8, shape: 'nefarian' },
    mechanics: {
      shadowFlame: { kind: 'cleave', name: 'Shadow Flame', first: 10, every: 14, cast: 2, radius: 15, halfAngle: Math.PI / 4, amount: 2600, school: 'shadow' },
      bellowingRoar: { kind: 'fear', name: 'Bellowing Roar', first: 18, every: 30, cast: 1.5, radius: 40, duration: 3 },
      veilOfShadow: { kind: 'nova', name: 'Veil of Shadow', first: 14, every: 16, cast: 0.5, amount: 500, school: 'shadow' },
    },
    info: { shadowFlame: { name: 'Shadow Flame', icon: 'spell_fire_incinerate' }, bellowingRoar: { name: 'Bellowing Roar', icon: 'spell_shadow_psychicscream' }, veilOfShadow: { name: 'Veil of Shadow', icon: 'spell_shadow_gathershadows' } },
    description: 'Nefarian: never in front of him (Shadow Flame); Bellowing Roar fears everyone; Veil of Shadow hits the raid.',
  },
  // ---- Naxxramas ----
  patchwerk: {
    name: 'Patchwerk', raid: 'Naxxramas', area: 'naxxramas', boss: true, health: 4264000, look: { skin: 0x8c9a72, scale: 4.2, width: 1.3, shape: 'patchwerk' },
    mechanics: {
      // A tank-and-spank: Hateful Strike is the tanks' worry; at 7 min he goes berserk and the raid dies.
      berserk: { kind: 'berserk', name: 'Berserk', first: 420, every: 2, cast: 0, amount: 6000 },
    },
    info: { berserk: { name: 'Berserk', icon: 'racial_troll_berserk' } },
    description: 'Patchwerk: a pure damage race. Kill him before he goes berserk at 7 minutes.',
  },
  grobbulus: {
    name: 'Grobbulus', raid: 'Naxxramas', area: 'naxxramas', boss: true, health: 1800000, look: { skin: 0x5a8a4a, scale: 3.8, width: 1.25, shape: 'grobbulus' },
    mechanics: {
      slimeSpray: { kind: 'cleave', name: 'Slime Spray', first: 8, every: 15, cast: 1, radius: 12, halfAngle: Math.PI / 3, amount: 1500, school: 'nature' },
      poisonCloud: { kind: 'patch', name: 'Poison Cloud', first: 12, every: 15, cast: 1.5, radius: 5, duration: 15, tick: 1, amount: 450, school: 'nature' },
      injection: { kind: 'nova', name: 'Mutating Injection', first: 18, every: 20, cast: 1, amount: 600, school: 'nature' },
    },
    info: { slimeSpray: { name: 'Slime Spray', icon: 'inv_misc_slime_01' }, poisonCloud: { name: 'Poison Cloud', icon: 'spell_nature_abolishmagic' }, injection: { name: 'Mutating Injection', icon: 'spell_shadow_callofbone' } },
    description: 'Grobbulus: out of his front (Slime Spray) and out of the Poison Clouds he leaves behind him.',
  },
  gluth: {
    name: 'Gluth', raid: 'Naxxramas', area: 'naxxramas', boss: true, health: 1700000, look: { skin: 0x6a7a5a, scale: 3.6, shape: 'gluth' },
    mechanics: {
      roar: { kind: 'fear', name: 'Terrifying Roar', first: 12, every: 20, cast: 1, radius: 20, duration: 3 },
      decimate: { kind: 'nova', name: 'Decimate', first: 105, every: 105, cast: 3, amount: 2600 },
      enrage: { kind: 'berserk', name: 'Berserk', first: 480, every: 2, cast: 0, amount: 6000 },
    },
    info: { roar: { name: 'Terrifying Roar', icon: 'ability_devour' }, decimate: { name: 'Decimate', icon: 'inv_shield_01' }, enrage: { name: 'Berserk', icon: 'racial_troll_berserk' } },
    description: 'Gluth: Terrifying Roar fears those near him; every 105 seconds Decimate tears into the whole raid: be healed up for it. Berserk at 8 minutes.',
  },
  loatheb: {
    name: 'Loatheb', raid: 'Naxxramas', area: 'naxxramas', boss: true, health: 2500000, look: { skin: 0x6a7a4a, scale: 3.6, shape: 'loatheb' },
    mechanics: {
      poisonAura: { kind: 'nova', name: 'Poison Aura', first: 3, every: 3, cast: 0, amount: 120, school: 'nature', quiet: true },
      inevitableDoom: { kind: 'nova', name: 'Inevitable Doom', first: 30, every: 30, cast: 1, amount: 1600, school: 'shadow' },
      enrage: { kind: 'berserk', name: 'Berserk', first: 600, every: 2, cast: 0, amount: 6000 },
    },
    info: { poisonAura: { name: 'Poison Aura', icon: 'spell_nature_corrosivebreath' }, inevitableDoom: { name: 'Inevitable Doom', icon: 'spell_shadow_nightofthedead' }, enrage: { name: 'Berserk', icon: 'racial_troll_berserk' } },
    description: 'Loatheb: Poison Aura never stops; Inevitable Doom hits everyone every 30 seconds. Healing is scarce in the real fight (Corrupted Mind); here it is a damage race.',
  },
  // ---- Ruins of Ahn'Qiraj (20 players; health APPROX) ----
  kurinnaxx: {
    name: 'Kurinnaxx', raid: "Ruins of Ahn'Qiraj", area: 'ruinsOfAhnQiraj', boss: true, health: 300000, look: { skin: 0x9a7a4a, scale: 3.4, shape: 'kurinnaxx' },
    mechanics: {
      wideSlash: { kind: 'cleave', name: 'Wide Slash', first: 6, every: 10, cast: 1, radius: 9, halfAngle: Math.PI / 3, amount: 1500 },
      sandTrap: { kind: 'patch', name: 'Sand Trap', first: 10, every: 15, cast: 1.5, radius: 4, duration: 8, tick: 1, amount: 400, school: 'nature' },
    },
    info: { wideSlash: { name: 'Wide Slash', icon: 'ability_warrior_cleave' }, sandTrap: { name: 'Sand Trap', icon: 'ability_hunter_snaketrap' } },
    description: 'Kurinnaxx: stay out of his front (Wide Slash) and out of the Sand Traps that open under you.',
  },
  rajaxx: {
    name: 'General Rajaxx', raid: "Ruins of Ahn'Qiraj", area: 'ruinsOfAhnQiraj', boss: true, health: 350000, look: { skin: 0x7a5a3a, scale: 3.2, shape: 'rajaxx' },
    mechanics: {
      thundercrash: { kind: 'nova', name: 'Thundercrash', first: 12, every: 20, cast: 1.5, amount: 1100 },
      thunderclap: { kind: 'stomp', name: 'Thunderclap', first: 7, every: 14, cast: 1, radius: 10, amount: 700, knockback: 0 },
    },
    info: { thundercrash: { name: 'Thundercrash', icon: 'spell_nature_thunderclap' }, thunderclap: { name: 'Thunderclap', icon: 'ability_thunderclap' } },
    description: 'General Rajaxx: Thundercrash hits the whole raid hard; get out of Thunderclap\'s reach.',
  },
  moam: {
    name: 'Moam', raid: "Ruins of Ahn'Qiraj", area: 'ruinsOfAhnQiraj', boss: true, health: 400000, look: { skin: 0x2a2a34, scale: 3.8, shape: 'moam' },
    mechanics: {
      trample: { kind: 'stomp', name: 'Trample', first: 9, every: 16, cast: 1.5, radius: 8, amount: 900, knockback: 6 },
      arcaneEruption: { kind: 'nova', name: 'Arcane Eruption', first: 50, every: 50, cast: 3, amount: 1700, school: 'arcane' },
    },
    info: { trample: { name: 'Trample', icon: 'ability_warstomp' }, arcaneEruption: { name: 'Arcane Eruption', icon: 'spell_nature_wispsplode' } },
    description: 'Moam: Trample throws back everyone near him; when his mana fills (every 50 seconds here) Arcane Eruption hits the whole raid: be healed up for it.',
  },
  buru: {
    name: 'Buru the Gorger', raid: "Ruins of Ahn'Qiraj", area: 'ruinsOfAhnQiraj', boss: true, health: 500000, look: { skin: 0x6a5a3a, scale: 3.4, shape: 'buru' },
    mechanics: {
      eggs: { kind: 'patch', name: 'Exploding Egg', first: 12, every: 18, cast: 2, radius: 5, duration: 3, tick: 1, amount: 700, school: 'physical' },
      creepingPlague: { kind: 'nova', name: 'Creeping Plague', first: 20, every: 12, cast: 1, amount: 400, school: 'nature' },
    },
    info: { eggs: { name: 'Exploding Egg', icon: 'inv_egg_02' }, creepingPlague: { name: 'Creeping Plague', icon: 'spell_shadow_creepingplague' } },
    description: 'Buru the Gorger: get away from the eggs before they burst; Creeping Plague eats at the whole raid.',
  },
  ayamiss: {
    name: 'Ayamiss the Hunter', raid: "Ruins of Ahn'Qiraj", area: 'ruinsOfAhnQiraj', boss: true, health: 330000, look: { skin: 0x8a6a1a, scale: 3.0, shape: 'ayamiss' },
    mechanics: {
      stingerSpray: { kind: 'nova', name: 'Stinger Spray', first: 8, every: 12, cast: 1, amount: 550, school: 'nature' },
      swarm: { kind: 'patch', name: 'Hive Zara Swarm', first: 14, every: 18, cast: 1.5, radius: 4.5, duration: 6, tick: 1, amount: 350, school: 'nature' },
    },
    info: { stingerSpray: { name: 'Stinger Spray', icon: 'inv_misc_monsterspidercarapace_01' }, swarm: { name: 'Hive Zara Swarm', icon: 'spell_nature_insectswarm' } },
    description: 'Ayamiss the Hunter: Stinger Spray hits the whole raid; step out of her larvae\'s swarm.',
  },
  ossirian: {
    name: 'Ossirian the Unscarred', raid: "Ruins of Ahn'Qiraj", area: 'ruinsOfAhnQiraj', boss: true, health: 650000, look: { skin: 0x8a6a4a, scale: 3.9, shape: 'ossirian' },
    mechanics: {
      warStomp: { kind: 'stomp', name: 'War Stomp', first: 10, every: 18, cast: 1.5, radius: 10, amount: 1000, knockback: 6 },
      sandVortex: { kind: 'patch', name: 'Sand Vortex', first: 14, every: 16, cast: 1.5, radius: 5, duration: 8, tick: 1, amount: 500 },
      supreme: { kind: 'berserk', name: 'Supreme Mode', first: 480, every: 2, cast: 0, amount: 6000 },
    },
    info: { warStomp: { name: 'War Stomp', icon: 'ability_warstomp' }, sandVortex: { name: 'Sand Vortex', icon: 'spell_nature_cyclone' }, supreme: { name: 'Supreme Mode', icon: 'spell_nature_unrelentingstorm' } },
    description: 'Ossirian the Unscarred: get out of War Stomp\'s reach and the Sand Vortexes; kill him before he turns supreme (here at 8 minutes, without the crystals to weaken him).',
  },
};

const HEALING_PER_SECOND = 0.03; // your healers, as a share of maximum health

// A classic boss's body: the Brute's, in its own skin colour, size and pieces (world/raid-bosses.js, where it lives so
// Bandalar's module can dress its Treants too). area: the raid it is fought in (world/environment.js ZONE_LOOKS).
export { dressBoss };

export class BruteEncounter {
  // onMessage(text): a plain raid warning. onAlert({ key, phase: 'cast' | 'land', cast }): the raid pack's alerts;
  // when it is given (and returns true) it replaces the raid warning for that mechanic. def: the encounter (its
  // mechanics and their info; the Brute's by default).
  constructor(fight, arena, onMessage, onAlert = null, def = ENCOUNTERS.brute) {
    this.f = fight;
    this.a = arena;
    this.say = onMessage;
    this.alert = onAlert;
    this.mech = def.mechanics || BRUTE;
    this.info = def.info || BRUTE_INFO;
    this.casting = null; // { name, start, end } for the boss cast bar
    this.patches = [];
    this.next = Object.fromEntries(Object.entries(this.mech).map(([k, m]) => [k, m.first]));
    this.lastHeal = 0;
    this.lastTankSwing = 0;
  }

  // Called every frame after the fight has advanced.
  update() {
    const f = this.f;
    if (!f.started || f.over) return;
    const t = f.t;
    this.upkeep(t);
    for (const [key, m] of Object.entries(this.mech)) {
      if (t >= this.next[key] - m.cast && !this.pending(key)) this.begin(key, m);
    }
    this.resolve(t);
    this.burn(t);
  }

  // What goes on whatever the boss does: your healers, and his blows at the NPC tank.
  upkeep(t) {
    const f = this.f;
    // Healers keep you up.
    while (this.lastHeal + 1 <= t) {
      this.lastHeal += 1;
      if (!f.dead) f.heal(f.maxHealth * HEALING_PER_SECOND);
    }
    // The boss beats on the NPC tank (a player tank's hits come from the fight, see main.js).
    if (this.a.tank && t - this.lastTankSwing >= 2) {
      this.lastTankSwing = t;
      if (!this.casting) this.a.bossSwing(false);
    }
  }

  pending(key) { return this.casting && this.casting.key === key; }

  // A mechanic's damage on you: its own number, or a share of your health (the Brute).
  dmg(m) { return m.amount != null ? m.amount : this.f.maxHealth * m.damage; }

  // Seconds until each mechanic lands, for the boss timers: [{ key, left, total }].
  timers() {
    const t = this.f.t;
    return Object.entries(this.mech).map(([key, m]) => {
      const left = this.pending(key) ? this.casting.end - t : this.next[key] - t;
      return { key, left, total: this.pending(key) ? m.cast : m.every };
    });
  }

  // Standing in fire on the ground (GTFO).
  inFire() {
    const p = this.a.playerPos();
    return this.patches.some((patch) => patch.end > this.f.t && Math.hypot(p.x - patch.x, p.z - patch.z) <= patch.radius);
  }

  // The raid pack's alert, or the plain raid warning when there is none.
  notify(key, phase, text) {
    const handled = this.alert && this.alert({ key, phase, cast: this.mech[key].cast, info: this.info[key] });
    if (!handled && text) this.say(text);
  }

  // Starts a cast: shows the telegraph and the cast bar.
  begin(key, m) {
    if (this.casting) return; // one cast at a time; the next one waits
    const t = this.f.t;
    this.casting = { key, name: m.name, start: t, end: t + m.cast };
    const p = this.a.playerPos();
    const bossRadius = this.a.dummies[0].userData.radius;
    if (m.kind === 'cleave') { this.a.telegraphCone(m.radius + bossRadius, m.halfAngle, m.cast); this.notify(key, 'cast', null); }
    if (m.kind === 'patch') {
      this.casting.x = p.x;
      this.casting.z = p.z;
      this.a.groundCircle(p.x, p.z, m.radius, m.cast, 'warn');
      this.notify(key, 'cast', `${m.name} under you - move!`);
    }
    if (m.kind === 'stomp') {
      this.a.ring(m.radius + bossRadius, m.cast, 0xffb020);
      this.notify(key, 'cast', `${m.name} - get away from the boss!`);
    }
    if (m.kind === 'fear') {
      this.a.ring(m.radius + bossRadius, m.cast, 0x9a5cff);
      this.notify(key, 'cast', `${m.name} - fear incoming!`);
    }
    if (m.kind === 'nova' && !m.quiet) this.notify(key, 'cast', `${m.name} incoming`); // quiet: a steady pulse, not worth a warning
    if (m.kind === 'berserk' && !this.berserk) { this.berserk = true; this.say(`${m.name}! The boss is enraged.`); }
  }

  // Lands the cast that just finished.
  resolve(t) {
    const c = this.casting;
    if (!c || t < c.end) return;
    const m = this.mech[c.key];
    const f = this.f;
    const g = f.geo;
    this.casting = null;
    this.next[c.key] = c.end + m.every;
    const school = m.school || 'physical';

    if (m.kind === 'cleave') {
      this.a.bossSwing(true);
      this.a.shake(0.15);
      if (g.dist[0] <= m.radius && g.angle[0] < m.halfAngle) {
        f.takeDamage(this.dmg(m), { school, name: m.name });
        this.a.shake(0.45);
        this.notify(c.key, 'hit', `You were hit by ${m.name} - stand behind the boss!`);
      }
    } else if (m.kind === 'patch') {
      this.patches.push({ x: c.x, z: c.z, radius: m.radius, m, end: t + m.duration, nextTick: t, effect: this.a.groundCircle(c.x, c.z, m.radius, m.duration, 'fire', m.color) });
    } else if (m.kind === 'nova' || m.kind === 'berserk') {
      this.a.ring(30, 0.8, school === 'shadow' ? 0x8a4cff : 0xff5a1a);
      this.a.shake(0.12);
      f.takeDamage(this.dmg(m), { school, name: m.name });
    } else if (m.kind === 'stomp') {
      this.a.bossSwing(true);
      this.a.shake(0.7); // the ground shakes for everyone
      if (g.dist[0] <= m.radius) {
        f.takeDamage(this.dmg(m), { school, name: m.name });
        if (m.knockback) this.a.knockback(m.knockback);
      }
    } else if (m.kind === 'fear') {
      // You run in fear (world/arena.js), which stops a cast, unless you are immune (Berserker Rage, Death Wish, Will of
      // the Forsaken: arena.fearImmune).
      if (g.dist[0] <= m.radius && !f.dead && this.a.fear(m.duration)) {
        this.notify(c.key, 'hit', `${m.name}: you are feared for ${m.duration} sec`);
      }
    }
    // The rest of the raid (main.js: the NPC tank and raiders) gets it too, and gets out of it or not.
    if (this.onLand) this.onLand(m);
  }

  // Fire on the ground burns while you stand in it.
  burn(t) {
    const p = this.a.playerPos();
    this.patches = this.patches.filter((patch) => patch.end > t);
    for (const patch of this.patches) {
      if (t < patch.nextTick) continue;
      patch.nextTick = t + patch.m.tick;
      if (patch.m.amount === 0) continue; // it does something else than burn (a whirlwind)
      if (Math.hypot(p.x - patch.x, p.z - patch.z) <= patch.radius) {
        this.f.takeDamage(this.dmg(patch.m), { school: patch.m.school || 'fire', name: patch.m.name });
      }
      if (patch.m.then) patch.m = { ...patch.m, amount: patch.m.then, then: 0 }; // then: what lands hits harder than the pool it leaves
    }
  }
}
