// Hunter data for WoW Forever. Numbers come from wowsims/forever (MIT, https://github.com/wowsims/forever):
//   sim/core/spelldata/spells_auto_gen.go  - shot damage, cast times, costs, cooldowns; talent rank curves
//   sim/hunter/*.go, sim/core/attack.go    - Auto Shot, the shots, stings, aspects and talents
//   sim/hunter/pets.go, summon_hawk.go     - the tamed pet (a Raptor for Beast Mastery) and the hawks
// The turret builds: you stand at range and shoot. Not modelled: melee weaving (Raptor Strike, Mongoose Bite, Wing
// Clip), traps, Sniper Shot, Volley, Scorpid Sting.
import { TALENT_TREE_DATA, TALENT_TREES } from './hunter-talent-tree.js';
import { PET_COMMANDS, PET_COMMAND_IDS } from './pet-commands.js';

export { TALENT_TREE_DATA, TALENT_TREES };

// The wowsims presets (ui/specs/hunter/dps/builds/*.siml): SV with no pet (Lone Wolf), MM with a Raptor and BM with a
// Cat (Faster Attack II) since wowsims 3118b3f (the 2026-12-04 hotfix: Lone Wolf 15%).
export const MM_TALENTS = '502-0053552501520051-5'; // Barrage 2 and Lone Wolf to Focused Fire 2 and Efficiency's fifth point (wowsims 3118b3f)
export const SV_TALENTS = '3-00510503113-52225303000021004'; // Improved Stings and a Lightning Reflexes point to Improved Arcane Shot and Deadly Aspects (wowsims ec4a740)
export const BM_TALENTS = '5320001505101251-00530502014'; // Improved Stings and Mortal Shots for Improved Arcane Shot and Improved Tracking (wowsims ec4a740)
export const DEFAULT_TALENTS = MM_TALENTS;

export function parseTalents(str) {
  const out = {};
  const trees = String(str || '').split('-');
  TALENT_TREES.forEach((names, t) => {
    const digits = trees[t] || '';
    names.forEach((name, i) => { out[name] = Number(digits[i] || 0); });
  });
  return out;
}

// Ranged attacks against a level 63 boss: 8% miss before hit, no dodge, parry or glancing, crits 4.8% fewer (the wowsims
// sim's ranged crits against it).
// Auto Shot (sim/core/attack.go): a 0.5 s aim over ranged haste at the end of each reload, which moving cancels; a shot due while you move
// looks again every 0.5 s, and goes a reaction time after you stop.
export const RANGED = { miss: 0.08, critSuppression: 0.048, minRange: 8, maxRange: 35, retry: 0.5, windup: 0.5, reaction: 0.1 };
// Thorium Headed Arrows (17.5 damage per second of the weapon's speed) and the Ancient Sinew Wrapped Lamina quiver
// (15% faster shots), as the presets carry (sim/hunter/ammo_auto_gen.go).
// wowsims f4f2be0 Weaves Made: the share of weave windows a hunter lets go by (HunterOptions.missed_weaves, 0.1 in the
// defaults and every build): at each Auto Shot the weave rolls once whether to walk in (hunter_weave_window).
export const MISSED_WEAVES = 0.1;
export const AMMO_DPS = 17.5;
export const QUIVER_HASTE = 0.15;
// Biznicks 247x128 Accurascope (2523): 3% hit with ranged attacks; the SAF-T Ultra Precision Scope (8720, the Pre-BiS
// sets'): 2% crit with them (db.json pseudoStats PseudoStatRangedHitPercent / RangedCritPercent, which wowsims adds to
// a spell's hit and crit when its proc mask is ranged: spell_result.go).
export const SCOPES = { 2523: { hitPct: 3 }, 8720: { critPct: 2 } };
// Aspect of the Hawk (14322, Rank 6, the trainer's last; wowsims 6ef3332): 110 ranged attack power, held through the fight; its Quick Shots (6150, Deadly Aspects'
// chance on Auto Shot): 30% faster shots for 12 s. Trueshot Aura (20906): 90 ranged attack power for the raid.
export const HAWK = { rap: 110, quickShots: 0.3, quickShotsDuration: 12 };
// The aspects (aspects.go), one at a time: Aspect of the Beast's Quick Strikes (1299448: 30% faster swings for 12 s,
// Deadly Aspects' chance on a melee swing); Aspect of the Cheetah's and the Pack's Dazed when struck (15571: 70% slower
// for 4 s). The fight starts in Aspect of the Hawk, as the presets.
export const QUICK_STRIKES = { haste: 0.3, duration: 12 };
export const DAZED = { slow: 0.7, duration: 4 };
export const START_ASPECT = 'aspectOfTheHawk';
// The traps (traps.go): placed at your feet, armed 0.8 s later and looking for a target every 0.4 s from a point evenly
// in its first 0.4 s, about one in four a check later (wowsims 47e69ef, EV-0218: 0.5 s before), sprung by a target
// within 5 yards, gone after a minute unsprung. Immolation Trap takes 10% of your ranged attack power over its whole damage, split evenly over the ticks;
// Explosive Trap's hit 10%, its ticks none (wowsims 47a1687, the leveling combat logs).
export const TRAP = { arm: 0.8, check: 0.4, lateCheck: 0.24, radius: 5, life: 60, rapShare: 0.1, critMult: 1.5 };
// Multi-Shot and Aimed Shot hit 9 harder than their rows' normalized weapon damage (wowsims hunter.go
// normalizedShotBonus, 47a1687: read off the leveling combat logs, a TODO there); Sniper Shot takes none.
export const NORMALIZED_SHOT_BONUS = 9;
export const TRUESHOT_RAP = 90; // 20906 (wowsims d847055, hotfixes of 2026-12-04: 100 before; 6ef3332, live hotfix 70707: 50 before that)
// Beaststalker Armor 5 pieces (450577): a landed autoattack has a 5% chance to restore 200 mana (Sudden Insight).
export const BEASTSTALKER = { chance: 0.05, mana: 200 };
// Wildstalker Armor (2101, the Tier 1 set, wowsims f5e30d4 item_sets.go): 2 pieces +1% attack and casting speed
// (1300945), 3 pieces 3 sec off every trap (1301012; Frost and Freezing Trap only before wowsims 8986b8f), 4 pieces +36 melee attack power against Beasts
// (1301078; and +36 ranged attack power against them since build 71542, wowsims 0f81cfd), 4 pieces also +24 attack power and ranged attack power (1335843, character.js, wowsims 9aa8ca9), 5 pieces 1 sec off Aimed Shot, Multi-Shot and Strider Kick (1301252; Aimed Shot alone before build 71346, wowsims 2fb1c66). Striker's Garb (509): 3 pieces Arcane Shot 10% less mana (26173),
// 5 pieces 2 min off Rapid Fire (26174).
export const WILDSTALKER = { haste: 0.01, trapCd: 3, beastAp: 36, shotCd: 1 };
export const WILDSTALKER_SHOTS = new Set(['aimedShot', 'aimedShotRank1', 'multiShot', 'striderKick']); // 1326293's class mask 0:135168 2:2097152
export const STRIKERS = { arcaneShotCost: 0.1, rapidFireCd: 120 };

