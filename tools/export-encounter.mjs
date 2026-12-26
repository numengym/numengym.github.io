// Exports the trainer's Hyjal Summit bosses (js/world/hyjal-bosses.js, and Bandalar in js/world/encounter.js) as data for
// wowsims, where the one boss AI in tools/wowsims-encounter/gym_encounter_ai.go plays them all.
//
//   node tools/export-encounter.mjs             writes every boss to tools/wowsims-encounter/gym_encounters/
//   node tools/export-encounter.mjs anara       prints one
//
// wowsims has no positions, so what a raider walks out of is exported as avoided: the boss still casts it, and it hits
// nobody. What does not go over at all is listed in each file's notes. A mechanic, or a field of one, that this script
// does not know is an error, so nothing goes missing without a word.
import { readFileSync, writeFileSync } from 'node:fs';
import { HYJAL_BOSSES } from '../js/world/hyjal-bosses.js';
import { BOSS_MELEE } from '../js/data/warrior.js';

// Bandalar's numbers sit in a file that draws with three.js, which node does not have: they are read out of its text.
const encounterSource = readFileSync(new URL('../js/world/encounter.js', import.meta.url), 'utf8');
const constant = (name) => {
  const found = encounterSource.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\});?\\n`));
  if (!found) throw new Error(`${name} is not in js/world/encounter.js any more`);
  return Function(`return (${found[1]})`)();
};
const BANDALAR = {
  name: 'Bandalar, Summit Guardian', raid: 'Hyjal Summit', mechanics: constant('BANDALAR_MECH'), melee: constant('BANDALAR_MELEE'),
  health: Number(encounterSource.match(/name: 'Bandalar, Summit Guardian'.*? health: (\d+)/)[1]),
  // world/bandalar.js TREANT.
  pack: [{ key: 'treant', name: 'Treant', slots: 7, health: 28634, kills: 25, role: 'boss' }],
};

const OUT = new URL('./wowsims-encounter/gym_encounters/', import.meta.url);
// Hyjal Summit's melee multiplier (wowsims ExpectedStatMod for map difficulty 6007). The trainer's blows have it in them;
// wowsims puts it on itself, so it comes off here.
const MELEE_MOD = 1.05;
const RAID_SIZE = 20;
const ADD_FIRST = 3;        // when an add first acts after it came, unless it says (world/hyjal.js wake)
const RUN_IN = 21;          // yards an add runs from the edge to the boss, where the raid starts on it (world/hyjal.js moveAdd)
const RAID_WIDE = 40;       // a burst this wide hits everyone

// The game's ids, all from the log the numbers come from (the report at the top of hyjal-bosses.js). spells: a mechanic's or
// an add's `info` key; dots: where what it leaves has an id of its own. mob: creature types from a Hyjal encounter pack
// made for wowsims by raiders, not from the game's files; Sylvestris, Stormwraith, Minderel and most adds: unknown.
const ELF = { mobType: 'MobTypeHumanoid', creatureFamily: 'CreatureFamilyElf' };
const type = (mobType) => ({ mobType });
const IDS = {
  bandalar: { npc: 249790, ...ELF, adds: { treant: 249823 }, addTypes: { treant: { mobType: 'MobTypeElemental', creatureFamily: 'CreatureFamilyPlant' } },
    spells: { wildSlash: 1250494, forceOfNature: 1250316, entanglingRoots: 1250381, heavensWrath: 1250396 } },
  gloomlurker: { npc: 250070, ...type('MobTypeElemental'), adds: { horror: 257495 },
    spells: { gruesomeWail: 1271848, beseech: 1315307, mournfulBlow: 1306438, writhingAgony: 1271867 } },
  gharalis: { npc: 250075, ...type('MobTypeUndead'), spells: { rottingSpit: 1263738, boilingScream: 1263086, reekingMiasma: 1298627, viciousBite: 1263129 } },
  kathris: { npc: 250077, ...type('MobTypeUndead'), adds: { soul: 256819 },
    spells: { soulTether: 1270498, soulRip: 1286298, shadowVent: 1289433, shroudingBolt: 1269404, torturedMind: 1289435, haunt: 1269554, auraOfFear: 1294620 } },
  ancientOfDecay: { npc: 250076, ...type('MobTypeElemental'), spells: { putridStrike: 1258277, mycosis: 1258747, rottingBreath: 1258572, putrefaction: 1315449 } },
  battalion: { npc: 250081, ...ELF, adds: { archer: 264137, huntress: 264133, dryad: 264134, sapling: 264138 },
    spells: { chaosBrand: 1290793, felKindling: 1290729, curse: 1313152, boulderToss: 1291080, avalanche: 1291107, phasicRend: 1291146, arcaneBloom: 1291383, aegisPools: 1291149,
      arrow: 1294122, glaive: 1289449, poisonSpear: 1294189 }, bursts: { phasicRend: 1294938 } },
  sylvestris: { npc: 257638, spells: { chargedShot: 1272771, ricochet: 1272758, rainOfArrows: 1272606, ruination: 1272973, rupture: 1272982, stormLeap: 1272962, lightningAura: 1307008 } },
  anara: { npc: 249787, ...ELF, armorClass: 'ClassPaladin',
    spells: { lunarMark: 1271351, lunarFire: 1270650, starfall: 1286114, lunarCascade: 1294848, umbralMark: 1271352, umbralFire: 1270651 }, bursts: { lunarFire: 1270830 } },
  minderel: { npc: 253861, adds: { huntress: 254161, sentinel: 270731, talon: 270764, claw: 270765 },
    spells: { lunarRage: 1306794, lucentBeam: 1300821, moonfire: 1331079, cyclone: 1289916, faerieFire: 1289452, glaive: 1288471 } },
  stillwind: { npc: 250074, ...ELF, missesTank: ['multiShot'], spells: { multiShot: 1289053, burningBlade: 1294269, serratedBarb: 1287976, chillingBlade: 1294273, freezingArrow: 1288847, howlingWind: 1285990, pierceArmor: 1288908 } },
  council: { npc: 250084, ...ELF, mates: [250085, 250083, 250082], adds: { treant: 275929 },
    spells: { sunfire: 1280669, starsurge: 1280472, insectSwarm: 1289133, arcaneWrath: 1280471, forceOfNature: 1281765, hurricane: 1289130, rake: 1289140, bite: 1289142, rip: 1289141, maul: 1289144 } },
  nythus: { npc: 250078, ...type('MobTypeDragonkin'), adds: { bramble: 257210 },
    spells: { agony: 1270260, breath: 1315237, emeraldLightning: 1270262, brambles: 1271000, unstableDream: 1270643 } },
  wildKing: { npc: 250079, ...ELF, adds: { tomb: 256746, spirit: 256654 },
    spells: { cosmicWrath: 1270178, dreamfall: 1269185, malignancy: 1269624, silkenTomb: 0, laceration: 1269603, screech: 1269585, chainLightning: 1269904, wildForm: 1269150 } },
};

// The fields of a mechanic that say how it looks, sounds or is practised, and mean nothing to a sim.
const TRAINER_ONLY = ['kind', 'name', 'call', 'tip', 'quiet', 'color', 'you'];
const TIMING = ['phase', 'first', 'every', 'times', 'at', 'cast', 'who'];
// What each kind may have besides; one that is not here is an error.
const FIELDS = {
  nova: ['amount', 'school', 'knockback'], strike: ['on', 'count', 'amount', 'school', 'knockback', 'bleed', 'dot', 'splash', 'zone', 'grows', 'growsEvery', 'fear'],
  cleave: ['amount', 'school', 'radius', 'halfAngle'], stomp: ['amount', 'school', 'radius'], pulse: ['tick', 'amount', 'school'],
  train: ['on', 'count', 'delay', 'ticks', 'tick', 'amount', 'channel', 'school', 'knockback', 'zone', 'mushroom'], summon: ['delay', 'adds', 'counts'],
  patch: ['radius', 'duration', 'tick', 'amount', 'then', 'spots', 'school'], tornado: ['count', 'fan', 'radius', 'speed', 'duration', 'tick', 'amount', 'toss', 'school'],
  gust: ['knockback'], enrage: ['harder'], cast: [], shield: ['absorb', 'duration'], interrupt: ['raidKick', 'stops', 'heal'],
  roots: ['count', 'duration', 'dispel', 'school'], mark: ['count', 'fuse', 'radius', 'amount', 'school'],
};
const round = (x, digits = 1) => Math.round(x * 10 ** digits) / 10 ** digits;
const melee = (m) => ({ minBaseDamage: round(m.min / MELEE_MOD), swingSeconds: m.speed });
const always = (list) => (Array.isArray(list) ? list : [list]);

function exportBoss(key) {
  const def = key === 'bandalar' ? BANDALAR : HYJAL_BOSSES[key];
  const ids = IDS[key];
  const fail = (what) => { throw new Error(`${def.name}: ${what}`); };
  const left = new Map(); // what is left out: why -> the mechanics
  const leave = (why, name) => left.set(why, [...new Set([...(left.get(why) || []), name])]);

  const mates = (def.mates || []).map((m, i) => ({ key: m.name.toLowerCase().replace(/\W+/g, '-'), name: m.name, npcId: ids.mates[i] }));
  // Whose cast it is: the boss's, or of one of the targets after him, in their order.
  const casters = [null, ...mates.map((m) => ({ caster: m.key })), ...(def.pack || []).flatMap((g) => Array.from({ length: g.slots }, (_, slot) => ({ caster: g.key, casterSlot: slot })))];

  // When it lands, in seconds from the pull or from the start of each of its phases; atHealth: shares of his health.
  const timing = (m) => {
    if (m.at) return { atHealth: m.at, timers: [] };
    const phases = m.phase ? always(m.phase) : [''];
    const of = (x, phase) => (x != null && typeof x === 'object' ? x[phase] : x);
    return { timers: phases.map((phase) => ({ ...(phase ? { phase } : {}), landsAt: m.times || [of(m.first, phase)], thenEvery: of(m.every, phase) || 0 })).filter((x) => x.landsAt[0] != null) };
  };

  // Damage over time, for as long as it stays on: to its end, or until the raid's healers or the water take it off.
  const dotOf = (k, m, d) => {
    if (d.zone) leave('What it leaves on the ground is avoided', d.zone.name || m.name);
    if (d.near) leave('Its damage to those near its carrier is avoided', m.name);
    if (d.roots) leave('Roots are left out (a rooted raider attacks on)', m.name);
    const off = d.wash || d.dispel || [d.duration, d.duration];
    const lasts = off.map((s) => Math.min(s, d.duration));
    if (!d.amount && !d.burst) return {};
    const dot = { damage: d.amount || 0, everySeconds: d.tick, lastsSeconds: lasts };
    if (d.burst) {
      const everyone = d.burst.radius >= RAID_WIDE;
      if (!everyone) leave('Its burst hits its carrier alone (the others keep away)', d.burst.name || m.name);
      dot.burst = { spellId: ids.bursts?.[k] || 0, damage: d.burst.amount, ...(everyone ? { raid: true } : {}) };
    }
    return { dot };
  };

  const abilities = [];
  const pulses = [];
  const phases = (def.phases || []).map((p) => ({
    key: p.key, name: p.title || def.name,
    ...(p.lasts ? { lastsSeconds: p.lasts } : p.clears ? { untilDead: p.clears } : p.until != null ? { untilHealth: p.until } : {}), ...(p.next ? { next: p.next } : {}),
    ...(p.melee ? { melee: melee(p.melee) } : {}), ...(p.stunned ? { stunned: true } : {}),
    // Next to immune: the raid leaves him for the adds. The sim takes him away for as long.
    ...(p.takes < 0.1 ? { away: true } : p.takes ? { damageTaken: p.takes } : {}),
  }));
  let enrage = null;

  for (const [k, m] of Object.entries(def.mechanics)) {
    const known = FIELDS[m.kind] || fail(`${k}: no kind ${m.kind}`);
    const odd = Object.keys(m).filter((f) => ![...TRAINER_ONLY, ...TIMING, ...known].includes(f));
    if (odd.length) fail(`${k}: cannot export ${odd.join(', ')}`);
    if (m.kind === 'interrupt') { leave('Interrupted in time, so left out', m.name); continue; }
    if (m.kind === 'shield') { leave('The shield is left out (what it absorbs counts as damage done)', m.name); continue; }
    if (m.kind === 'enrage') { enrage = { atHealth: m.at[0], damage: m.harder }; continue; }
    if (m.kind === 'pulse') {
      const { timers } = timing(m);
      pulses.push({ spellId: ids.spells[k], name: m.name, school: m.school || 'physical', damage: m.amount, everySeconds: m.tick, ...(timers[0].phase ? { phase: timers[0].phase } : {}), firstSeconds: timers[0].landsAt[0] });
      continue;
    }
    if (!(k in ids.spells) && m.kind !== 'summon') fail(`${k}: no spell id`);
    if (m.knockback) leave('Knockbacks are left out', m.name);
    const a = { spellId: ids.spells[k] || 0, name: m.name, ...(casters[m.who || 0] || {}), target: 'none', school: m.school || 'physical', damage: 0, castSeconds: m.cast || 0, ...timing(m) };
    const avoid = () => { a.avoided = true; leave('Cast, but it hits nobody, for everyone steps out of it', m.name); };
    if (m.kind === 'nova') Object.assign(a, { target: 'raid', damage: m.amount });
    // In the log Stillwind's Multi-Shot is aimed at raiders and never hits his tank.
    if (m.kind === 'cleave') { if (ids.missesTank?.includes(k)) avoid(); else { Object.assign(a, { target: 'tank', damage: m.amount }); leave('In front of him only the tank is hit', m.name); } }
    if (m.kind === 'stomp') Object.assign(a, { target: 'raid', damage: m.amount, withinYards: m.radius });
    if (['patch', 'tornado', 'gust', 'cast'].includes(m.kind)) { if (m.kind === 'patch' || m.kind === 'tornado') avoid(); }
    if (m.kind === 'roots') leave('Roots are left out (a rooted raider attacks on)', m.name);
    if (m.kind === 'mark') { Object.assign(a, { target: 'raid', raiders: m.count, dot: { damage: 0, everySeconds: m.fuse, lastsSeconds: [m.fuse, m.fuse], burst: { spellId: 0, damage: m.amount } } }); leave('Its burst hits its carrier alone (the others keep away)', m.name); }
    if (m.kind === 'train') {
      a.channelSeconds = m.channel || 0;
      if (m.on) avoid(); else Object.assign(a, { target: 'raid', ticks: { count: m.ticks, damage: m.amount, ...(m.count ? { raiders: m.count } : {}), firstSeconds: m.delay ?? m.tick, everySeconds: m.tick } });
    }
    if (m.kind === 'summon') Object.assign(a, { summons: Object.fromEntries(Object.entries(m.adds || { treant: 7 }).map(([g, n]) => [g, m.counts || [n]])), summonDelay: m.delay || 0 });
    if (m.kind === 'strike') {
      Object.assign(a, { target: m.on === 'tank' ? 'tank' : 'raid', damage: m.amount || 0 });
      if (m.on === 'raid') a.raiders = m.count;
      if (m.on === 'furthest') { a.raiders = 1; leave('Hits one raider at random, not the one furthest away', m.name); }
      if (m.bleed) a.ignoresArmor = true;
      if (m.grows) Object.assign(a, { growsTo: m.grows, growsEvery: m.growsEvery || 1 });
      if (m.splash) leave('Its damage to those near its target is avoided', m.name);
      if (m.zone) leave('What it leaves on the ground is avoided', m.zone.name || m.name);
      if (m.fear) leave('The fear is left out', m.name);
      if (m.dot) Object.assign(a, dotOf(k, m, m.dot));
      if (!a.damage && !a.dot) leave('The log shows no damage from it', m.name);
    }
    abilities.push(a);
  }

  const adds = (def.pack || []).map((g) => {
    // At the boss's feet the raid's cleaves reach it. Anywhere else it is no target: its damage lands, for as long as it lives.
    const reach = g.role === 'boss';
    if (!reach) leave('Out of a cleave\'s reach, so no target in the sim; what it does to the raid is in', g.name);
    if (g.reached || g.burst) leave('Killed before it gets where it is going', g.name);
    if (g.does && !ids.spells[g.info]) fail(`${g.key}: no spell id`);
    const { does } = g;
    return {
      key: g.key, name: g.name, npcId: ids.adds[g.key], ...(ids.addTypes?.[g.key] || {}), count: g.slots, health: g.health, lifeSeconds: g.kills, inReach: reach,
      ...(g.start ? { atPull: true } : reach && g.speed ? { runSeconds: round(RUN_IN / g.speed) } : {}),
      // on: everyone, whoever it holds, or so many raiders at random.
      ...(does ? { pulse: { spellId: ids.spells[g.info], name: does.name, school: does.school || 'physical', damage: does.amount, on: typeof does.count === 'number' ? 'some' : does.count === 'held' ? 'held' : 'all',
        ...(typeof does.count === 'number' ? { raiders: does.count } : {}), firstSeconds: g.first ?? ADD_FIRST, everySeconds: does.every } } : {}),
    };
  });
  if (def.tankHealing) leave('Two tanks take turns on him; here one takes it all', def.name);
  if (key === 'bandalar') leave('Its 80 Nature damage to whoever hits him in melee is left out', 'Thorns Aura');

  return {
    format: 'numen-gym-encounter', version: 2, source: 'https://numengym.github.io', key, raid: def.raid, name: def.name, npcId: ids.npc,
    mobType: ids.mobType || 'MobTypeUnknown', ...(ids.creatureFamily ? { creatureFamily: ids.creatureFamily } : {}), ...(ids.armorClass ? { armorClass: ids.armorClass } : {}), level: 63, mapDifficulty: 6007, raidSize: RAID_SIZE, health: def.health,
    melee: { ...melee(def.melee), spread: BOSS_MELEE.spread, attackPower: round(BOSS_MELEE.ap / MELEE_MOD) },
    phases, ...(enrage ? { enrage } : {}), mates, abilities, pulses, adds,
    notes: [
      `Measured from ${key === 'bandalar' ? 'two kills' : 'one kill'} on Warcraft Logs (December 2026); the timers are the same every pull. Damage is before armor and resistances.`,
      'How long an add lives is an estimate. A share of his health falls at that share of the fight\'s length.',
      ...[...left].map(([why, names]) => `${why}: ${names.join(', ')}.`),
    ],
  };
}

const text = (key) => `${JSON.stringify(exportBoss(key), null, 2)}\n`;
const key = process.argv[2];
if (key) {
  if (!IDS[key]) { console.error(`No such boss: ${key}. One of ${Object.keys(IDS).join(', ')}`); process.exit(1); }
  process.stdout.write(text(key));
} else {
  const missing = Object.keys(HYJAL_BOSSES).filter((k) => !IDS[k]);
  if (missing.length) throw new Error(`No ids for ${missing.join(', ')}`);
  for (const k of Object.keys(IDS)) writeFileSync(new URL(`${k}.json`, OUT), text(k));
  console.log(`${Object.keys(IDS).length} bosses written`);
}
