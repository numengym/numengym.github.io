// Warrior data for WoW Forever. Numbers come from wowsims/forever (MIT, https://github.com/wowsims/forever):
//   sim/core/spelldata/spells_auto_gen.go  - ability costs, cooldowns and damage
//   sim/warrior/*.go                       - how the abilities and talents behave
//   sim/core/rage.go, sim/core/target.go   - rage and attack table formulas
//   sim/core/base_stats*.go                - base stats and rating conversions
// Values marked APPROX are not stated directly in wowsims (the talent rank curves live in a separate
// generated table) and use the classic value instead. Check them against the wowsims sim.
import { RANGED_SHOTS } from './ranged-shots.js';

export const iconUrl = (icon) => `https://wow.zamimg.com/images/wow/icons/large/${icon}.jpg`;

// wowsims Stat enum (proto/common.proto).
export const STAT = {
  str: 0, agi: 1, sta: 2, int: 3, healing: 4, spellDmg: 5, arcaneDmg: 6, fireDmg: 7, frostDmg: 8, holyDmg: 9, natureDmg: 10,
  shadowDmg: 11, spellPen: 12, spi: 13, ap: 14, hit: 17, crit: 18, haste: 19,
  arpen: 20, expertise: 21, defense: 22, block: 23, blockValue: 24, dodge: 25, parry: 26,
  armor: 27, bonusArmor: 28, health: 29, mana: 30, mp5: 31, physDmg: 37, armorNoMods: 38, hp5: 39,
};

// Rating needed for 1% (sim/core/base_stats_auto_gen.go); defense rating is one defense skill point per point.
export const RATING = { hit: 10, crit: 14, haste: 10, expertise: 10, dodge: 12, parry: 15, block: 5, defense: 1 };
export const CRIT_PER_AGI = 0.05;
export const DODGE_PER_AGI = 0.05; // warriors: the crit per Agility (sim/core/base_stats.go dodgePerAgility)
// Each point of defense skill above 300 makes the boss miss, and you dodge, parry and block, 0.04% more, and takes
// 0.04% off its crit chance (sim/core/constants.go MissDodgeParryBlockCritChancePerDefense).
export const PER_DEFENSE = 0.04;
// Block value: 1 per 20 Strength, less 1, for classes that can use a shield (sim/core/unit.go BlockDamageReduction).
export const BLOCK_VALUE_PER_STR = 0.05;

// The wowsims "Raid Target" (db.json encounters, Default/Raid Target): a level 63 boss swinging every 3 s for
// 5085.15 x (1 + 0.116 x roll + its 337.47 attack power x 0.00143 / 1.05) before your armor (sim/core/attack.go
// EnemyWeaponDamage: with a creature melee mod, the attack power share is CreatureAutoAttackAPCoefficient 0.00143 over
// that mod, 1.05 here), 5.6% crit, 15% crushing blows (x1.5), and parry haste. Against you its table is
// sim/core/target.go NewAttackTable: 5% - 0.6% miss, your dodge - 0.6%, 5% - 0.6% + your parry, 5% - 0.6% + your
// block (with a shield), then crit, then crush, all on one roll (spell_outcome.go outcomeEnemyMeleeWhite).
// Since wowsims #1513 (5e2eadd, beebd82, e4c0b22; EV-0287): Ancient of Decay's swing in Hyjal Summit, 4843 base
// damage and 321.4 attack power times its creature melee mod 1.05 (sim/encounters/register_all.go). It was 6260
// x (1 + 0.5 x roll + 320 x 0.00052) every 2 s (EV-0275).
export const BOSS_MELEE = {
  min: 5085.15, spread: 0.116, speed: 3, ap: 337.47, apCoef: 0.00143 / 1.05, critPct: 5.6, crush: 0.15, levelDelta: -0.006,
};

// Level 60 warrior before race (sim/core/base_stats.go). Health is the class base plus 15 per Stamina
// above the first 20 (wowsims f56d0f2).
export const BASE = { str: 120, agi: 80, sta: 110, ap: 160, health: 1689 };

// Racials (sim/core/racials.go). `active` is the racial on the action bar; the rest are passives.
export const RACIALS = {
  RaceOrc: { active: { name: 'Blood Fury', spellId: 20572, icon: 'racial_orc_berserkerstrength', cd: 120, duration: 15, apMult: 1.1 } },
  // versus: 5% more damage to a creature type (Beast Slaying 20557; wowsims racials.go applyDamageVersus).
  RaceTroll: { versus: { creature: 'beast', damageMult: 1.05 }, active: { name: 'Berserking', spellId: 20554, icon: 'racial_troll_berserk', cd: 180, duration: 15, hasteMult: 1.1 } },
  RaceNightElf: { active: { name: "Elune's Light", spellId: 1259799, icon: 'spell_nature_moonglow', cd: 180, duration: 15, critPct: 10 } },
  // Eureka! 1259813: the warrior row's class masks reach these abilities' cost and direct damage.
  RaceGnome: {
    active: { name: 'Eureka!', spellId: 1259813, icon: 'inv_gnometoy', cd: 120, duration: 8, costPct: -10, damagePct: 10,
      abilities: ['bloodthirst', 'whirlwind', 'whirlwindOh', 'heroicStrike', 'cleave', 'execute', 'overpower', 'hamstring'] },
    maxRageMult: 1.05, // Expansive Mind
  },
  RaceHuman: { critPct: 1, spiMult: 0.1 },  // Ruthless; The Human Spirit (+10% Spirit)
  RaceDwarf: { hitPct: 1, versus: { creature: 'beast', damageMult: 1.05 } },   // Artisan's Precision, Big Game Hunter
  // Will of the Forsaken (7744, classic: not in wowsims): 5 sec immune to fear, usable while feared to break it; 2 min.
  RaceUndead: {
    touchOfTheGrave: { chance: 0.2, casterChance: 0.3, icd: 15, healthPct: 0.04 }, // 1260189 / 1260201 (0.3 for the casting classes) and 1260198: 4% of max health since build 71346 (5% before, wowsims 2fb1c66)
    active: { name: 'Will of the Forsaken', spellId: 7744, icon: 'spell_shadow_raisedead', cd: 120, duration: 5, fearImmune: true },
  },
  RaceHighOrderSkyborne: { attackSpeedMult: 1.02, versus: { creature: 'elemental', damageMult: 1.05 } },  // Wind Blessed, Elemental Insight
  RaceWindshaperSkyborne: { attackSpeedMult: 1.02, versus: { creature: 'elemental', damageMult: 1.05 } },
};