// The tamed pet (pets.go), as the BM preset brings it: its own attack power is 30% of a level 60 creature's damage per
// second (72.54 since hotfix push 114836, wowsims 4f9dcac; 60.45 before) at 14 a point, and since the creature dps has that attack power in it, the swing before attack power
// is the creature dps less that attack power over 14, over 2 s, 20% either side (wowsims 71d4f46); 10% of your higher
// attack power on top; your higher crit and your ranged hit. Happy (25% more damage); a Cat alone
// carries Faster Attack II (25% faster, the damage a second kept), every other family swings every 2 s (wowsims 5a3307e). The presets train neither Cobra Reflexes nor Pet Aggression (wowsims 8ebc47f; Pet
// Aggression left wowsims in 8aa26cc: no Beast Training spell teaches it). Its focus: 100, 1 every 0.1 s (Bestial
// Discipline more), full at the pull (wowsims 8223020, core/focus.go: 10 a second as combat logs read it, 25 every 5 s
// before), faster with your ranged haste auras while they last (fight.js petFocusSpeed, wowsims 8f08858, EV-0072). The attack power it inherits is taken at the summon and kept while it is out (pets.go keepSummonStats).
// Its white swing takes Hunter Pet Scaling's (415429) -17% auto attack damage (PET.autoAttack, wowsims 9aa8ca9, hotfix push
// 114916; -20% since wowsims 8bf0789, EV-0280).
export const CREATURE_DPS = 72.54349517822266;
const PET_AP = 0.3 * 14 * CREATURE_DPS;
export const PET = {
  swing: { avg: (CREATURE_DPS - PET_AP / 14) * 2, spread: 0.2, speed: 2 }, ap: PET_AP, apShare: 0.1,
  happiness: 1.25, attackSpeed: 0.25, autoAttack: 0.83,
  focus: { max: 100, tick: 1, every: 0.1 }, gcd: 1.5,
  // From beside you to melee range at 7 yards a second, Dash (23110: 80% faster) when it starts.
  speed: 7, dash: 0.8,
};
// The pets' abilities (pets.go registerAbility, the highest rank of each family's ladder): focus cost, cooldown (the
// longer of its own and its category's), avg and spread (half the row's variance) of a hit, its school (physical rolls
// as a special and takes armor), targets: a chain's count; radius: every enemy that near; dot: ticks (a bleed takes no
// armor); armor: the target's armor lower (Dust Cloud, in Faerie Fire's slot); apReduction: around the pet
// (Demoralizing Screech, in Demoralizing Shout's slot); buff: an aura (Furious Howl on you and the pet, Trickster's
// Dance on the pet); range: what it casts while it walks in, from that far (wowsims 8223020); cleave: its row reaches
// more than one enemy (MaxTargets 4), so autocast holds it while one enemy is up (wowsims 8f08858 pets.go spellConfig,
// EV-0187). Dash and Dive are its way
// in (PET.dash), the Boar's Charge (PET_CHARGE) too; Prowl and Shell Shield are not modelled (wowsims neither).
export const PET_SPELLS = {
  bite: { name: 'Bite', spellId: 17261, icon: 'ability_racial_cannibalize', cost: 35, cd: 10, avg: 90, spread: 0.1 },
  claw: { name: 'Claw', spellId: 3009, icon: 'ability_druid_rake', cost: 25, cd: 0, avg: 51, spread: 8 / 51 },
  swipe: { name: 'Swipe', spellId: 1264502, icon: 'inv_misc_monsterclaw_03', cost: 20, cd: 5, avg: 21, spread: 0.0694, targets: 3, cleave: true },
  dismember: { name: 'Dismember', spellId: 1264933, icon: 'ability_hunter_pet_crocolisk', cost: 35, cd: 15, avg: 54, spread: 0.0694, cleave: true },
  pinch: { name: 'Pinch', spellId: 1264742, icon: 'ability_hunter_pet_crab', cost: 50, cd: 30, avg: 95, spread: 0.0694, cleave: true },
  mine: { name: 'Mine!', spellId: 1265058, icon: 'ability_hunter_pet_owl', cost: 20, cd: 90, avg: 44, spread: 0.0694, cleave: true },
  lightningBreath: { name: 'Lightning Breath', spellId: 25012, icon: 'spell_nature_lightning', cost: 50, cd: 0, avg: 92, spread: 0.066, school: 'nature', range: 20 },
  thunderstomp: { name: 'Thunderstomp', spellId: 1264455, icon: 'ability_hunter_pet_gorilla', cost: 60, cd: 60, avg: 132, spread: 0.0726, school: 'nature', radius: 8, cleave: true },
  demoralizingScreech: { name: 'Demoralizing Screech', spellId: 24579, icon: 'ability_hunter_pet_bat', cost: 20, cd: 10, avg: 33, spread: 0.2778, apReduction: 204.4, duration: 30, radius: 5 },
  savageRend: { name: 'Savage Rend', spellId: 1265069, icon: 'ability_hunter_pet_raptor', cost: 50, cd: 60, dot: { tick: 26, period: 3, ticks: 6 }, cleave: true },
  tendonRip: { name: 'Tendon Rip', spellId: 1265042, icon: 'ability_hunter_pet_hyena', cost: 25, cd: 30, dot: { tick: 20, period: 3, ticks: 3 }, cleave: true },
  web: { name: 'Web', spellId: 1265883, icon: 'ability_hunter_pet_spider', cost: 20, cd: 40, school: 'nature', range: 20, dot: { tick: 13, period: 1, ticks: 4 } },
  scorpidPoison: { name: 'Scorpid Poison', spellId: 24587, icon: 'ability_poisonsting', cost: 30, cd: 4, school: 'nature', dot: { tick: 5, period: 2, ticks: 5, maxStacks: 5 } },
  dustCloud: { name: 'Dust Cloud', spellId: 1265904, icon: 'ability_hunter_pet_tallstrider', cost: 10, cd: 0, armor: 505, duration: 30 },
  furiousHowl: { name: 'Furious Howl', spellId: 24597, icon: 'ability_hunter_pet_wolf', cost: 60, cd: 30, buff: 'furiousHowl', ap: 83.6, duration: 60 },
  trickstersDance: { name: "Trickster's Dance", spellId: 1310612, icon: 'ability_hunter_pet_fox', cost: 10, cd: 180, buff: 'trickstersDance', haste: 0.3, duration: 12 },
};
// The Boar's Charge (27685, rank 6, wowsims 8223020 pets.go registerCharge): 35 focus, 25 s, from 8 to 25 yards; the pet
// runs in at three times its speed (MakeDashAura) and its next swing or ability takes 490 attack power.
export const PET_CHARGE = { name: 'Charge', spellId: 27685, icon: 'ability_hunter_pet_boar', cost: 35, cd: 25, minRange: 8, maxRange: 25, speed: 3, ap: 490 };
// The families (pet_families_auto_gen.go): the Tamed Pet Passive's damage (its first effect) and what each casts,
// longest cooldown first (the order it casts in while it walks in; in melee range autocast picks evenly among what it
// can cast, every 0.81 s: wowsims 2ea3736, fight.js petAct). The keys are the arena's models.
const fam = (name, dmg, spells, extra = {}) => ({ name, dmg, ...extra, abilities: spells.map((id) => ({ id, ...PET_SPELLS[id] })).sort((a, b) => b.cd - a.cd) });
export const PET_FAMILIES = {
  bat: fam('Bat', 0.07, ['bite']),
  bear: fam('Bear', -0.09, ['bite', 'claw', 'swipe']),
  'bird-of-prey': fam('Bird of Prey', 0.07, ['claw', 'mine']),
  boar: fam('Boar', -0.1, ['bite'], { charge: true }),
  'carrion-bird': fam('Carrion Bird', 0, ['bite', 'claw', 'demoralizingScreech']),
  cat: fam('Cat', 0.1, ['bite', 'claw'], { fasterAttack: true }),
  crab: fam('Crab', -0.05, ['claw', 'pinch']),
  crocolisk: fam('Crocolisk', 0, ['bite', 'dismember']),
  fox: fam('Fox', 0, ['bite', 'trickstersDance']),
  gorilla: fam('Gorilla', 0.02, ['bite', 'thunderstomp']),
  hyena: fam('Hyena', 0, ['bite', 'tendonRip']),
  raptor: fam('Raptor', 0.1, ['bite', 'claw', 'savageRend']),
  scorpid: fam('Scorpid', -0.06, ['claw', 'scorpidPoison']),
  spider: fam('Spider', 0.07, ['bite', 'web']),
  tallstrider: fam('Tallstrider', 0, ['bite', 'dustCloud']),
  turtle: fam('Turtle', -0.1, ['bite']),
  'wind-serpent': fam('Wind Serpent', 0.07, ['bite', 'lightningBreath']),
  wolf: fam('Wolf', 0, ['bite', 'furiousHowl']),
};
// Summon Hawk (1293527, rank 4): 81 + 4% of ranged attack power (wowsims d847055, hotfixes of 2026-12-04: 108 + 5%
// before; it only rolls a crit, as a ranged attack) a second or more after the cast (MinDuration), 190 mana, 6 s, then a hawk (1293248) for 18 s, two at a time (the oldest makes
// room). A hawk swings every 2.5 s at your ranged speed for 0.125 of the creature dps over the swing (0.22 either side;
// level 60 logs, wowsims b39ac4c; 0.153 of the creature dps before hotfix push 114836 raised it, wowsims 287ab0a, EV-0073) plus 80% of your ranged attack power and what the main-hand weapon adds to it in game
// (14 a point of its dps; the ranged weapon and off hand nothing; 7 with no main hand: wowsims 46a3f90, EV-0134) at 60
// a point of dps, fitted to logs after the November 10 hotfix with Unleashed Fury 5/5 and Focused Fire 2/2 (wowsims
// 77a901a, sim/hunter/summon_hawk.go); your crit as the tamed pet's, the higher of
// melee and ranged, Ferocity on top (wowsims e2ac76a: half before); your ranged hit and expertise; your damage done when it came.
export const HAWKS = {
  dive: { base: 81, rapCoef: 0.04, travel: 35, minTravel: 1 }, count: 2, duration: 18,
  swing: { avg: 0.125 * CREATURE_DPS * 2.5, spread: 0.22, speed: 2.5 }, apShare: 0.8, apPerDps: 112, critShare: 1, // wowsims f0bc8b8: 2.5/112 of its AP a swing after the 2026-12-04 hotfix (was 60)
  weaponAp: { unarmed: 7, perDps: 14 },
};

// Talent values per rank (the wowsims rank curves), index = rank. Percent values as fractions unless named Pct.
const curve = (...v) => [0, ...v];
export const TALENT = {
  // 19552: Quick Shots off Auto Shot with Aspect of the Hawk, Quick Strikes off a melee swing with Aspect of the Beast.
  deadlyAspects: { quickShots: curve(0.02, 0.04, 0.06, 0.08, 0.1), quickStrikes: curve(0.02, 0.04, 0.06, 0.08, 0.1) },
  improvedAspectOfTheMonkey: { dodge: curve(1, 2, 4) },                 // 19549: Aspect of the Monkey's dodge (rank 3: +4)
  pathfinding: { speed: curve(0.03, 0.06) },                            // 19559: Aspect of the Cheetah's and the Pack's speed
  // The traps (the rank 2 rows): 1310496 their cooldown, 19239 Immolation and Explosive Trap's damage and Freezing and
  // Frost Trap's time, 19376 their hit.
  survivalistsDiscipline: { trapCd: curve(0.2, 0.4) },
  cleverTraps: { dmg: curve(0.15, 0.3), duration: curve(0.15, 0.3) },
  survivalTactics: { trapHitPct: curve(5, 10) },                        // 19376
  hawkEye: { yards: curve(2, 4, 6) },                                   // 19498: the shots' and Auto Shot's range
  lethalAttacks: { critPct: curve(1, 2, 3, 4, 5) },                     // 19426
  improvedStings: { serpent: curve(0.06, 0.13, 0.2) },                  // 1310661: Serpent Sting's ticks
  efficiency: { cost: curve(0.03, 0.06, 0.09, 0.12, 0.15) },            // 19416: the shots' and stings' mana
  carefulAim: { rapPerInt: curve(0.2, 0.4, 0.6, 0.8, 1) },              // 1223984: ranged attack power from Intellect
  rapidKilling: { rapidFireCd: curve(60, 120) },                        // 415405
  improvedArcaneShot: { cd: curve(0.3, 0.6, 0.9, 1.2, 1.5) },           // 19454
  loneWolf: { dmg: 0.15 },                                              // 415370: no pet out; a pet out is divided by it (wowsims d847055: 20%)
  mortalShots: { critBonus: curve(0.06, 0.12, 0.18, 0.24, 0.3) },       // 19485: the shots' crit bonus
  rapidRecuperation: { casting: curve(0.25, 0.5), duration: 15 },       // 1223987 / 1242512: after a Serpent Sting lands
  barrage: { dmg: curve(0.05, 0.1, 0.15) },                             // 19461: Aimed Shot, Multi-Shot and Volley
  rangedWeaponSpecialization: { dmg: curve(0.01, 0.02, 0.03, 0.04, 0.05) }, // 19507
  improvedTracking: { dmg: curve(0.01, 0.02, 0.03, 0.04, 0.05) },       // 24293: the target taken as tracked
  surefooted: { hitPct: curve(1, 2, 3) },                               // 19290
  lightningReflexes: { agi: curve(0.03, 0.06, 0.09, 0.12, 0.15) },       // 19168
  // The melee talents (their class masks reach Raptor Strike, Mongoose Bite, Wing Clip and Strider Kick).
  savageStrikes: { critPct: curve(2, 4) },                              // 19159
  predatorsEdge: { critDmg: curve(0.06, 0.12, 0.18, 0.24, 0.3) },       // 1310627: their crit bonus
  // 440529: their mana cost 30/60% less; a melee or ranged ability's crit gives 1242688 (50/100% chance): half your
  // regen goes on while casting for 30 s.
  resourcefulness: { cost: curve(0.3, 0.6), chance: curve(0.5, 1), casting: 0.5, duration: 30 },
  exposePrey: { chance: curve(0.05, 0.1), window: 10 },                // 1310532: off attacks on a marked target
  laceratingStrikes: { share: 0.4, period: 3, ticks: 7 },               // 1310533 / 1310536: a Mongoose Bite's bleed
  focusedFire: { dmg: curve(0.01, 0.02) },                              // 1223755: you and the pet, while it is out
  unleashedFury: { dmg: curve(0.03, 0.06, 0.09, 0.12, 0.15) },          // 19616: the pet and the hawks
  ferocity: { critPct: curve(2, 4, 6, 8, 10) },                         // 19598: the pet and the hawks
  frenzy: { chance: curve(0.2, 0.4, 0.6, 0.8, 1), haste: 0.3, duration: 8 }, // 19621 / 19615: on the pet's crits
  bestialDiscipline: { focus: curve(0.1, 0.2), casting: curve(0.25, 0.5) }, // 19590: its focus; your regen casting
};