// Distances in yards (sim/core MaxMeleeRange; Whirlwind 1680 RadiusMax 8).
export const RANGE = { melee: 5, whirlwind: 8, dummyRadius: 1 };

// Abilities that need the target in melee range and in front of you.
export const MELEE_ABILITIES = new Set(['bloodthirst', 'execute', 'hamstring', 'overpower', 'rend', 'sunderArmor', 'mortalStrike', 'slam', 'spearingStrike',
  'shieldSlam', 'revenge', 'concussionBlow', 'shieldBash']);

export const PLAYER_LEVEL = 60;
export const BOSS_LEVEL = 63;
export const BOSS_ARMOR = 3731; // APPROX: classic level 63 boss armor

// Race offsets (sim/core/base_stats.go RaceOffsets). skill = weapon skill bonus by wowsims WeaponType;
// Forever has no racial weapon skill (sim/core/character_constants.go ClassWeaponSkills).
export const RACES = {
  RaceHuman: { id: 4, name: 'Human', str: 0, agi: 0, sta: 0, int: 0, spi: 0, skill: {} },
  RaceOrc: { id: 6, name: 'Orc', str: 3, agi: -3, sta: 2, int: -3, spi: 3, skill: {} },
  RaceDwarf: { id: 2, name: 'Dwarf', str: 2, agi: -4, sta: 3, int: -1, spi: -1, skill: {} },
  RaceNightElf: { id: 5, name: 'Night Elf', str: -3, agi: 5, sta: -1, int: 0, spi: 0, skill: {} },
  RaceGnome: { id: 3, name: 'Gnome', str: -5, agi: 3, sta: -1, int: 3, spi: 0, skill: {} },
  RaceUndead: { id: 9, name: 'Undead', str: -1, agi: -2, sta: 1, int: -2, spi: 5, skill: {} },
  RaceTauren: { id: 7, name: 'Tauren', str: 5, agi: -5, sta: 2, int: -5, spi: 2, skill: {} },
  RaceTroll: { id: 8, name: 'Troll', str: 1, agi: 2, sta: 1, int: -4, spi: 1, skill: {} },
  // The two Skyborne carry their own offsets (wowsims 577c857, level 1 naked sheets of 2026-11-06).
  RaceHighOrderSkyborne: { id: 10, name: 'High Order Skyborne', str: -3, agi: 4, sta: -1, int: 4, spi: -3, skill: {} },
  RaceWindshaperSkyborne: { id: 11, name: 'Windshaper Skyborne', str: -4, agi: 3, sta: 0, int: -1, spi: 3, skill: {} },
};

// Talent order per tree, as the wowsims talent string lists them (ui/sim/talents/trees/warrior.json, proto/warrior.proto):
// the Fury tree of hotfix pushes 113539 and 113542 as wowsims took it in (e430b5e, build 70755 up to hotfix 113583).
export const TALENT_TREES = [
  ['improvedHeroicStrike', 'deflection', 'improvedRend', 'improvedCharge', 'improvedTacticalMastery',
    'improvedOverpower', 'angerManagement', 'deepWounds', 'spearingStrike', 'twohandedWeaponSpecialization',
    'impale', 'bloodthrill', 'sweepingStrikes', 'weaponmaster', 'improvedSlam', 'improvedHamstring', 'mortalStrike'],
  ['boomingVoice', 'cruelty', 'lingeringRage', 'unbridledWrath', 'furiousPrecision', 'piercingHowl',
    'bloodCraze', 'enrage', 'dualWieldSpecialization', 'recklessSwings', 'improvedExecute',
    'improvedBerserkerRage', 'deathWish', 'goreDrinker', 'improvedIntercept', 'improvedWhirlwind', 'flurry', 'bloodthirst'],
  ['improvedBloodrage', 'shieldSpecialization', 'ironWill', 'anticipation', 'improvedRevenge',
    'improvedThunderClap', 'lastStand', 'masterOfDefense', 'improvedDisarm', 'defiance',
    'improvedSunderArmor', 'vanguard', 'improvedShieldBash', 'improvedShieldWall', 'concussionBlow',
    'focusedRage', 'bastion', 'shieldSlam'],
];

// The wowsims Fury preset (ui/specs/warrior/dps/presets.ts FuryTalents, e430b5e, e5fde34, 03b1393, 04a313a): Improved
// Whirlwind 2, Reckless Swings, Enrage 3 and Spearing Strike, which the Fury rotation swaps to Battle Stance for on every
// target now that it gives rage (the former Fury Dragonkin/Giant preset; wowsims 04a313a, 9043860). Booming Voice and
// Improved Bloodrage take no points since wowsims 03b1393.
export const DEFAULT_TALENTS = '30303213102-050530035122100231';

// The tree's ranks, for strings made before the 3 November changes, and Iron Will's 3 ranks of 5% since the 16 December
// tuning (hotfix push 115073; it had 5 of 3%: wowsims 9043860, ui/sim/talents/trees/warrior.json).
const MAX_RANKS = { improvedTacticalMastery: 3, bloodthrill: 2, flurry: 3, improvedWhirlwind: 2, recklessSwings: 1, ironWill: 3 };

export function parseTalents(str) {
  const out = {};
  const trees = String(str || '').split('-');
  TALENT_TREES.forEach((names, t) => {
    const digits = trees[t] || '';
    names.forEach((name, i) => { out[name] = Math.min(Number(digits[i] || 0), MAX_RANKS[name] ?? 9); });
  });
  return out;
}

// Talent strings saved on an earlier Fury order. 'old': wowsims' tree before the 3 November changes, Raging Blows in
// the slot Improved Whirlwind (its spell 1310315) took. 'provisional': the trainer's tree ahead of wowsims (3 November),
// the old order with Reckless Swings on the end. Arms and Protection kept their order.
const OLD_FURY = {
  old: ['boomingVoice', 'cruelty', 'lingeringRage', 'unbridledWrath', 'furiousPrecision', 'piercingHowl', 'bloodCraze',
    'dualWieldSpecialization', 'ragingBlows', 'enrage', 'improvedExecute', 'improvedBerserkerRage', 'deathWish',
    'improvedIntercept', 'flurry', 'goreDrinker', 'bloodthirst'],
  provisional: ['boomingVoice', 'cruelty', 'lingeringRage', 'unbridledWrath', 'furiousPrecision', 'piercingHowl',
    'bloodCraze', 'dualWieldSpecialization', 'improvedWhirlwind', 'enrage', 'improvedExecute', 'improvedBerserkerRage',
    'deathWish', 'improvedIntercept', 'flurry', 'goreDrinker', 'bloodthirst', 'recklessSwings'],
};
// The presets of those trees and their counterparts now: wowsims' old presets and the trainer's provisional ones.
const OLD_PRESETS = {
  old: { '30305213002-15053105102210501': DEFAULT_TALENTS, '30325213132515201-0505-2': '30303213132215201-05050005012-1' },
  provisional: { '30323213002-150531052022103011': DEFAULT_TALENTS, '30323213132215231-2505-2': '30303213132215201-05050005012-1' },
};
const joinTrees = (trees) => trees.map((t) => t.join('').replace(/0+$/, '')).join('-').replace(/-+$/, '');

// A string on an earlier tree ('old' or 'provisional') on this one: a preset as its counterpart; any other build moves
// its ranks by name, capped at the new ranks, and Raging Blows' point is free again.
export function oldWarriorTalents(str, from) {
  if (OLD_PRESETS[from][str]) return OLD_PRESETS[from][str];
  const ranks = {};
  String(str || '').split('-').forEach((digits, t) => {
    (t === 1 ? OLD_FURY[from] : TALENT_TREES[t] || []).forEach((name, i) => { ranks[name] = Number(digits[i] || 0); });
  });
  return joinTrees(TALENT_TREES.map((names) => names.map((n) => Math.min(ranks[n] || 0, MAX_RANKS[n] ?? 9))));
}

// Per-rank talent values used by the fight engine.
export const TALENT = {
  cruelty: { critPerRank: 1 },                       // APPROX: 12320 states 5 at max
  unbridledWrath: { chancePerRank: 0.12, rage: 1 },  // sim/warrior/talents_fury.go (12/24/36/48/60)
  dualWieldSpecialization: { ohDmgPerRank: 0.05, ohRagePerRank: 0.05 }, // APPROX per rank
  furiousPrecision: { ohHitPerRank: 1 },             // APPROX: off-hand hit
  improvedWhirlwind: { cdPerRank: 1, closestPerRank: 0.15 }, // 1310315 (hotfix 113007+): -2 s, +30% to the closest enemy at 2/2
  improvedExecute: { costReduction: [0, 2, 5] },     // APPROX (classic)
  improvedBerserkerRage: { ragePerRank: 5 },         // APPROX
  flurry: { hastePerRank: 0.1, charges: 3, duration: 15 }, // 10/20/30% (Wowhead's talent calculator)
  improvedHeroicStrike: { costPerRank: 1 },          // 12282
  improvedIntercept: { cdPerRank: 5 },               // 20504 (2 ranks): Intercept cooldown -10 s at 2/2
  // Arms. The spells state the full-rank value; the per-rank split is APPROX (the rank curves are in wowsims spelldata).
  improvedSlam: { castPerRank: 0.25, gcdPerRank: 0.25, cdPerRank: 2.5 }, // 12862: -0.5 s cast, -0.5 s GCD, -5 s cd at 2/2
  twohandedWeaponSpecialization: { dmgPerRank: 0.02 }, // 2/4/6% (Wowhead's talent calculator)
  weaponmaster: { critPerRank: 1, armorIgnorePerRank: 0.03, extraAttackPerRank: 0.01, icd: 0.2 }, // 1290261: 5% / 15% / 5% at 5/5; sword proc 12281: 200 ms ICD
  bloodthrill: { chancePerRank: 0.1 },                // 10/20% (Wowhead's talent calculator); swings on a target with Rend open Overpower
  // 12834 / bleed 412609 (12 s, 3 s ticks).
  // 12834: 20/40/60% of the critting weapon's average damage over the whole bleed (wowsims spells_auto_gen.go talent curve;
  // logs: 17 a tick from an average of 114.5 at 3/3, EV-0139).
  deepWounds: { sharePerRank: 0.2, duration: 12, tick: 3 },
  impale: { critBonusPerRank: 0.1 },                 // 16493
  angerManagement: { rage: 1, every: 3 },            // 12296
  boomingVoice: { shoutCostPerRank: 0.05 },          // 12321: -25% shout cost at 5/5
  improvedOverpower: { critPerRank: 25 },            // 12290: +25% Overpower crit per rank
  improvedRend: { bonus: [0, 0.15, 0.25, 0.35] },    // APPROX (classic)
  tacticalMastery: { base: 10, perRank: 5 },         // 1310185 keeps 10 rage; Improved Tactical Mastery 12295: 5/10/15
  // 12317 / 12880: 2/4/6/8/10% (Wowhead's talent calculator). A non-physical spell hit taken rolls 25%, not 30% (combat
  // logs: 24.7% on 1,087); a swing keeps 30% whatever its school (wowsims 0c9b04b sim/warrior/talents_fury.go).
  // Since the 16 December tuning (hotfix push 115073) a critical strike taken always Enrages (the row's proc chance,
  // 100%) for its third effect's percent, 5/10/15/20/25% since hotfix push 115123. One Enrage is up at a time: a proc for
  // a lower percent does nothing while the running one has 3 sec or more left (the hotfix notes' number), else the last
  // proc sets the percent and a full duration (wowsims 9043860, 67f3d70, c70b79f, 23170d1, e395134, 7529c80, EV-0304,
  // sim/warrior/talents_fury.go registerEnrage).
  enrage: { chance: 0.3, spellChance: 0.25, critChance: 1, duration: 12, dmgPerRank: 0.02, critDmgPerRank: 0.05, strongerHoldsUntil: 3 },
  bloodCraze: { healPerRank: 0.01, threshold: 0.2, duration: 6 }, // 16487 / 16488 (APPROX heal share)
  // Protection. Each talent spell states its full-rank value; the per-rank split is APPROX (even steps).
  defiance: { threat: [0, 0.07, 0.13, 0.2] },         // 12792: +7/13/20% threat in Defensive Stance, with a shield (wowsims rank curve, hotfix 113605, 862c69f)
  shieldSpecialization: { blockPerRank: 1, rageChancePerRank: 0.2, rage: 5 }, // 12298: +5% block; 1310318: 5 rage on a block
  masterOfDefense: { chancePerRank: 0.5, rage: 5 },   // 1310316 / 23602: 5 rage on a dodge or parry, with a shield
  anticipation: { defensePerRank: 4 },                // 12297: +20 defense at 5/5
  deflection: { parryPerRank: 1 },                    // 16462 (APPROX: classic 1% parry per rank)
  improvedRevenge: { dmgPerRank: 0.2 },               // 12797: Revenge +60% damage at 3/3
  improvedThunderClap: { costPerRank: 2 },            // 12287: -6 rage at 3/3
  improvedSunderArmor: { costPerRank: 1 },            // 12308: -3 rage at 3/3
  focusedRage: { costPerRank: 1 },                    // 29787: -3 rage at 3/3 on the abilities in FOCUSED_RAGE
  bastion: { dmgPerRank: 0.02 },                      // 16538: +10% physical damage at 5/5, with a shield
  improvedShieldWall: { cdPerRank: 330 },             // 12312: -660 s cooldown at 2/2
  improvedBloodrage: { ragePerRank: 0.25 },           // 12301: Bloodrage's rage +50% at 2/2 (bloodrage.go MultiplierAt)
  lastStand: { healthPct: 0.3, duration: 20 },        // 12975 / 12976: +30% maximum health for 20 s
};