// Shots at level 60. cost in mana (costPct: of base mana); castTime in seconds before ranged haste; cd in seconds;
// weapon: normalized ranged weapon damage plus base; school.
export const ABILITIES = {
  // 20904 (Rank 6): 2 s, 6 s (shared with Multi-Shot), 310 mana: normalized weapon damage + 350 (166 before wowsims 6ef3332).
  aimedShot: { name: 'Aimed Shot', spellId: 20904, icon: 'inv_spear_07', key: '1', castTime: 2, cd: 6, cdGroup: 'aimedMulti', cost: 310, base: 350, weapon: true, school: 'physical', shot: true, gcd: true },
  // 19434 (Rank 1): the same 2 s cast and shared 6 s cooldown, 75 mana: normalized weapon damage + 40. The turret
  // casts it when your mana falls more than 20% behind the boss's health (wowsims 16a742d, aimed_shot.go registers
  // every rank; SIML aimed_shot_rank1).
  aimedShotRank1: { name: 'Aimed Shot (Rank 1)', spellId: 19434, icon: 'inv_spear_07', key: '', castTime: 2, cd: 6, cdGroup: 'aimedMulti', cost: 75, base: 40, weapon: true, school: 'physical', shot: true, gcd: true },
  // 2643: 0.5 s, 6 s (shared with Aimed Shot), 13.9% of base mana: normalized weapon damage to 3 targets.
  multiShot: { name: 'Multi-Shot', spellId: 2643, icon: 'ability_upgrademoonglaive', key: '2', castTime: 0.5, cd: 6, cdGroup: 'aimedMulti', costPct: 0.139, base: 0, weapon: true, targets: 3, school: 'physical', shot: true, gcd: true },
  // 14287 (Rank 8): instant, 6 s (one cooldown with Summon Hawk, category 1173), 11% of base mana (190 mana before build
  // 70888, wowsims aa89718): 196 + 10.5% of ranged attack power, Arcane (wowsims d847055 and 19a4e63, hotfixes of
  // 2026-12-04: 280 + 15% before; 6ef3332, live hotfix 70707: 217 + 10% before that; the share is a wowsims hand
  // value, arcaneShotAPShare in sim/hunter/arcane_shot.go, EV-0068).
  arcaneShot: { name: 'Arcane Shot', spellId: 14287, icon: 'ability_impalingbolt', key: '3', cd: 6, cdGroup: 'arcaneHawk', costPct: 0.11, base: 196, rapCoef: 0.105, school: 'arcane', shot: true, gcd: true },
  // 13555 (Rank 8, the trainer's last; rank 9, 25295, is a book's: wowsims 7535c88): 230 mana: 100 + 5% of ranged
  // attack power every 3 s for 15 s, Nature (wowsims 6ef3332: 83 + 3% before; the share is a wowsims hand value).
  // 3043: 9% of base mana: the target's attacks have 2% less chance to hit for 20 sec. One sting of yours on a target: it
  // takes Serpent Sting's place.
  scorpidSting: { name: 'Scorpid Sting', spellId: 3043, icon: 'ability_hunter_criticalshot', key: '', costPct: 0.09, duration: 20, hit: 0.02, school: 'nature', shot: true, gcd: true },
  // 14295 (Rank 3): a 6 s channel, 490 mana: 112 Arcane damage each second to every enemy within 8 yards of your target
  // (1279715): a spell's hit and crit.
  // Volley (14295 Rank 3, wowsims volley.go, 47a1687/d7a3412): six waves a second apart from the cast, over cast speed
  // only; each wave (1279715) hits every enemy within 8 yards for 112 Arcane + 3% of ranged attack power (14295 effect
  // 1's coefficient), on the ranged hit and crit tables. A 30 s cooldown (category 2521, wowsims d847055: none before).
  volley: { name: 'Volley', spellId: 14295, icon: 'ability_marksmanship', key: '', cost: 490, cd: 30, channel: 6, ticks: 6, tick: 112, rapCoef: 0.03, radius: 8, ground: true, school: 'arcane', shot: true, gcd: true },
  // 1310786 (Rank 3, talent): 4 s, 15 s cooldown, 365 mana: normalized ranged weapon damage + 590 (295 before wowsims 6ef3332).
  sniperShot: { name: 'Sniper Shot', spellId: 1310786, icon: 'hunter_pvp_snipershot', key: '', castTime: 4, cd: 15, cost: 365, base: 590, weapon: true, school: 'physical', talent: 'sniperShot', shot: true, gcd: true, range: 45, buff: { duration: 10, charges: 3, yards: 10 } },
  serpentSting: { name: 'Serpent Sting', spellId: 13555, icon: 'ability_hunter_quickshot', key: '4', cost: 230, rank: 8, dot: { tick: 100, rapCoef: 0.05, period: 3, ticks: 5 }, school: 'nature', shot: true, gcd: true },
  // 13551 (Rank 4): 80 mana: 26 + 5% of ranged attack power every 3 s for 15 s (the share is every rank's,
  // serpentStingTickAPShare). The turret's sting when Rank 8 is out of reach (wowsims 16a742d; SIML
  // serpent_sting_rank4). One Serpent Sting on a target: a higher rank replaces a lower one, a lower one leaves a
  // higher running (hunter.go dropOtherSting, the dot's rank group).
  serpentStingRank4: { name: 'Serpent Sting (Rank 4)', spellId: 13551, icon: 'ability_hunter_quickshot', key: '', cost: 80, rank: 4, dot: { tick: 26, rapCoef: 0.05, period: 3, ticks: 5 }, school: 'nature', shot: true, gcd: true },
  // 14325 (Rank 4): 60 mana: the target gives your ranged attacks 90 more attack power for 2 min (wowsims d847055,
  // hotfixes of 2026-12-04: 143 before).
  huntersMark: { name: "Hunter's Mark", spellId: 14325, icon: 'ability_hunter_snipershot', key: 'Q', cost: 60, rap: 90, duration: 120, gcd: true },
  // 3045: 100 mana, 5 min: 40% faster shots for 15 s.
  // Rapid Fire (3045): 40% ranged haste and 40% melee haste (its A_MOD_MELEE_HASTE_3, which the pet inherits).
  rapidFire: { name: 'Rapid Fire', spellId: 3045, icon: 'ability_hunter_runningshot', key: 'R', cost: 100, cd: 300, duration: 15, haste: 0.4, meleeHaste: 0.4 },
  // Beast Mastery. 1293527 (Rank 4): instant, 6 s (shared with Arcane Shot), 11% of base mana (190 mana before build
  // 70888, wowsims aa89718): the hawk's dive, then a hawk for 18 s (HAWKS).
  summonHawk: { name: 'Summon Hawk', spellId: 1293527, icon: 'ability_hunter_animalhandler', key: 'E', costPct: 0.11, cd: 6, cdGroup: 'arcaneHawk', talent: 'summonHawk', spell: true, range: 35, gcd: true },
  // 19574: no global cooldown, 2 min, 12% of base mana: the pet deals 50% more for 18 s.
  bestialWrath: { name: 'Bestial Wrath', spellId: 19574, icon: 'ability_druid_ferociousbite', key: 'T', costPct: 0.12, cd: 120, duration: 18, dmg: 0.5, talent: 'bestialWrath', pet: true },
  // 19577: 1 min, 8% of base mana: the pet's next attack crits.
  intimidation: { name: 'Intimidation', spellId: 19577, icon: 'ability_devour', key: 'G', costPct: 0.08, cd: 60, duration: 15, talent: 'intimidation', pet: true, gcd: true },
  // Melee (5 yards, the melee weapon). 14266 (Rank 8): your next swing deals 70 more, 6 s, 100 mana, no global cooldown.
  raptorStrike: { name: 'Raptor Strike', spellId: 14266, icon: 'ability_meleedamage', key: '', cost: 100, cd: 6, bonus: 70, melee: true, nextMelee: true },
  // 14271 (Rank 4): normalized weapon damage + 57 after you dodge (Defensive State, 5 s) or on Expose Prey; 5 s, 65 mana.
  mongooseBite: { name: 'Mongoose Bite', spellId: 14271, icon: 'ability_hunter_swiftstrike', key: '', cost: 65, cd: 5, bonus: 57, normalized: true, melee: true, gcd: true },
  // 14268 (Rank 3): 50 damage and a snare (a boss ignores it), 80 mana.
  // 20910 (Rank 4, talent): 85 mana, 5 s cooldown, for 5 sec after you parry: 50% normalized weapon damage + 110, and the
  // target is rooted (not a boss); it cannot be dodged, parried or blocked.
  counterattack: { name: 'Counterattack', spellId: 20910, icon: 'ability_warrior_challange', key: '', cost: 85, cd: 5, bonus: 110, weaponPct: 0.5, normalized: true, unavoidable: true, talent: 'counterattack', melee: true, gcd: true },
  wingClip: { name: 'Wing Clip', spellId: 14268, icon: 'ability_rogue_trip', key: '', cost: 80, flat: 50, melee: true, gcd: true },
  // 2974 (Rank 1): 5 damage and a 50% snare, 40 mana: a cheap main-hand special for its on-hit procs alone (wowsims
  // 6e542a8 wing_clip.go registers both ranks; SIML wing_clip_rank1).
  wingClipRank1: { name: 'Wing Clip (Rank 1)', spellId: 2974, icon: 'ability_rogue_trip', key: '', cost: 40, flat: 5, snare: 50, melee: true, gcd: true },
  // 1317257 (talent): normalized weapon damage, 8 s, 5.81% of base mana; 30% faster for 3 s. Category 2 with Aimed Shot
  // and Multi-Shot (wowsims d847055): a Strider Kick holds both for 8 s, either of them holds it for 6 s.
  striderKick: { name: 'Strider Kick', spellId: 1317257, icon: 'ability_hunter_pet_tallstrider', key: '', costPct: 0.0581, cd: 8, cdGroup: 'aimedMulti', normalized: true, bonus: 0, melee: true, gcd: true, talent: 'striderKick' },
  // The aspects: the global cooldown, no cooldown of their own; casting one ends the other.
  // 14322 (Rank 6, the trainer's last; rank 7, 25296, is a book's): 110 mana: 110 ranged attack power (55 before wowsims 6ef3332).
  aspectOfTheHawk: { name: 'Aspect of the Hawk', spellId: 14322, icon: 'spell_nature_ravenform', key: '', cost: 110, aspect: true, gcd: true, rap: 110 },
  // 1299447 (Rank 4): 110 attack power.
  aspectOfTheBeast: { name: 'Aspect of the Beast', spellId: 1299447, icon: 'ability_mount_pinktiger', key: '', cost: 110, aspect: true, gcd: true, ap: 110 },
  aspectOfTheMonkey: { name: 'Aspect of the Monkey', spellId: 13163, icon: 'ability_hunter_aspectofthemonkey', key: '', cost: 20, aspect: true, gcd: true, dodge: 8 },
  aspectOfTheCheetah: { name: 'Aspect of the Cheetah', spellId: 5118, icon: 'ability_mount_jungletiger', key: '', cost: 40, aspect: true, gcd: true, speed: 0.3, daze: true },
  aspectOfThePack: { name: 'Aspect of the Pack', spellId: 13159, icon: 'ability_mount_whitetiger', key: '', cost: 100, aspect: true, gcd: true, speed: 0.3, daze: true },
  aspectOfTheWild: { name: 'Aspect of the Wild', spellId: 20190, icon: 'spell_nature_protectionformnature', key: '', cost: 115, aspect: true, gcd: true },
  // The tracking spells: one at a time, a creature type each, free; Improved Tracking adds damage to the type you track.
  trackBeasts: { name: 'Track Beasts', spellId: 1494, icon: 'ability_tracking', key: '', cost: 0, gcd: true, tracking: 'beast' },
  trackHumanoids: { name: 'Track Humanoids', spellId: 19883, icon: 'spell_holy_prayerofhealing', key: '', cost: 0, gcd: true, tracking: 'humanoid' },
  trackUndead: { name: 'Track Undead', spellId: 19884, icon: 'spell_shadow_darksummoning', key: '', cost: 0, gcd: true, tracking: 'undead' },
  trackElementals: { name: 'Track Elementals', spellId: 19880, icon: 'spell_frost_summonwaterelemental', key: '', cost: 0, gcd: true, tracking: 'elemental' },
  trackDemons: { name: 'Track Demons', spellId: 19878, icon: 'spell_shadow_summonfelhunter', key: '', cost: 0, gcd: true, tracking: 'demon' },
  trackGiants: { name: 'Track Giants', spellId: 19882, icon: 'ability_racial_avatar', key: '', cost: 0, gcd: true, tracking: 'giant' },
  trackDragonkin: { name: 'Track Dragonkin', spellId: 19879, icon: 'inv_misc_head_dragon_01', key: '', cost: 0, gcd: true, tracking: 'dragonkin' },
  // The traps (TRAP). 14305 (Rank 5) / 14301: 138 Fire every 3 s for 15 s on the target that springs it.
  immolationTrap: { name: 'Immolation Trap', spellId: 14305, icon: 'spell_fire_flameshock', key: '', cost: 245, cd: 30, cdGroup: 'fireTrap', gcd: true, trap: { tick: 138, period: 3, ticks: 5 } },
  // 14317 (Rank 3) / 14315: 207-265 Fire to every target within 10 yards, then 33 every 2 s for 20 s.
  explosiveTrap: { name: 'Explosive Trap', spellId: 14317, icon: 'spell_fire_selfdestruct', key: '', cost: 520, cd: 30, cdGroup: 'fireTrap', gcd: true, trap: { hit: 236.2, spread: 0.1222, tick: 33, period: 2, ticks: 10, radius: 10 } },
  // 14311 (Rank 3) / 14309: frozen for 20 s (a boss is immune); 13809 / 13810: 60% slower within 10 yards for 30 s.
  freezingTrap: { name: 'Freezing Trap', spellId: 14311, icon: 'spell_frost_chainsofice', key: '', cost: 100, cd: 30, cdGroup: 'frostTrap', gcd: true, trap: { duration: 20 } },
  frostTrap: { name: 'Frost Trap', spellId: 13809, icon: 'spell_frost_freezingbreath', key: '', cost: 60, cd: 30, cdGroup: 'frostTrap', gcd: true, trap: { duration: 30, radius: 10 } },
  trinket1: { name: 'Trinket 1', icon: 'inv_misc_questionmark', key: '7', cost: 0, item: 'trinket1' },
  trinket2: { name: 'Trinket 2', icon: 'inv_misc_questionmark', key: '8', cost: 0, item: 'trinket2' },
  weapon: { name: 'Weapon', icon: 'inv_misc_questionmark', key: '', cost: 0, item: 'weapon' },
  swapWeapons: { name: 'Swap Weapons', icon: 'inv_sword_27', key: '', cost: 0 },
  potion: { name: 'Resource Potion', icon: 'inv_potion_76', key: '9', cost: 0, item: 'potion' },
  offensivePotion: { name: 'Offensive Potion', icon: 'inv_potion_41', key: '', cost: 0, item: 'offensivePotion' },
  defensivePotion: { name: 'Defensive Potion', icon: 'inv_potion_69', key: '', cost: 0, item: 'defensivePotion' },
  conjured: { name: 'Demonic Rune', icon: 'inv_misc_rune_04', key: '0', cost: 0, item: 'conjured' },
  explosive: { name: 'Explosive', icon: 'spell_fire_selfdestruct', key: 'C', cost: 0, item: 'explosive' },
  racial: { name: 'Racial', icon: 'inv_misc_questionmark', key: 'B', cost: 0, racial: true },
  // The pet bar (pet-commands.js) and your pet's abilities: a click casts one as soon as its focus allows, a right-click
  // turns its autocast off or on. petSpell: the families that have it.
  ...PET_COMMANDS,
  ...Object.fromEntries(Object.entries(PET_SPELLS).map(([id, s]) => [id, {
    name: s.name, icon: s.icon, key: '', cost: 0,
    petSpell: Object.keys(PET_FAMILIES).filter((k) => PET_FAMILIES[k].abilities.some((a) => a.id === id)),
    desc: `Your pet's ${s.name}: ${s.cost} focus${s.cd ? `, ${s.cd} sec cooldown` : ''}.`,
  }])),
};