// Abilities Focused Rage makes cheaper (its class mask on 29787; APPROX for Whirlwind, Overpower and Hamstring).
export const FOCUSED_RAGE = new Set(['heroicStrike', 'cleave', 'thunderClap', 'revenge', 'shieldBash', 'sunderArmor', 'demoralizingShout',
  'shieldSlam', 'mortalStrike', 'bloodthirst', 'concussionBlow', 'execute', 'overpower', 'rend', 'hamstring']);

// Threat (sim/core threat: damage x the spell's multiplier + its flat threat, x your threat multiplier). The stance
// passives: Battle Stance 21156 and Berserker Stance 7381 -20%, Defensive Stance 7376 +80% (hotfix 113605, wowsims
// 862c69f); Defiance multiplies on top.
export const THREAT = {
  stance: { battle: 0.8, berserker: 0.8, defensive: 1.8 },
  // Flat threat and threat multipliers the game files state (FlatThreat, E_THREAT effects; revenge.go 2.25).
  // Heroic Strike, Cleave and Slam: flat threat per spell level from wowsims' threat captures (tools/database/overrides/
  // spell_overrides.go ThreatPerSpellLevel, wowsims 144ca58, 160b2df, e621d98): Heroic Strike Rank 8 (11567, the trainer's)
  // measured at 145 flat (FlatThreat, wowsims 6dff2fc, EV-0215; it was 2.5 a level, 140), Slam 1.5 (11605 Rank 5 and Improved Slam's 1310200: 81). Cleave Rank 5 (20569)
  // measured at 100 at level 60 and Shield Slam Rank 4 (23925) at 254 (FlatThreat, wowsims 96a4ecb, EV-0050; they were
  // 96 and 255 from the lower ranks' lines). Overpower: 0.75 times its damage (overpower.go, measured on Rank 1). Shield Bash: 1.5 times its damage
  // (shield_bash.go), Hamstring: 1.25 times (hamstring.go), from Rank 1's logs (wowsims 1210a1a), settled by its crits
  // (wowsims ff8c769, cb8a517). Execute: 1.25 times its damage (execute.go executeThreatMultiplier, wowsims 96a4ecb,
  // 6b06417, EV-0220; was 1).
  heroicStrike: { flat: 145 }, cleave: { flat: 100 }, slam: { flat: 81 }, shieldSlam: { flat: 254 },
  shieldBash: { mult: 1.5 }, hamstring: { mult: 1.25 }, overpower: { mult: 0.75 }, execute: { mult: 1.25 },
  sunderArmor: { flat: 206, apCoef: 0.05 },           // 11597 E_THREAT 206 + 5% of attack power
  demoralizingShout: { flat: 43 + 0.8 * 6 },          // 11556 E_THREAT 43, 0.8 per level above 54 (per target)
  revenge: { mult: 2.25 },
  // Rage gained: 5 threat per point, split over the targets (sim/core/rage.go ThreatPerRageGained), except rage from
  // your swings, from hits taken and refunds. Shield Specialization's and Master of Defense's rage (wowsims ff8c769,
  // a0aec32: registerRageOnAvoid) make it without your threat multiplier
  // (stance, Defiance): ResourceMetrics.UnscaledThreat (sim/warrior/talents_protection.go, wowsims 3c02a0f), nor does
  // Bloodrage's instant rage, while its ticks take it (sim/warrior/bloodrage.go, wowsims 1210a1a; fight.js passes it),
  // nor does Unbridled Wrath's rage (talents_fury.go registerUnbridledWrath, EV-0174, wowsims 4d7a18d).
  // Rage gained before the pull makes none (sim/core/spell.go applySplitThreat, wowsims 51e785b).
  perRage: 5, unscaledRage: new Set(['Shield Specialization', 'Master of Defense', 'Unbridled Wrath']),
};