// Talent reach by shot (the class masks of the wowsims rows).
// Volley's rows carry mask 8192, which Mortal Shots (19485), Efficiency (19416) and Barrage (19461) all name.
// Every rank of a shot carries its class mask (Aimed Shot Rank 1, Serpent Sting Rank 4: wowsims 16a742d).
export const MORTAL_SHOTS = new Set(['auto', 'aimedShot', 'aimedShotRank1', 'multiShot', 'arcaneShot', 'serpentSting', 'serpentStingRank4', 'sniperShot', 'volley']);
export const EFFICIENCY = new Set(['aimedShot', 'aimedShotRank1', 'multiShot', 'arcaneShot', 'serpentSting', 'serpentStingRank4', 'summonHawk', 'sniperShot', 'volley']);
export const BARRAGE = new Set(['aimedShot', 'aimedShotRank1', 'multiShot', 'volley']);
export const MELEE_ABILITIES = new Set(['raptorStrike', 'mongooseBite', 'wingClip', 'wingClipRank1', 'striderKick']);
export const ASPECTS = ['aspectOfTheHawk', 'aspectOfTheBeast', 'aspectOfTheMonkey', 'aspectOfTheCheetah', 'aspectOfThePack', 'aspectOfTheWild'];
export const TRAPS = ['immolationTrap', 'explosiveTrap', 'freezingTrap', 'frostTrap'];
export const TRACKS = ['trackBeasts', 'trackHumanoids', 'trackUndead', 'trackElementals', 'trackDemons', 'trackGiants', 'trackDragonkin'];
// The tracking spell for a creature type (an encounter's, js/data/creatures.js); a type with none cannot be tracked.
export const TRACKING_FOR = Object.fromEntries(TRACKS.map((id) => [ABILITIES[id].tracking, id]));

export const ACTION_BAR = [
  [...PET_COMMAND_IDS, ...Object.keys(PET_SPELLS)],
  ['aimedShot', 'aimedShotRank1', 'multiShot', 'arcaneShot', 'serpentSting', 'serpentStingRank4', 'huntersMark', 'summonHawk', 'scorpidSting', 'sniperShot', 'volley'],
  ['raptorStrike', 'mongooseBite', 'wingClip', 'wingClipRank1', 'striderKick', 'counterattack'],
  [...ASPECTS, ...TRAPS, ...TRACKS],
  ['rapidFire', 'bestialWrath', 'intimidation', 'racial', 'trinket1', 'trinket2', 'weapon', 'swapWeapons', 'potion', 'offensivePotion', 'defensivePotion', 'conjured', 'explosive'],
];
export const ALL_ACTIONS = ACTION_BAR.flat();

export const AURAS = {
  sniperShot: { name: 'Sniper Shot', icon: 'hunter_pvp_snipershot' },
  rapidFire: { name: 'Rapid Fire', icon: 'ability_hunter_runningshot' },
  counterattackWindow: { name: 'Counterattack', icon: 'ability_warrior_challange' },
  quickShots: { name: 'Quick Shots', icon: 'ability_warrior_innerrage' },
  rapidRecuperation: { name: 'Rapid Recuperation', icon: 'ability_hunter_rapidregeneration' },
  bestialWrath: { name: 'Bestial Wrath', icon: 'ability_druid_ferociousbite' },
  frenzy: { name: 'Frenzy', icon: 'inv_misc_monsterclaw_03' },
  intimidation: { name: 'Intimidation', icon: 'ability_devour' },
  defensiveState: { name: 'Defensive State', icon: 'ability_defend' },
  exposePrey: { name: 'Expose Prey', icon: 'ability_hunter_swiftstrike' },
  resourcefulness: { name: 'Resourcefulness', icon: 'ability_hunter_resourcefulness' },
  striderKick: { name: 'Strider Kick', icon: 'ability_hunter_pet_tallstrider' },
  aspectOfTheHawk: { name: 'Aspect of the Hawk', icon: 'spell_nature_ravenform' },
  aspectOfTheBeast: { name: 'Aspect of the Beast', icon: 'ability_mount_pinktiger' },
  aspectOfTheMonkey: { name: 'Aspect of the Monkey', icon: 'ability_hunter_aspectofthemonkey' },
  aspectOfTheCheetah: { name: 'Aspect of the Cheetah', icon: 'ability_mount_jungletiger' },
  aspectOfThePack: { name: 'Aspect of the Pack', icon: 'ability_mount_whitetiger' },
  aspectOfTheWild: { name: 'Aspect of the Wild', icon: 'spell_nature_protectionformnature' },
  ...Object.fromEntries(TRACKS.map((id) => [id, { name: ABILITIES[id].name, icon: ABILITIES[id].icon }])),
  quickStrikes: { name: 'Quick Strikes', icon: 'ability_rogue_slicedice' },
  dazed: { name: 'Dazed', icon: 'spell_frost_stun' },
  furiousHowl: { name: 'Furious Howl', icon: 'ability_hunter_pet_wolf' },
  trickstersDance: { name: "Trickster's Dance", icon: 'ability_hunter_pet_fox' },
};

// The pet's and the hawks' meter rows (main.js plays the pet's attack for them).
export const PET_METER = { petMelee: 'Melee (pet)', petCharge: PET_CHARGE.name, ...Object.fromEntries(Object.entries(PET_SPELLS).map(([id, s]) => [id, s.name])), hawkMelee: 'Melee (hawks)' };
export const METER_NAMES = { auto: 'Auto Shot', mh: 'Melee', laceratingStrikes: 'Lacerating Strikes', ...PET_METER };
export const METER_ICONS = { auto: 'ability_whirlwind', petMelee: 'ability_druid_rake', petCharge: PET_CHARGE.icon, hawkMelee: 'ability_hunter_animalhandler', ...Object.fromEntries(Object.entries(PET_SPELLS).map(([id, s]) => [id, s.icon])) };
export const THREAT_NAMES = {};

// The wowsims Pre-BiS sets (ui/specs/hunter/dps/gear_sets/prebis_*.gear.siml, the hunter guide's 2026-11-26 Max sets,
// wowsims db62027 / 85c8858): the best Phase 1 gear outside raids for each playstyle; every set takes Don Julio's Band
// (Exalted with Alterac Valley), Minor Speed on the boots and Sniper Scope on the ranged weapon. These sets are kept beside
// the BiS sets below. The weave set: Arcanite Reaper and Deep Jungle Rifle, Premier Chain Shoulders and Boots,
// Devilsaur Gauntlets and Leggings; the turret builds' (Legionite Glaive and Bloodseeker, Pendant of
// Celerity, Bone Golem Shoulders, Ranger's Belt); SV Melee's (Teebu's Blazing Longsword with Crusader and
// Distracting Dagger, Satyr's Bow, Highborne Research Tablet, Arcanum of Rapidity on head and legs, Minor Haste on the
// gloves). The other sets' gloves take Greater Agility (8206).
export const PRE_BIS_WEAVE_GEAR = [
  { id: 252605, enchant: 1508 }, { id: 15411, enchant: 904 }, { id: 272640 }, { id: 13340, enchant: 7667 }, { id: 252483, enchant: 1891 },
  { id: 18375, enchant: 7656 }, { id: 15063, enchant: 8206 }, { id: 272397 }, { id: 15062, enchant: 1508 }, { id: 272496, enchant: 911 },
  { id: 272408 }, { id: 19325 }, { id: 22321 }, { id: 13965 }, { id: 12784, enchant: 2646 }, {}, { id: 280020, enchant: 664 },
];
export const PRE_BIS_TURRET_GEAR = [
  { id: 252605, enchant: 1508 }, { id: 22340, enchant: 904 }, { id: 18686 }, { id: 13340, enchant: 7667 }, { id: 252483, enchant: 1891 },
  { id: 226885, enchant: 7656 }, { id: 15063, enchant: 8206 }, { id: 272397 }, { id: 15062, enchant: 1508 }, { id: 13967, enchant: 911 },
  { id: 272408 }, { id: 19325 }, { id: 13965 }, { id: 22321 }, { id: 250619, enchant: 2646 }, {}, { id: 19107, enchant: 664 },
];
export const PRE_BIS_MELEE_GEAR = [
  { id: 252605, enchant: 2543 }, { id: 15411, enchant: 904 }, { id: 18686 }, { id: 13340, enchant: 7667 }, { id: 252483, enchant: 1891 },
  { id: 18375, enchant: 7656 }, { id: 15063, enchant: 931 }, { id: 272397 }, { id: 15062, enchant: 2543 }, { id: 226881, enchant: 911 },
  { id: 272408 }, { id: 19325 }, { id: 22321 }, { id: 260205 }, { id: 1728, enchant: 1900 }, { id: 18392, enchant: 2564 }, { id: 18323, enchant: 664 },
];