// Damage taken (sim/core/rage.go): rage = 2.5 * (1 - 0.40) * damage before mitigation / rage conversion at level 63.
export const DAMAGE_TAKEN_RAGE = 2.5 * (1 - 0.4) / (0.0091107836 * 63 * 63 + 3.225598133 * 63 + 4.2652911);
// Damage of a school other than physical, and every periodic tick, gives twice that (rage.go SpellDamageTakenRageMultiplier,
// wowsims 1eb92e0, measured in game: arcane and fire swings and poison and Rend ticks read 3.75-3.86 to a physical swing's 1.96).
// A physical hit that is not a melee auto attack (Cleave, Tail Sweep) gives twice it too, on the damage that lands after
// armor and the block (wowsims 77c8d27, EV-0118; unit.js takeDamage).
export const SPELL_DAMAGE_TAKEN_RAGE_MULT = 2;
// Armor against a level 63 attacker: armor / (armor + 400 + 85 * (63 + 4.5 * (63 - 59))).
export const ARMOR_CONSTANT_63 = 400 + 85 * (63 + 4.5 * 4);
// Damage taken: Berserker Stance 7381 (+10%), Death Wish 12328 (+5%), Recklessness 1719 (+20%); Defensive Stance
// 7376 (-10%), Shield Wall 871 (-60%).
export const DAMAGE_TAKEN = { berserker: 0.1, deathWish: 0.05, recklessness: 0.2, defensive: -0.1, shieldWall: -0.6 };

// What each stance changes (sim/warrior/stances.go and the stance passives 21156 / 7381 / 7376). Defensive Stance
// also deals 10% less damage (7376 effect 2).
export const STANCES = {
  battle: { name: 'Battle Stance', icon: 'ability_warrior_offensivestance', crit: 0 },
  defensive: { name: 'Defensive Stance', icon: 'ability_warrior_defensivestance', crit: 0, damage: -0.1 },
  berserker: { name: 'Berserker Stance', icon: 'ability_racial_avatar', crit: 3 },
};

// Rage formulas (sim/core/rage.go). A white crit doubles its whole rage, the two-hand factor and the off-hand
// halving included (wowsims, 2026-10-31: a two-hand crit gives exactly twice the swing's rage).
export const RAGE = {
  hitFactor: 3.46,
  twoHandMultiplier: 4.5 / 3.46,
  critBonus: 1.0,
  max: 100,
};

export const REFUND_ON_MISS = 0.8; // APPROX: share of the cost given back when an attack misses