// The wowsims BiS sets (ui/specs/hunter/dps/gear_sets/bis_*.gear.siml, wowsims 74f0619 / 221b27e): the best gear from Hyjal
// Summit, the Barrow Deeps, Onyxia and the rank 14 rewards for each playstyle. wowsims' builds still load the Pre-BiS sets;
// the trainer's wear these. GEAR is the weave set (Strataspike and Crystalstring Hornbow), TURRET_GEAR the turret builds'
// (Blackmaw Chopper and Featherstorm Longbow), MELEE_GEAR SV Melee's (Deathbringer and Eskhandar's Left Claw).
export const GEAR = [
  { id: 252605, enchant: 1508 }, { id: 278271, enchant: 904 }, { id: 280897 }, { id: 278259, enchant: 7667 }, { id: 280896, enchant: 1891 },
  { id: 278499, enchant: 7656 }, { id: 278205, enchant: 8206 }, { id: 278308 }, { id: 278436, enchant: 1508 }, { id: 280894, enchant: 8737 },
  { id: 278433 }, { id: 19325 }, { id: 22321 }, { id: 13965 }, { id: 278614, enchant: 2646 },
  {}, { id: 278666, enchant: 8720 },
];
export const TURRET_GEAR = [
  { id: 252605, enchant: 1508 }, { id: 278271, enchant: 904 }, { id: 280897 }, { id: 278962, enchant: 7667 }, { id: 252483, enchant: 1891 },
  { id: 278499, enchant: 7656 }, { id: 278205, enchant: 8206 }, { id: 278308 }, { id: 278436, enchant: 1508 }, { id: 280894, enchant: 8737 },
  { id: 278433 }, { id: 19325 }, { id: 13965 }, { id: 22321 }, { id: 278669, enchant: 2646 },
  {}, { id: 278219, enchant: 8720 },
];
export const MELEE_GEAR = [
  { id: 278488, enchant: 2543 }, { id: 18205, enchant: 904 }, { id: 280897 }, { id: 18204, enchant: 7667 }, { id: 278935, enchant: 1891 },
  { id: 278499, enchant: 7656 }, { id: 278205, enchant: 931 }, { id: 278308 }, { id: 278436, enchant: 2543 }, { id: 280894, enchant: 8737 },
  { id: 278433 }, { id: 19325 }, { id: 22321 }, { id: 19289 }, { id: 17068, enchant: 803 },
  { id: 18202, enchant: 2564 }, { id: 278666, enchant: 8720 },
];

// The presets' consumables, raid buffs and debuffs (ui/specs/hunter/dps/defaults.siml). Not modelled: Dragonbreath
// Chili, the Goblin Sapper Charge. wowsims 3b33428 takes what players can get: Dense Sharpening Stone for Elemental
// Sharpening Stone, Elixir of Greater Strength beside Mongoose and Greater Mageblood for Scroll of Strength IV.
export const CONSUMABLES = {
  flaskId: 274274, elixirIds: [13452, 9206, 250341], // no Elixir of Greater Intellect since wowsims #1185
  foodId: 250072, resourcePotId: 13444, offensivePotId: 250943, conjuredId: 12662,
  explosiveId: 18588, mhImbueId: 12404, extraIds: [12460, 8412],
};
// The turret builds (bm.siml, mm.siml, sv.siml): the turret never swings its weapon, so a mana oil instead of the
// sharpening stone, Lesser Mana Oil since wowsims fc4510d (0.3 to 1.0 DPS over Minor Mana Oil on the turret builds).
export const TURRET_CONSUMABLES = { ...CONSUMABLES, mhImbueId: 20747 };
export const RAID_BUFFS = {
  arcaneBrilliance: true, prayerOfSpirit: true, giftOfTheWild: true, graceOfAirTotem: 1, strengthOfEarthTotem: 1, windfuryTotem: true,
  battleShout: 1, leaderOfThePack: true,
};
export const PARTY_BUFFS = {};
export const BUFFS = { greaterBlessingOfKings: true, greaterBlessingOfMight: 1, greaterBlessingOfWisdom: 1 };
export const DEBUFFS = {
  curseOfElements: true, curseOfRecklessness: true, exposeArmor: true, faerieFire: true, giftOfArthas: true, insectSwarm: true, judgementOfLight: true,
  judgementOfWisdom: true, sunderArmor: true,
};

export const BUILT_IN_BUILDS = [
  { id: 'marksmanship', name: 'MM (wowsims turret)', talents: MM_TALENTS, playable: true, spec: 'marksmanship' },
  { id: 'survival', name: 'SV (wowsims turret)', talents: SV_TALENTS, playable: true, spec: 'survival' },
  { id: 'beastMastery', name: 'BM (wowsims turret, Cat and hawks)', talents: BM_TALENTS, playable: true, spec: 'beastMastery' },
];