// Abilities. cost in rage, cd and gcd in seconds. spellId is the wowsims/game spell ID.
// stances lists where the ability can be used (from the spell's StanceMask); none means any stance.
export const ABILITIES = {
  bloodthirst: {
    name: 'Bloodthirst', spellId: 23894, icon: 'spell_nature_bloodlust', key: '1',
    cost: 30, cd: 6, gcd: true, talent: 'bloodthirst', apCoef: 0.45, base: 48,
  },
  whirlwind: {
    name: 'Whirlwind', spellId: 1680, icon: 'ability_whirlwind', key: '2',
    cost: 25, cd: 10, gcd: true, maxTargets: 4, stances: ['berserker'],
  },
  hamstring: {
    name: 'Hamstring', spellId: 7373, icon: 'ability_shockwave', key: '6',
    cost: 10, gcd: true, base: 45, stances: ['battle', 'berserker'],
  },
  overpower: {
    name: 'Overpower', spellId: 11585, icon: 'ability_meleedamage', key: 'C',
    cost: 5, cd: 5, gcd: true, bonus: 35, window: 5, stances: ['battle'],
  },
  rend: {
    name: 'Rend', spellId: 11574, icon: 'ability_gouge', key: 'V',
    cost: 10, gcd: true, tickBase: 21, tickApCoef: 0.02, tick: 3, duration: 21, stances: ['battle', 'defensive'],
  },
  // 11578: 8-25 yards, out of combat only (attribute NOT_IN_COMBAT), Battle Stance, +15 rage (+3 per
  // Improved Charge rank, 12695/12696), 15 s cooldown.
  charge: {
    name: 'Charge', spellId: 11578, icon: 'ability_warrior_charge', key: 'H',
    cost: 0, cd: 15, minRange: 8, maxRange: 25, rage: 15, ragePerTalentRank: 3, stances: ['battle'],
  },
  // 20617 (Rank 3): 8-25 yards, in or out of combat, Berserker Stance, 10 rage, 30 s cooldown (-10 s with
  // Improved Intercept, 20504), off the global cooldown. Intercept Stun 20615 deals 65 damage and stuns for 3 s.
  intercept: {
    name: 'Intercept', spellId: 20617, icon: 'ability_rogue_sprint', key: 'J',
    cost: 10, cd: 30, minRange: 8, maxRange: 25, damage: 65, stun: 3, stances: ['berserker'],
  },
  battleStance: {
    name: 'Battle Stance', spellId: 2457, icon: 'ability_warrior_offensivestance', key: 'Z',
    cost: 0, stanceCd: 1, stance: 'battle',
  },
  berserkerStance: {
    name: 'Berserker Stance', spellId: 2458, icon: 'ability_racial_avatar', key: 'X',
    cost: 0, stanceCd: 1, stance: 'berserker',
  },
  defensiveStance: {
    name: 'Defensive Stance', spellId: 71, icon: 'ability_warrior_defensivestance', key: '',
    cost: 0, stanceCd: 1, stance: 'defensive',
  },
  // Protection (sim/core/spelldata/spells_auto_gen.go). shield: needs a shield in the off hand.
  // 23925 (Rank 4): 20 rage, 6 s cooldown, 655 +/- 2.3% + twice your block value (wowsims 144ca58
  // talents_protection.go), the target's armor on all of it. variance: the row's Variance; a physical
  // roll spreads its base points by half of it and lands on a whole number (spelldata/effect.go RollAt, wowsims ff8c769).
  shieldSlam: {
    name: 'Shield Slam', spellId: 23925, icon: 'inv_shield_05', key: '',
    cost: 20, cd: 6, gcd: true, talent: 'shieldSlam', shield: true, base: 655, variance: 0.0457,
  },
  // 11601 (Rank 5, the trainer's top rank, which the wowsims presets cast as of 163727b; Rank 6, 25288, is Manual of
  // Revenge VI's): 5 rage, 5 s cooldown, Defensive Stance, 121 +/- 9.9% (whole numbers, 109-133) + 28% of attack power,
  // 2.25x threat. Usable for 5 s after you block, dodge or parry (Defensive State).
  revenge: {
    name: 'Revenge', spellId: 11601, icon: 'ability_warrior_revenge', key: '',
    cost: 5, cd: 5, gcd: true, stances: ['defensive'], base: 121, variance: 0.19718, apCoef: 0.28, window: 5,
  },
  // 2565: 10 rage, off the global cooldown, 5 s cooldown, Defensive Stance: +75% block chance for the next 2 blocks
  // within 7 s. The block that spends the last charge leaves it up to the end of its spell batch (batch, 10 ms), so
  // the hits landing in that batch are blocked too and spend nothing (wowsims 144ca58/50ea18d shield_block.go).
  shieldBlock: {
    name: 'Shield Block', spellId: 2565, icon: 'ability_defend', key: '',
    cost: 10, cd: 5, stances: ['defensive'], shield: true, blockPct: 75, charges: 2, duration: 7, batch: 0.01,
  },
  // 11581 (Rank 6): 20 rage, 6 s cooldown, Battle or Defensive Stance: 103 + 7% of attack power to up to 4 enemies
  // within 8 yards, and their attacks are 20% slower for 30 s.
  thunderClap: {
    name: 'Thunder Clap', spellId: 11581, icon: 'spell_nature_thunderclap', key: '',
    cost: 20, cd: 6, gcd: true, stances: ['battle', 'defensive'], base: 103, apCoef: 0.07, maxTargets: 4, duration: 30, slow: 0.2,
  },
  // 11556 (Rank 5): 10 rage: enemies within 10 yards lose 196 + 1.4 per level above 54 attack power for 45 s.
  demoralizingShout: {
    name: 'Demoralizing Shout', spellId: 11556, icon: 'ability_warrior_warcry', key: '',
    cost: 10, gcd: true, duration: 45, apReduction: 196 + 1.4 * 6, shout: true,
  },
  // 12975: 3 min cooldown, off the global cooldown: +30% maximum health for 20 s.
  lastStand: {
    name: 'Last Stand', spellId: 12975, icon: 'spell_holy_ashestoashes', key: '',
    cost: 0, cd: 180, talent: 'lastStand', duration: 20,
  },
  // 871: 15 min cooldown (-5:30 per Improved Shield Wall rank), Defensive Stance: 60% less damage taken for 12 s.
  shieldWall: {
    name: 'Shield Wall', spellId: 871, icon: 'ability_warrior_shieldwall', key: '',
    cost: 0, cd: 900, gcd: true, stances: ['defensive'], shield: true, duration: 12,
  },
  // 355: 8 s cooldown, off the global cooldown, Defensive Stance: the target attacks you for 3 s and your threat on
  // it rises to the highest anyone has.
  taunt: {
    name: 'Taunt', spellId: 355, icon: 'spell_nature_reincarnation', key: '',
    cost: 0, cd: 8, stances: ['defensive'], duration: 3,
  },
  // 12809: 10 rage, 45 s cooldown: stuns the target for 5 s (raid bosses are immune); no damage.
  concussionBlow: {
    name: 'Concussion Blow', spellId: 12809, icon: 'ability_thunderbolt', key: '',
    cost: 10, cd: 45, gcd: true, talent: 'concussionBlow',
  },
  // 1672 (Rank 3): 10 rage, 12 s cooldown, Battle or Defensive Stance: 45 damage and interrupts.
  shieldBash: {
    name: 'Shield Bash', spellId: 1672, icon: 'ability_warrior_shieldbash', key: '',
    cost: 10, cd: 12, gcd: true, stances: ['battle', 'defensive'], shield: true, damage: 45,
  },
  // 11567 (Rank 8, the trainer's top rank, which the wowsims presets cast as of 163727b; Rank 9, 25286, +157, is
  // Manual of Heroic Strike IX's): 15 rage, your next swing deals 138 more.
  heroicStrike: {
    name: 'Heroic Strike', spellId: 11567, icon: 'ability_rogue_ambush', key: '3',
    cost: 15, queue: true, bonus: 138,
  },
  cleave: {
    name: 'Cleave', spellId: 20569, icon: 'ability_warrior_cleave', key: '4',
    cost: 20, queue: true, bonus: 50, maxTargets: 2,
  },
  execute: {
    name: 'Execute', spellId: 20662, icon: 'inv_sword_48', key: '5',
    cost: 15, gcd: true, base: 600, perRage: 15, stances: ['battle', 'berserker'],
  },
  sunderArmor: {
    name: 'Sunder Armor', spellId: 11597, icon: 'ability_warrior_sunder', key: 'Q',
    cost: 15, gcd: true, armor: 450, maxStacks: 5, duration: 30,
  },
  bloodrage: {
    name: 'Bloodrage', spellId: 2687, icon: 'ability_racial_bloodrage', key: 'E',
    cost: 0, cd: 60, instantRage: 10, tickRage: 1, ticks: 10, duration: 10,
  },
  berserkerRage: {
    name: 'Berserker Rage', spellId: 18499, icon: 'spell_nature_ancestralguardian', key: 'R',
    cost: 0, cd: 30, gcd: true, duration: 10, damageTakenRage: 2, stances: ['berserker'],
  },
  deathWish: {
    name: 'Death Wish', spellId: 12328, icon: 'spell_shadow_deathpact', key: 'F',
    cost: 10, cd: 180, gcd: true, duration: 30, damage: 0.2, talent: 'deathWish',
  },
  recklessness: {
    name: 'Recklessness', spellId: 1719, icon: 'ability_criticalstrike', key: 'T',
    cost: 0, cd: 1800, gcd: true, duration: 15, crit: 100, stances: ['berserker'],
  },
  // Arms. 21553 (Rank 4): 30 rage, 6 s cooldown, 150% of (normalized weapon damage + 160): the 16 December tuning's
  // weapon percent effect (1378988) scales the flat 160 too (wowsims 9043860, aa19eb3, EV-0101, spelldata WeaponStrike).
  mortalStrike: {
    name: 'Mortal Strike', spellId: 21553, icon: 'ability_warrior_savageblow', key: '', // per spec: keybinds.js
    cost: 30, cd: 6, gcd: true, talent: 'mortalStrike', bonus: 160, weaponPct: 1.5,
  },
  // 11605 (Rank 5): 15 rage, 1.5 s cast, 15 s cooldown, weapon damage + 87. It holds your swing during the cast and
  // restarts it after; Improved Slam swaps it for 1310200, which does not touch the swing timer (SPELL_ATTR2
  // "does not reset auto actions") and casts, cools down and triggers the GCD faster.
  slam: {
    name: 'Slam', spellId: 11605, icon: 'ability_warrior_decisivestrike', key: '',
    cost: 15, cd: 15, gcd: true, castTime: 1.5, bonus: 87,
  },
  // 1329555 (talent): 25% of base health, 1.5 s GCD (hotfix 2026-12-22, wowsims fc562e6; was 1 s), 15 s cooldown: for 8 s your next 4 melee swings each give 5 rage (1329554).
  recklessSwings: {
    name: 'Reckless Swings', spellId: 1329555, icon: 'ability_warrior_bloodfrenzy', key: '',
    cost: 0, cd: 15, gcd: true, duration: 8, charges: 4, rage: 5, healthCost: 0.25, talent: 'recklessSwings',
  },
  // 12292: 30 rage, off the GCD, Battle Stance, 30 s cooldown: for 20 s your next 5 melee hits also hit another
  // nearby enemy. Whirlwind brings one normalized main-hand strike a cast for one charge; Thunder Clap, a magic hit,
  // none (wowsims a36361c).
  sweepingStrikes: {
    name: 'Sweeping Strikes', spellId: 12292, icon: 'ability_rogue_slicedice', key: 'K',
    cost: 30, cd: 30, duration: 20, charges: 5, talent: 'sweepingStrikes', stances: ['battle'],
  },
  // 1310222 (talent): no cost, 15 s cooldown, Battle Stance, 75% of normalized weapon damage; it gives 15 rage
  // (energize effect 1378967) whether the strike lands or not. It cost 15 rage on a 20 s cooldown before the 16 December
  // tuning (hotfix push 115073; wowsims 9043860, EV-0305, sim/warrior/talents_arms.go registerSpearingStrike).
  spearingStrike: {
    name: 'Spearing Strike', spellId: 1310222, icon: 'inv_spear_01', key: 'L',
    cost: 0, cd: 15, rage: 15, gcd: true, talent: 'spearingStrike', weaponShare: 0.75, giantDragonkinMult: 2, stances: ['battle'],
  },
  // 11551 (Rank 6, the trainer's top rank, which the wowsims presets cast as of 163727b; Rank 7, 25289, +139, is
  // Manual of Battle Shout VII's): +111 + 0.6 per level above 52 attack power, floored: 115 at 60 (buffs.BattleShoutRankValue).
  battleShout: {
    name: 'Battle Shout', spellId: 11551, icon: 'ability_warrior_battleshout', key: 'G',
    cost: 10, gcd: true, duration: 180, ap: 115, t2Bonus: 30, shout: true,
  },
  // Item actions: name and icon come from the equipped trinket or the chosen consumable.
  trinket1: { name: 'Trinket 1', icon: 'inv_misc_questionmark', key: '7', cost: 0, item: 'trinket1' },
  trinket2: { name: 'Trinket 2', icon: 'inv_misc_questionmark', key: '8', cost: 0, item: 'trinket2' },
  weapon: { name: 'Weapon', icon: 'inv_misc_questionmark', key: '', cost: 0, item: 'weapon' },
  swapWeapons: { name: 'Swap Weapons', icon: 'inv_sword_27', key: '', cost: 0 },
  potion: { name: 'Resource Potion', icon: 'inv_potion_41', key: '9', cost: 0, item: 'potion' },
  offensivePotion: { name: 'Offensive Potion', icon: 'inv_potion_41', key: '', cost: 0, item: 'offensivePotion' },
  defensivePotion: { name: 'Defensive Potion', icon: 'inv_potion_69', key: '', cost: 0, item: 'defensivePotion' },
  racial: { name: 'Racial', icon: 'inv_misc_questionmark', key: 'B', cost: 0, racial: true },
  explosive: { name: 'Explosive', icon: 'spell_fire_selfdestruct', key: '0', cost: 0, item: 'explosive' },
  // A bow, crossbow, gun or thrown weapon's shot (ranged-shots.js).
  ...RANGED_SHOTS,
};