const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const T = TALENT;
export const TALENT_EFFECTS = {
  sniperShot: () => 'Learn Sniper Shot: normalized ranged weapon damage plus 590, 4 sec cast, 45 yards; your next 3 shots within 10 sec reach 10 yards further.',
  hawkEye: (p) => `Your shots reach ${T.hawkEye.yards[p]} yards further.`,
  counterattack: () => 'Learn Counterattack: after you parry, a strike that cannot be dodged, parried or blocked.',
  deadlyAspects: (p) => `Auto Shot has a ${pct(T.deadlyAspects.quickShots[p])} chance with Aspect of the Hawk to make your shots 30% faster for 12 sec; a melee swing as much with Aspect of the Beast to make your swings 30% faster.`,
  improvedAspectOfTheMonkey: (p) => `Aspect of the Monkey gives ${T.improvedAspectOfTheMonkey.dodge[p]}% more dodge.`,
  pathfinding: (p) => `Aspect of the Cheetah and of the Pack make you ${pct(T.pathfinding.speed[p])} faster still.`,
  survivalistsDiscipline: (p) => `Your traps' cooldown is ${pct(T.survivalistsDiscipline.trapCd[p])} shorter.`,
  cleverTraps: (p) => `Immolation and Explosive Trap deal ${pct(T.cleverTraps.dmg[p])} more; Freezing and Frost Trap last ${pct(T.cleverTraps.duration[p])} longer.`,
  survivalTactics: (p) => `Your traps have ${T.survivalTactics.trapHitPct[p]}% more chance to hit.`,
  lethalAttacks: (p) => `+${T.lethalAttacks.critPct[p]}% crit.`,
  improvedStings: (p) => `Serpent Sting deals ${pct(T.improvedStings.serpent[p])} more.`,
  efficiency: (p) => `Your shots and stings cost ${pct(T.efficiency.cost[p])} less mana.`,
  carefulAim: (p) => `You gain ranged attack power equal to ${pct(T.carefulAim.rapPerInt[p])} of your Intellect.`,
  rapidKilling: (p) => `Rapid Fire\'s cooldown is ${T.rapidKilling.rapidFireCd[p] / 60} min shorter.`,
  improvedArcaneShot: (p) => `Arcane Shot\'s cooldown is ${T.improvedArcaneShot.cd[p]} sec shorter.`,
  loneWolf: () => 'With no pet out you deal 15% more damage; a pet out deals 15% less.',
  trueshotAura: () => 'Your raid gains 90 ranged attack power.',
  mortalShots: (p) => `Your shots crit for ${pct(T.mortalShots.critBonus[p])} more bonus damage.`,
  rapidRecuperation: (p) => `Serpent Sting lets ${pct(T.rapidRecuperation.casting[p])} of your mana regeneration continue while casting for 15 sec.`,
  barrage: (p) => `Aimed Shot, Multi-Shot and Volley deal ${pct(T.barrage.dmg[p])} more.`,
  rangedWeaponSpecialization: (p) => `You deal ${pct(T.rangedWeaponSpecialization.dmg[p])} more damage.`,
  improvedTracking: (p) => `You deal ${pct(T.improvedTracking.dmg[p])} more to the creature type you track. You track the boss's type on your own. Only the types a Track spell names count: a training dummy (mechanical) or a boss of no type cannot be tracked.`,
  surefooted: (p) => `+${T.surefooted.hitPct[p]}% hit.`,
  lightningReflexes: (p) => `+${pct(T.lightningReflexes.agi[p])} Agility.`,
  focusedFire: (p) => `With your pet out, you and your pet deal ${pct(T.focusedFire.dmg[p])} more damage.`,
  unleashedFury: (p) => `Your pet and hawks deal ${pct(T.unleashedFury.dmg[p])} more damage.`,
  ferocity: (p) => `Your pet and hawks have ${T.ferocity.critPct[p]}% more crit.`,
  summonHawk: () => 'Summon Hawk: a hawk dives at the target, then fights beside you for 18 sec.',
  intimidation: () => "Intimidation: your pet's next attack crits.",
  bestialDiscipline: (p) => `Your pet's focus comes ${pct(T.bestialDiscipline.focus[p])} faster; ${pct(T.bestialDiscipline.casting[p])} of your mana regeneration continues while casting.`,
  frenzy: (p) => `Your pet's crits have a ${pct(T.frenzy.chance[p])} chance to make it attack 30% faster for 8 sec.`,
  bestialWrath: () => 'Bestial Wrath: your pet deals 50% more damage for 18 sec.',
  savageStrikes: (p) => `Raptor Strike, Mongoose Bite, Wing Clip and Strider Kick have ${T.savageStrikes.critPct[p]}% more crit.`,
  predatorsEdge: (p) => `Your melee abilities crit for ${pct(T.predatorsEdge.critDmg[p])} more bonus damage, Raptor Strike for it twice over (${(1 + (1 + T.predatorsEdge.critDmg[p]) ** 2).toFixed(2)}x).`,
  resourcefulness: (p) => `Your melee abilities cost ${pct(T.resourcefulness.cost[p])} less mana; your melee and ranged abilities' crits have a ${pct(T.resourcefulness.chance[p])} chance to let half your regen go on while casting for 30 sec.`,
  exposePrey: (p) => `Your attacks on a target with your Hunter's Mark have a ${pct(T.exposePrey.chance[p])} chance to let you Mongoose Bite for 10 sec.`,
  striderKick: () => 'Strider Kick: normalized weapon damage, and you run 30% faster for 3 sec.',
  laceratingStrikes: () => 'Mongoose Bite makes the target bleed for 40% of its damage over 21 sec.',
};
export const NO_DPS_EFFECT = new Set(['enduranceTraining', 'improvedRevivePet',
  'bestialSwiftness', 'improvedMendPet', 'spiritBond', 'hawkEye', 'improvedConcussiveShot', 'scatterShot', 'deflection', 'entrapment', 'survivalist',
  'improvedWingClip', 'deterrence']);

const petTab = (spells) => ({ name: 'Pet', spells: [...PET_COMMAND_IDS.map((id) => ({ id, name: PET_COMMANDS[id].name, icon: PET_COMMANDS[id].icon })), ...spells] });
export const SPELLBOOK_TABS = [
  { name: 'General', spells: [
    { id: 'racial', name: 'Racial', icon: 'inv_misc_questionmark' }, { id: 'trinket1', name: 'Trinket 1', icon: 'inv_misc_questionmark' },
    { id: 'trinket2', name: 'Trinket 2', icon: 'inv_misc_questionmark' }, { id: 'weapon', name: 'Weapon', icon: 'inv_misc_questionmark' }, { id: 'swapWeapons', name: 'Swap Weapons', icon: 'inv_sword_27' }, { id: 'potion', name: 'Resource Potion', icon: 'inv_potion_76' }, { id: 'offensivePotion', name: 'Offensive Potion', icon: 'inv_potion_41' },
    { id: 'defensivePotion', name: 'Defensive Potion', icon: 'inv_potion_69' },
    { id: 'conjured', name: 'Demonic Rune', icon: 'inv_misc_rune_04' }, { id: 'explosive', name: 'Explosive', icon: 'spell_fire_selfdestruct' },
  ] },
  { name: 'Marksmanship', spells: [
    { id: 'aimedShot', name: 'Aimed Shot', spellId: 20904, icon: 'inv_spear_07' },
    { id: 'aimedShotRank1', name: 'Aimed Shot (Rank 1)', spellId: 19434, icon: 'inv_spear_07' },
    { id: 'multiShot', name: 'Multi-Shot', spellId: 2643, icon: 'ability_upgrademoonglaive' },
    { id: 'arcaneShot', name: 'Arcane Shot', spellId: 14287, icon: 'ability_impalingbolt' },
    { id: 'serpentSting', name: 'Serpent Sting', spellId: 13555, icon: 'ability_hunter_quickshot' },
    { id: 'serpentStingRank4', name: 'Serpent Sting (Rank 4)', spellId: 13551, icon: 'ability_hunter_quickshot' },
    { id: 'scorpidSting', name: 'Scorpid Sting', spellId: 3043, icon: 'ability_hunter_criticalshot' },
    { id: 'volley', name: 'Volley', spellId: 14295, icon: 'ability_marksmanship' },
    { id: 'counterattack', name: 'Counterattack', spellId: 20910, icon: 'ability_warrior_challange', talent: 'counterattack' },
    { id: 'sniperShot', name: 'Sniper Shot', spellId: 1310786, icon: 'hunter_pvp_snipershot', talent: 'sniperShot' },
    { id: 'huntersMark', name: "Hunter's Mark", spellId: 14325, icon: 'ability_hunter_snipershot' },
    { id: 'rapidFire', name: 'Rapid Fire', spellId: 3045, icon: 'ability_hunter_runningshot' },
  ] },
  { name: 'Survival', spells: [
    { id: 'raptorStrike', name: 'Raptor Strike', spellId: 14266, icon: 'ability_meleedamage' },
    { id: 'mongooseBite', name: 'Mongoose Bite', spellId: 14271, icon: 'ability_hunter_swiftstrike' },
    { id: 'wingClip', name: 'Wing Clip', spellId: 14268, icon: 'ability_rogue_trip' },
    { id: 'wingClipRank1', name: 'Wing Clip (Rank 1)', spellId: 2974, icon: 'ability_rogue_trip' },
    { id: 'striderKick', name: 'Strider Kick', spellId: 1317257, icon: 'ability_hunter_pet_tallstrider', talent: 'striderKick' },
    ...TRAPS.map((id) => ({ id, name: ABILITIES[id].name, spellId: ABILITIES[id].spellId, icon: ABILITIES[id].icon })),
    ...TRACKS.map((id) => ({ id, name: ABILITIES[id].name, spellId: ABILITIES[id].spellId, icon: ABILITIES[id].icon })),
  ] },
  { name: 'Beast Mastery', spells: [
    { id: 'summonHawk', name: 'Summon Hawk', spellId: 1293527, icon: 'ability_hunter_animalhandler', talent: 'summonHawk' },
    { id: 'bestialWrath', name: 'Bestial Wrath', spellId: 19574, icon: 'ability_druid_ferociousbite', talent: 'bestialWrath' },
    { id: 'intimidation', name: 'Intimidation', spellId: 19577, icon: 'ability_devour', talent: 'intimidation' },
    ...ASPECTS.map((id) => ({ id, name: ABILITIES[id].name, spellId: ABILITIES[id].spellId, icon: ABILITIES[id].icon })),
  ] },
  petTab([{ id: 'savageRend', name: 'Savage Rend', icon: 'ability_hunter_pet_raptor' }, { id: 'bite', name: 'Bite', icon: 'ability_racial_cannibalize' }, { id: 'claw', name: 'Claw', icon: 'ability_druid_rake' }]),
];