// Two rows: the rotation, then stances, cooldowns and items.
export const ACTION_BAR = [
  ['bloodthirst', 'whirlwind', 'heroicStrike', 'cleave', 'execute', 'hamstring', 'overpower', 'rend', 'sunderArmor', 'battleShout'],
  ['charge', 'intercept', 'battleStance','berserkerStance', 'bloodrage', 'berserkerRage', 'deathWish', 'recklessness', 'recklessSwings', 'racial', 'trinket1', 'trinket2', 'weapon', 'swapWeapons', 'potion', 'offensivePotion', 'defensivePotion', 'explosive'],
  ['mortalStrike', 'slam', 'sweepingStrikes', 'spearingStrike'], // Arms
  ['defensiveStance', 'shieldSlam', 'revenge', 'shieldBlock', 'thunderClap', 'demoralizingShout', 'lastStand', 'shieldWall', 'taunt',
    'concussionBlow', 'shieldBash'], // Protection
  Object.keys(RANGED_SHOTS), // the ranged weapon's shots
];
export const ALL_ACTIONS = ACTION_BAR.flat();

// The wowsims Pre-BiS Fury set (ui/specs/warrior/dps/gear_sets/prebis_fury.gear.json), with the newly
// live dungeon items, Hand of Justice and Blackhand's Breadth (wowsims 58ffa9c), the Gauntlets of Heroism on the hands (wowsims
// 903bf68) and the Battleboots of Heroism on the feet (wowsims e9e6584). Searched again (wowsims abc0b19): Dark Warder's
// Pauldrons and Flurry Axe in the off hand, Superior Strength bracers and Greater Strength gloves. Since wowsims 03b1393
// (shown again, no longer dev-only): Timbermaw Tunic, the Devilsaur Gauntlets and Leggings (the 2-piece +2% hit), Don
// Julio's Band for Painweaver Band and Heart of Wyrmthalak for Hand of Justice. Since wowsims 66a68b3: Furbolg
// Berserker's Boots (their expertise beats the Battleboots' hit past the hit cap) and Bloodseeker, an Alterac Valley
// quest reward, for Blackcrow. Since wowsims 5402938: the Strength necklace enchant (856). Since wowsims 5ee9061:
// Superior Strength (2563) on the gloves.
// No longer the default since wowsims #1633 (BiSFuryGear below).
export const PRE_BIS_FURY_GEAR = [
  { id: 12640, enchant: 2543 }, { id: 15411, enchant: 856 }, { id: 22241 }, { id: 272414, enchant: 7667 },
  { id: 252484, enchant: 1891 }, { id: 12936, enchant: 1885 }, { id: 15063, enchant: 2563 },
  { id: 272403 }, { id: 15062, enchant: 2543 }, { id: 287033, enchant: 1887 }, { id: 272408 }, { id: 19325 },
  { id: 22321 }, { id: 13965 }, { id: 22384, enchant: 1900 }, { id: 871, enchant: 1900 }, { id: 19107 },
];

// Default gear: the wowsims BiS Fury set (ui/specs/warrior/dps/gear_sets/bis_fury.gear.json, the Fury sim's default
// since wowsims #1633, 48a9331 and 750c88b): the best of Hyjal Summit, the Barrow Deeps and Onyxia on top of the Pre-BiS
// set, from wowsims' bulk search with the preset talents and rotation: Thaloruun, Crown of the Wild King, the Locket of
// Forbidden Love, the Shoulders and Greaves of Glory, Warplate of Burden, Great-Horn Gauntlets, Mortal King Legguards;
// Hand of Justice and Heart of Wyrmthalak; Deathbringer and Rumination, Crystalstring Hornbow.
export const DEFAULT_GEAR = [
  { id: 278488, enchant: 2543 }, { id: 279498, enchant: 856 }, { id: 280903 }, { id: 278412, enchant: 7667 },
  { id: 278452, enchant: 1891 }, { id: 278977, enchant: 1885 }, { id: 278537, enchant: 8207 },
  { id: 278308 }, { id: 278486, enchant: 2543 }, { id: 280900, enchant: 1887 }, { id: 278311 }, { id: 280212 },
  { id: 11815 }, { id: 22321 }, { id: 17068, enchant: 1900 }, { id: 278218, enchant: 1900 }, { id: 278666 },
];

// Buff and aura display info.
export const AURAS = {
  flurry: { name: 'Flurry', icon: 'ability_ghoulfrenzy' },
  recklessSwings: { name: 'Reckless Swings', icon: 'ability_warrior_bloodfrenzy' },
  sweepingStrikes: { name: 'Sweeping Strikes', icon: 'ability_rogue_slicedice' },
  deathWish: { name: 'Death Wish', icon: 'spell_shadow_deathpact' },
  recklessness: { name: 'Recklessness', icon: 'ability_criticalstrike' },
  berserkerRage: { name: 'Berserker Rage', icon: 'spell_nature_ancestralguardian' },
  bloodrage: { name: 'Bloodrage', icon: 'ability_racial_bloodrage' },
  battleShout: { name: 'Battle Shout', icon: 'ability_warrior_battleshout' },
  overpowerWindow: { name: 'Overpower ready', icon: 'ability_meleedamage' },
  enrage: { name: 'Enrage', icon: 'spell_shadow_unholyfrenzy' },
  bloodCraze: { name: 'Blood Craze', icon: 'spell_shadow_summonimp' },
  revengeWindow: { name: 'Revenge usable', icon: 'ability_warrior_revenge' },
  shieldBlock: { name: 'Shield Block', icon: 'ability_defend' },
  lastStand: { name: 'Last Stand', icon: 'spell_holy_ashestoashes' },
  shieldWall: { name: 'Shield Wall', icon: 'ability_warrior_shieldwall' },
  taunt: { name: 'Taunt', icon: 'spell_nature_reincarnation' },
};

export const METER_NAMES = {
  mh: 'Main Hand', oh: 'Off Hand', deepWounds: 'Deep Wounds', windfury: 'Windfury Attack',
  whirlwindOh: 'Whirlwind (Off Hand)',
};

// Threat-only meter rows (no damage): what they are called.
export const THREAT_NAMES = { demoralizingShout: 'Demoralizing Shout', sunderArmor: 'Sunder Armor', taunt: 'Taunt' };
