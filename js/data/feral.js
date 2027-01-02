// Feral Druid (Cat and Bear) data for WoW Forever. Numbers come from wowsims/forever (MIT, https://github.com/wowsims/forever):
//   sim/core/spelldata/spells_auto_gen.go  - ability damage, costs, cooldowns; talent rank curves (generatedCurves)
//   sim/druid/*.go                         - forms, paws, combo points, bleeds, Omen of Clarity, the feral talents
// The druid's talent tree, races and model are the Balance druid's (data/druid.js); a feral spec plays the same class
// in Cat Form (energy, combo points) or Dire Bear Form (rage, a tank).
// Not modelled: Prowl and Ravage/Pounce openers, Faerie Fire (Feral) cast by you (it is a raid debuff here), Dash,
// Feral Charge, Frenzied Regeneration, Barkskin, Demoralizing Roar, Bash, Growl, powershifting (leaving and re-entering
// a form for Furor's energy).
import { TALENT_TREE_DATA, TALENT_TREES, parseTalents } from './druid.js';

export { TALENT_TREE_DATA, TALENT_TREES, parseTalents };

// The wowsims Cat, Bear and Hybrid presets (ui/specs/druid/feralcat/presets.ts, feralbear/presets.ts). Bear: the
// Defensive talents of wowsims 22a18fb (#1906, its default build; were the Bear talents of 4779395): no Balance points,
// the whole Feral tree. The Offensive talents (22a18fb, in place of the Bear's Hybrid talents) take three Balance
// points; Hybrid stays the cat's.
export const CAT_TALENTS = '050021-53200032123012125001-055';
export const BEAR_TALENTS = '-51230302123112125511-055';
export const BEAR_OFFENSIVE_TALENTS = '050022-50230202123110125011-055';
export const HYBRID_TALENTS = '050012-50230302123110125011-055';
export const DEFAULT_TALENTS = CAT_TALENTS;

export const ENERGY = { max: 100, regen: 10 }; // sim/core/energy.go: 20 every 2 s
export const MAX_COMBO_POINTS = 5;
export const CAT_GCD = 1;
export const BEAR_GCD = 1.5;
export const REFUND_ON_MISS = 0.8; // the builders' miss refund (IssueRefund)

// The forms (Cat Form (Passive) 3025, Dire Bear Form (Passive) 9635). The paw replaces the weapon: the weapon's DPS
// times the paw's speed, ±20% (forms.go feralWeapon), plus the weapon's flat damage (an enchant, a weightstone).
// Bear threat: Bear Form (Passive2) 21178, A_MOD_THREAT +115% on every school (wowsims 820e39d).
export const FORMS = {
  cat: { name: 'Cat Form', icon: 'ability_druid_catform', ap: 120, apPerAgi: 1, speed: 1, threat: 0.71 },
  bear: { name: 'Dire Bear Form', icon: 'ability_racial_bearform', ap: 180, apPerAgi: 0, speed: 2.5, threat: 2.15, health: 1240, armorMult: 4.6 },
};
export const PAW_VARIANCE = 0.4;

// Talent values per rank (the wowsims rank curves), index = rank. Percent values as fractions unless named Pct.
const curve = (...v) => [0, ...v];
export const TALENT = {
  genesis: { periodic: curve(0.02, 0.04, 0.06, 0.08, 0.1) },        // 1223081: Rake's, Rip's and Lacerate's ticks (its class flags)
  naturesMajesty: { critPct: curve(2, 4) },                          // 1223082: crit with spells and attacks
  naturesReach: { hitPct: curve(2, 4) },                             // 16819: hit with spells and attacks
  ferocity: { energy: curve(1, 2, 3, 4, 5), rage: curve(1, 2, 3, 4, 5) }, // 16934: Claw, Rake; Maul, Swipe, Primal Bite
  heartOfTheWild: { int: curve(0.02, 0.04, 0.06, 0.08, 0.1), sta: curve(0.04, 0.08, 0.12, 0.16, 0.2), str: curve(0.02, 0.04, 0.06, 0.08, 0.1) }, // 17003 (Restoration)
  shreddingAttacks: { shred: curve(6, 12, 18), lacerate: curve(1, 2, 3) }, // 16966
  savageFury: { dmg: curve(0.05, 0.1), periodic: curve(0.05, 0.1) }, // 16998: Shred, Claw, Rake, Maul, Swipe; Rake's ticks
  sharpenedClaws: { critPct: curve(3, 6) },                          // 16942: in the forms
  predatoryStrikes: { ap: curve(30, 60, 90) },                       // 16972: 50/100/150% of your level, in the forms
  bloodFrenzy: { chance: curve(0.5, 1), rage: 5 },                   // 16958 / 16959: a builder's crit in Cat Form adds a combo point; a crit in Bear Form 5 rage
  naturalInstinct: { critBonus: curve(0.1, 0.2) },                   // 1223242: the feral attacks' crit damage bonus
  rendAndTear: { dmg: curve(0.03, 0.06, 0.09, 0.12, 0.15) },         // 1223246: specials and bleeds on a bleeding target
  naturalist: { dmg: curve(0.02, 0.04, 0.06, 0.08, 0.1) },           // 17069: all damage
  // 16929 (talents_feral_combat.go applyThickHide): base armor (the bear forms scale it), the level times 1/2/3 (effect 2)
  // plus 1/2/3 per point of defense skill from gear and buffs (effect 1 / 100: 100/200/300 since build 71309, wowsims
  // a04bfc5; 67/133/200 before).
  thickHide: { armor: curve(60, 120, 180), perDefense: curve(1, 2, 3) },
  naturalShapeshifter: { cost: curve(0.1, 0.2, 0.3) },               // 16833: Shifting Power's mana
};

// Omen of Clarity (16864, baseline in Forever): 2 procs per minute at the paw's speed, 10 s cooldown; Clearcasting
// (16870) makes the next ability free.
export const OMEN = { ppm: 2, icd: 10, duration: 15 };
// Enrage (5229): 10 rage now and 2 per second for 10 s; 16% less armor in Dire Bear Form. As wowsims 10df551/d4aaa75
// (druid/enrage.go): the 16% comes off the items' armor and bonus armor after the form's multiplier and the 2 armor per
// Agility; buff armor and Thick Hide's armor stay whole (Dire Bear's 16% is unmeasured there, Bear Form's 27% measured).
export const ENRAGE = { now: 10, perSec: 2, duration: 10, armor: 0.84 };
// Howling Idol (272427): Shifting Power's cooldown 0.5 s shorter.
export const HOWLING_IDOL = { id: 272427, cd: 0.5 };
// Enraged Idol (272428): Enrage generates 10 more rage over its duration. Its 1291060 is a SPELLMOD_EFFECT1 of 10 on
// Enrage's periodic rage, in the row's tenths of rage: 1 more rage each tick. As wowsims 3b79b02 (PR #970,
// druid/enrage.go and item_idols.go).
export const ENRAGED_IDOL = { id: 272428, perTick: 1 };
// Idol of the Dream (220606, equip 446212 Improved Rip): Rip lasts 2 s longer (a flat 2000 ms duration modifier on
// Rip's class mask), one more 2 s tick at the same damage; Rake is untouched. As wowsims sim/druid/items.go (in the
// Feral presets since #1256).
export const IMPROVED_RIP_IDOL = { id: 220606, duration: 2 };
// Idol of Primal Attraction (278969, equip 1309062): Shred damage extends your Rake on the target by 1 sec (its first
// A_DUMMY, 1000 ms), 2 sec more against Demons (its second, 2000 ms), with at most Rake's full duration left after it;
// the Rake's ticks keep their timer and an end between two ticks deals one more tick at the end. As wowsims
// item_idols.go (ExtendExpiry, EV-0331, EV-0306).
export const PRIMAL_ATTRACTION_IDOL = { id: 278969, extend: 1, demon: 2 };
// Idol of Ferocity (22397, equip 27851): Claw and Rake cost 2 less energy; Idol of Brutality (23198, equip 28855):
// Maul and Swipe 2 less rage (its -20 in the row's tenths of rage). Flat cost modifiers on their class masks (Claw and
// Rake 4096, Maul and Swipe 2048), as wowsims 944f2ac (PR #972, druid/item_idols.go).
// Idol of Shifting Tides (263411, equip 1270470 Clever Shapeshifter): the forms and Shifting Power (its mask 0x20000000)
// cost 40 less mana, a flat cost modifier taken before Natural Shapeshifter's percent (wowsims 00957e7, EV-0284; spell.go
// ManaCost: FlatModifier before PercentModifier). We model Shifting Power's cost alone.
export const SHIFTING_TIDES_IDOL = { id: 263411, mana: 40 };
export const COST_IDOLS = [
  { id: 22397, abilities: new Set(['claw', 'rake']), cost: 2 },
  { id: 23198, abilities: new Set(['maul', 'swipe']), cost: 2 },
];

// Abilities. cost in energy (Cat) or rage (Bear); costPct of base mana; base: flat damage, weapon: the paw's share
// (the flat damage is scaled by it too, as wowsims' WeaponStrike); cd, gcd in seconds. form: where it can be used.
export const ABILITIES = {
  // 9830 (Rank 5): 60 energy, (80 + paw) x 200%, from behind. 1 combo point.
  shred: { name: 'Shred', spellId: 9830, icon: 'spell_shadow_vampiricaura', key: '1', form: 'cat', cost: 60, base: 80, weapon: 2, behind: true, cp: 1, builder: true, melee: true, gcd: true },
  // 9850 (Rank 5): 45 energy, (115 + paw) x 140%. 1 combo point.
  claw: { name: 'Claw', spellId: 9850, icon: 'ability_druid_rake', key: '2', form: 'cat', cost: 45, base: 115, weapon: 1.4, cp: 1, builder: true, melee: true, gcd: true },
  // 9904 (Rank 4): 40 energy, 76 + 6.5% of your attack power now (armor does not reduce it), then 42 + 6.5% of your
  // attack power every 3 s for 9 s (the hit and the tick share measured in a leveling combat log, wowsims 0384d8f
  // spell_overrides 1822-9904 APCoefDirect/APCoefPeriodic, rake.go).
  rake: { name: 'Rake', spellId: 9904, icon: 'ability_druid_disembowel', key: '3', form: 'cat', cost: 40, base: 76, hitApCoef: 0.065, tick: 42, apCoef: 0.065, period: 3, duration: 9, cp: 1, builder: true, melee: true, gcd: true },
  // 9896 (Rank 6): 30 energy, finisher: 6 ticks of 19 + 31.9 per combo point + 1.14% of your attack power per combo point
  // (at most 4) every 2 s (rank 1's measured 0.0114 for every rank, wowsims 0384d8f/6424189 spell_overrides 9896).
  rip: { name: 'Rip', spellId: 9896, icon: 'ability_ghoulfrenzy', key: '4', form: 'cat', cost: 30, tick: 19, perPoint: 31.9, apPerPoint: 0.0114, maxApPoints: 4, period: 2, ticks: 6, finisher: true, melee: true, gcd: true },
  // 22829 (Rank 5): 35 energy, finisher: 87 (±36%) + 160 and 3.7% of your attack power per combo point (measured on build 70862, wowsims d4aaa75 spell_overrides), and 3.1 per extra
  // energy, which it spends (Predatory Discipline 1328613 keeps it, ferocious_bite.go). A failed bite gives back 80% of its
  // base energy (the row's Discount Power On Miss, wowsims 0384d8f refundOnMiss).
  ferociousBite: { name: 'Ferocious Bite', spellId: 22829, icon: 'ability_druid_ferociousbite', key: 'Q', form: 'cat', cost: 35, base: 87, variance: 0.714, perPoint: 160, apPerPoint: 0.037, perEnergy: 3.1, finisher: true, melee: true, gcd: true },
  // 1322605 (talent): 55% of base mana, 40 energy, 8 s, Cat Form. Not at full energy.
  shiftingPower: { name: 'Shifting Power', spellId: 1322605, icon: 'spell_druid_displacement', key: 'E', form: 'cat', costPct: 0.55, energy: 40, cd: 8, talent: 'shiftingPower', gcd: true, mana: true },
  // 9881 (Rank 7): 15 rage, the next swing deals paw damage + 128.
  maul: { name: 'Maul', spellId: 9881, icon: 'ability_druid_maul', key: '1', form: 'bear', cost: 15, base: 128, weapon: 1, nextSwing: true, threatPerDamage: 1.2, melee: true },
  // 1235827 (talent 1328617, Rank 5): 15 rage, a bleed of 15 per stack every 3 s for 15 s (5 stacks); 20% paw damage per
  // stack after the cast, the new one included (wowsims 8f01b86; 10% before build 71309, a04bfc5); the bleed gains no attack power (2666012).
  lacerate: { name: 'Lacerate', spellId: 1235827, icon: 'ability_druid_lacerate', key: '2', form: 'bear', cost: 15, tick: 15, period: 3, duration: 15, maxStacks: 5, perStack: 0.2, threatPerDamage: 1.5, tickThreatPerDamage: 2.3, talent: 'lacerate', melee: true, gcd: true },
  // 1238070 (talent, Rank 3): 20 rage, (77 + paw) x 100%, 6 s.
  primalBite: { name: 'Primal Bite', spellId: 1238070, icon: 'ability_racial_cannibalize', key: '3', form: 'bear', cost: 20, base: 77, weapon: 1, cd: 6, threatPerDamage: 2.1, talent: 'primalBite', melee: true, gcd: true },
  // 9908 (Rank 5): 20 rage, 83 + 3% of your attack power to 3 targets.
  swipe: { name: 'Swipe', spellId: 9908, icon: 'inv_misc_monsterclaw_03', key: '4', form: 'bear', cost: 20, base: 83, apCoef: 0.03, targets: 3, melee: true, gcd: true },
  // 9913 (Rank 3): Cat Form, out of combat, 10 s cooldown: stealthed, 30% slower, no swings, until you attack.
  prowl: { name: 'Prowl', spellId: 9913, icon: 'ability_ambush', key: '', form: 'cat', cost: 0, cd: 10, slow: 0.3 },
  // 9867 (Rank 4): 60 energy, from Prowl and behind: (98 + paw) x 435%. 1 combo point.
  ravage: { name: 'Ravage', spellId: 9867, icon: 'ability_druid_ravage', key: '', form: 'cat', cost: 60, base: 98, weapon: 4.35, behind: true, prowl: true, cp: 1, builder: true, melee: true, gcd: true },
  // 9827 (Rank 3): 50 energy, from Prowl and behind: stuns 2 sec (not a boss) and bleeds 31 every 3 s for 18 s (9826).
  // 1 combo point.
  pounce: { name: 'Pounce', spellId: 9827, icon: 'ability_druid_supriseattack', key: '', form: 'cat', cost: 50, tick: 31, apCoef: 0.025, period: 3, duration: 18, behind: true, prowl: true, cp: 1, builder: true, melee: true, gcd: true },
  // 9907 (Rank 4), in a form: free, 6 s cooldown: the target's armor 505 lower for 40 sec (not on top of the raid's Faerie
  // Fire).
  faerieFire: { name: 'Faerie Fire (Feral)', spellId: 9907, icon: 'spell_nature_faeriefire', key: '', cost: 0, cd: 6, armor: 505, duration: 40, bearThreatPerLevel: 2, gcd: true },
  // 9821 (Rank 2): Cat Form, 5 min cooldown: 60% faster for 15 sec.
  dash: { name: 'Dash', spellId: 9821, icon: 'ability_druid_dash', key: '', form: 'cat', cost: 0, cd: 300, duration: 15, speed: 0.6 },
  // 1238122 (talent): Bear Form, 5 rage, 15 s cooldown: charge an enemy 8-25 yards away and root it (not a boss).
  feralCharge: { name: 'Feral Charge', spellId: 16979, icon: 'ability_hunter_pet_bear', key: '', form: 'bear', cost: 5, cd: 15, minRange: 8, maxRange: 25, talent: 'feralCharge' },
  // 414924 (Feral Charge, Cat Form): free, 30 s cooldown: leap behind an enemy 8-25 yards away.
  feralChargeCat: { name: 'Feral Charge (Cat)', spellId: 414924, icon: 'spell_druid_feralchargecat', key: '', form: 'cat', cost: 0, cd: 30, minRange: 8, maxRange: 25, talent: 'feralCharge', gcd: true },
  // 22842: Bear Form, 3 min cooldown: for 10 sec each second turns up to 10 rage into 1% of your maximum health per rage.
  frenziedRegeneration: { name: 'Frenzied Regeneration', spellId: 22842, icon: 'ability_bullrush', key: '', form: 'bear', cost: 0, cd: 180, duration: 10, rage: 10, healPerRage: 0.01, gcd: true },
  // 22812: 1 min cooldown: you take 20% less damage for 15 sec.
  barkskin: { name: 'Barkskin', spellId: 22812, icon: 'spell_nature_stoneclawtotem', key: '', cost: 0, cd: 60, duration: 15, taken: 0.2, gcd: true },
  // 9898 (Rank 5): Bear Form, 10 rage: every enemy within 10 yards has 204 less attack power for 30 sec (as
  // Demoralizing Shout: the larger counts), and 48 threat.
  demoralizingRoar: { name: 'Demoralizing Roar', spellId: 9898, icon: 'ability_druid_demoralizingroar', key: '', form: 'bear', cost: 10, apReduction: 204.2, duration: 30, radius: 10, threat: 48.4, gcd: true },
  enrage: { name: 'Enrage', spellId: 5229, icon: 'ability_druid_enrage', key: 'R', form: 'bear', cost: 0, cd: 60 },
  // 29166: 6 min, 5% of base mana: for 20 s your mana regenerates 5 times as fast.
  innervate: { name: 'Innervate', spellId: 29166, icon: 'spell_nature_lightning', key: 'Shift+R', costPct: 0.05, cd: 360, duration: 20, regen: 5, gcd: true, mana: true },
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
};

// Talent reach by ability (the class masks of the wowsims rows).
export const SAVAGE_FURY = new Set(['shred', 'claw', 'rake', 'maul', 'swipe']);
export const FEROCITY_ENERGY = new Set(['claw', 'rake']);
export const FEROCITY_RAGE = new Set(['maul', 'swipe', 'primalBite']);
// Genesis's periodic damage (1223081, its SPELLMOD_DOT class flags): Rake, Rip, Lacerate and, since hotfix push 114115
// widened its mask, Pounce's bleed (wowsims 35f2faf pounce.go / talents_balance.go applyGenesis).
export const GENESIS = new Set(['rake', 'rip', 'lacerate', 'pounce']);
// Clearcasting makes these free (16870's mask): every feral ability with a cost.
export const CLEARCASTING = new Set(['shred', 'claw', 'rake', 'rip', 'ferociousBite', 'maul', 'lacerate', 'primalBite', 'swipe']);
// Poised 1328829 (hotfix 113578, wowsims sim/druid/poised.go): "While at maximum Energy, and out of combat, reduce the
// Energy cost of your next ability." The druid starts the fight out of combat at full energy, so its buff 1328827 (-10
// energy, 1 charge) is up from the pull until the first of Claw, Rake, Shred, Ravage, Pounce, Rip, Ferocious Bite or
// Cower (not modelled here) spends it. A cast Clearcasting makes free keeps it (wowsims b488fb6, EV-0252).
export const POISED = { buffId: 1328827, energy: 10, abilities: new Set(['claw', 'rake', 'shred', 'ravage', 'pounce', 'rip', 'ferociousBite']) };

export const ACTION_BAR = [
  ['shred', 'claw', 'rake', 'rip', 'ferociousBite', 'shiftingPower', 'maul', 'lacerate', 'primalBite', 'swipe', 'ravage', 'pounce', 'faerieFire', 'demoralizingRoar'],
  ['prowl', 'dash', 'feralCharge', 'feralChargeCat', 'frenziedRegeneration', 'barkskin', 'enrage', 'innervate', 'racial', 'trinket1', 'trinket2', 'weapon', 'swapWeapons', 'potion', 'offensivePotion', 'defensivePotion', 'conjured', 'explosive'],
];
export const ALL_ACTIONS = ACTION_BAR.flat();

export const AURAS = {
  catForm: { name: 'Cat Form', icon: 'ability_druid_catform' },
  bearForm: { name: 'Dire Bear Form', icon: 'ability_racial_bearform' },
  clearcasting: { name: 'Clearcasting', icon: 'spell_shadow_manaburn' },
  poised: { name: 'Poised', icon: 'ability_druid_catformattack' },
  enrage: { name: 'Enrage', icon: 'ability_druid_enrage' },
  innervate: { name: 'Innervate', icon: 'spell_nature_lightning' },
  prowl: { name: 'Prowl', icon: 'ability_ambush' },
  dash: { name: 'Dash', icon: 'ability_druid_dash' },
  frenziedRegeneration: { name: 'Frenzied Regeneration', icon: 'ability_bullrush' },
  barkskin: { name: 'Barkskin', icon: 'spell_nature_stoneclawtotem' },
};

export const METER_NAMES = {};
export const METER_ICONS = {};
export const THREAT_NAMES = {};

// The wowsims gear sets of PR #1256 (b138f08, "Feral presets"), enchanted there: Cat (feralcat/gear_sets/cat.gear.siml,
// Feralheart and Timbermaw leather, The Unstoppable Force, Idol of the Dream), Bear (feralbear/gear_sets/bear.gear.siml,
// Feralheart tanking leather, Unyielding Maul with Weapon Recovery, Idol of Brutality) and each form's Hybrid set
// (hybrid.gear.siml: the bear leather with Don Julio's Band, Glimmering Mithril Insignia and Adaptive Combat Assistant;
// the cat's The Unstoppable Force and Idol of Ferocity, the bear's the Maul and Idol of Brutality).
const FERALHEART_TANK = [
  { id: 226801, enchant: 1507 }, { id: 19491, enchant: 904 }, { id: 226798, enchant: 2488 }, { id: 272415, enchant: 1889 },
  { id: 226804, enchant: 8490 }, { id: 226796, enchant: 1886 }, { id: 13258, randomSuffix: 13015, enchant: 8490 }, { id: 272396 },
  { id: 226799, enchant: 8490 }, { id: 226803, enchant: 911 }, { id: 19325 }, { id: 260216 }, { id: 10418 }, { id: 272437 },
];
export const GEAR = {
  // wowsims 4671652 (#1885): the default is the Phase 1 set (feralcat/gear_sets/phase_1.gear.siml): Feralheart Cap,
  // Eskhandar's Collar and Pelt, Twin Fang Mantle, Timbermaw Tunic, Destructive Bindings, Gloves of Stolen Divinity,
  // Moonsplitter Cord, Dusksong Dungarees, Stillwater Striders, Loop of Lingering Echoes, Band of Fallen Ambition,
  // Cleansed Vilebranch Medallion, Blackhand's Breadth, Sorlandris, Branch of a Thousand Shapes (Superior Impact) and
  // Idol of Primal Attraction, the Cat set's enchants.
  cat: [
    { id: 226792, enchant: 1508 }, { id: 18205, enchant: 904 }, { id: 278660, enchant: 2488 }, { id: 18204, enchant: 7667 },
    { id: 252484, enchant: 1891 }, { id: 278948, enchant: 7656 }, { id: 280209, enchant: 8206 }, { id: 278308 },
    { id: 278294, enchant: 1508 }, { id: 278930, enchant: 1887 }, { id: 278433 }, { id: 280212 }, { id: 270275 }, { id: 13965 },
    { id: 278477, enchant: 1896 }, {}, { id: 278969 },
  ],
  // The Cat set, renamed Pre-Raid by 4671652, with Cleansed Vilebranch Medallion for Behemoth Bones.
  catPreRaid: [
    { id: 226792, enchant: 1508 }, { id: 19491, enchant: 904 }, { id: 226790, enchant: 2488 }, { id: 13340, enchant: 7667 },
    { id: 252484, enchant: 1891 }, { id: 226788, enchant: 7656 }, { id: 19049, enchant: 8206 }, { id: 272396 },
    { id: 15065, enchant: 1508 }, { id: 226794, enchant: 1887 }, { id: 19325 }, { id: 272408 }, { id: 13965 }, { id: 270275 },
    { id: 19323, enchant: 1896 }, {}, { id: 220606 },
  ],
  // wowsims 4779395 (bear.gear.siml, Pre-Raid since 22a18fb): Necklace and Bracer Deflection, Cloak of Warding, Feralheart Grips and
  // Waistguard, the rings swapped, Adaptive Combat Assistant for The Lion Horn of Stormwind.
  bear: [
    { id: 226801, enchant: 1507 }, { id: 275736, enchant: 925 }, { id: 226798, enchant: 2488 }, { id: 18413, enchant: 1889 },
    { id: 226804, enchant: 8490 }, { id: 226796, enchant: 8214 }, { id: 226802, enchant: 8490 }, { id: 226797 },
    { id: 226799, enchant: 8490 }, { id: 226803, enchant: 911 }, { id: 260216 }, { id: 15855 }, { id: 10418 }, { id: 272437 },
    { id: 18531, enchant: 8721 }, {}, { id: 23198 },
  ],
  // 4671652 drops the cat's Hybrid gear preset; the Cat Hybrid build keeps it (the Bear's hybrid.gear.siml, the same
  // leather, itself dropped by 22a18fb) with The Unstoppable Force and Idol of Ferocity.
  catHybrid: [...FERALHEART_TANK, { id: 19323, enchant: 1896 }, {}, { id: 22397 }],
  // wowsims 22a18fb (#1906): the Bear's Phase 1 set (feralbear/gear_sets/phase_1.gear.siml, in place of its Hybrid set;
  // bear.gear.siml is now Pre-Raid): Roostkeeper's Visage, Gorget of Remorse, the ilvl 65 Grovekeeper leather,
  // Cloak of the Verdant Conclave, Astral Bindings, Lover's Guile, Gloomrunner's Ring, The Uncertain Circle, Seed of
  // Eternity, The Hanging Thread, Halberd of Regret (Recovery) and Idol of Ferocity; Wild Leather Armor Kits, Strength
  // on the neck, Speed on the boots.
  bearPhase1: [
    { id: 278273, enchant: 1507 }, { id: 278475, enchant: 856 }, { id: 280987, enchant: 2488 }, { id: 278446, enchant: 1889 },
    { id: 280988, enchant: 8719 }, { id: 278300, enchant: 1886 }, { id: 280991, enchant: 8719 }, { id: 278965 },
    { id: 280989, enchant: 8719 }, { id: 280990, enchant: 8737 }, { id: 278426 }, { id: 278945 }, { id: 278208 }, { id: 278939 },
    { id: 278228, enchant: 8721 }, {}, { id: 22397 },
  ],
};

// The wowsims default consumables (#1256; Bear as 4779395). Cat: the potion slot is the Major Mana Potion (for Shifting
// Power), Demonic Rune. Bear: the Mighty Rage Potion; its explosive is the Goblin Sapper Charge its list uses; no
// weightstone, Gift of Arthas, Phalanx, Mongoose and Troll's Blood. Not modelled: the cat's second explosive (Goblin
// Sapper Charge), the cat's offensive potion, the defensive potion and the Major Healthstone.
export const CONSUMABLES = {
  cat: {
    flaskId: 274274, foodId: 250072, conjuredId: 12662, explosiveId: 260817, mhImbueId: 12643, resourcePotId: 13444,
    elixirIds: [13452, 250329, 250341, 9088, 247755, 13454, 6373], extraIds: [12460, 8412, 12451, 21151, 12217],
  },
  bear: {
    flaskId: 274275, foodId: 250068, // Flask of Natural Precision for the Titans' since wowsims #1505 (e27a7c4) offensivePotId: 13442, explosiveId: 10646,
    elixirIds: [9088, 250329, 13452, 3826], extraIds: [12460, 8411, 12451, 21151],
  },
};
// Raid buffs and debuffs as the presets have them; your own Leader of the Pack is on. Rend and Tear assumes another
// raid member keeps a bleed on the target, as the wowsims default (assumeBleedActive).
export const RAID_BUFFS = {
  arcaneBrilliance: true, prayerOfSpirit: true, giftOfTheWild: true, prayerOfFortitude: true, strengthOfEarthTotem: 1, graceOfAirTotem: 1,
  windfuryTotem: true, battleShout: 1, leaderOfThePack: true,
};
export const PARTY_BUFFS = { manaSpringTotem: 1 };
export const BUFFS = { greaterBlessingOfKings: true, greaterBlessingOfMight: 1 };
export const DEBUFFS = { judgementOfWisdom: true, sunderArmor: true, faerieFire: true, giftOfArthas: true };

export const BUILT_IN_BUILDS = [
  { id: 'feralCat', name: 'Cat (wowsims preset)', talents: CAT_TALENTS, playable: true, spec: 'feralCat' },
  { id: 'feralBear', name: 'Bear (wowsims preset)', talents: BEAR_TALENTS, playable: true, spec: 'feralBear' },
];

const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const T = TALENT;
export const TALENT_EFFECTS = {
  genesis: (p) => `Rake's, Rip's and Lacerate's ticks deal ${pct(T.genesis.periodic[p])} more.`,
  naturesMajesty: (p) => `+${T.naturesMajesty.critPct[p]}% crit with spells and attacks.`,
  naturesReach: (p) => `+${T.naturesReach.hitPct[p]}% hit with spells and attacks.`,
  ferocity: (p) => `Claw and Rake cost ${T.ferocity.energy[p]} less energy; Maul, Swipe and Primal Bite ${T.ferocity.rage[p]} less rage.`,
  heartOfTheWild: (p) => `+${pct(T.heartOfTheWild.int[p])} Intellect; +${pct(T.heartOfTheWild.str[p])} Strength in Cat Form, +${pct(T.heartOfTheWild.sta[p])} Stamina in Bear Form.`,
  shreddingAttacks: (p) => `Shred costs ${T.shreddingAttacks.shred[p]} less energy, Lacerate ${T.shreddingAttacks.lacerate[p]} less rage.`,
  savageFury: (p) => `Shred, Claw, Rake, Maul and Swipe deal ${pct(T.savageFury.dmg[p])} more; Rake's bleed too.`,
  sharpenedClaws: (p) => `+${T.sharpenedClaws.critPct[p]}% crit in Cat and Bear Form.`,
  shiftingPower: () => 'Learn Shifting Power: 40 energy for mana in Cat Form.',
  primalBite: () => 'Learn Primal Bite: a bear bite on a 6 sec cooldown.',
  predatoryStrikes: (p) => `+${T.predatoryStrikes.ap[p]} attack power in Cat and Bear Form.`,
  bloodFrenzy: (p) => `A builder's crit has a ${pct(T.bloodFrenzy.chance[p])} chance to add a combo point; in Bear Form a crit gives rage.`,
  lacerate: () => 'Learn Lacerate: a bear bleed that stacks up to 5 times.',
  predatoryDiscipline: () => 'Ferocious Bite keeps the energy above its cost and still deals the damage for it.',
  leaderOfThePack: () => 'In Cat or Bear Form your party has 3% more crit with attacks and spells; not on top of Moonkin Aura.',
  naturalInstinct: (p) => `Your feral attacks' crits deal ${pct(T.naturalInstinct.critBonus[p])} more bonus damage.`,
  rendAndTear: (p) => `Your attacks and bleeds deal ${pct(T.rendAndTear.dmg[p])} more to a bleeding target.`,
  naturalist: (p) => `You deal ${pct(T.naturalist.dmg[p])} more damage.`,
  thickHide: (p) => `+${T.thickHide.armor[p]} base armor, and ${T.thickHide.perDefense[p]} more per point of defense skill from gear.`,
  naturalShapeshifter: (p) => `Shifting Power costs ${pct(T.naturalShapeshifter.cost[p])} less mana.`,
};
export const NO_DPS_EFFECT = new Set(['starlightWrath', 'moonglow', 'moonAndStars', 'improvedEntanglingRoots', 'naturesSplendor',
  'insectSwarm', 'vengeance', 'improvedStarfire', 'overgrowth', 'naturesGrace', 'eclipse', 'dreamstate', 'moonkinForm', 'feralSwiftness',
  'feralInstinct', 'brutalImpact', 'feralCharge', 'naturalReaction', 'naturesFocus', 'furor', 'subtlety', 'naturalShapeshifter', 'reflection',
  'giftOfNature', 'bloom', 'tranquilSpirit', 'improvedRejuvenation', 'swiftmend', 'naturesSwiftness', 'livingSpirit',
  'improvedTranquility', 'improvedRegrowth', 'wildGrowth']);

export const SPELLBOOK_TABS = [
  { name: 'General', spells: [
    { id: 'racial', name: 'Racial', icon: 'inv_misc_questionmark' }, { id: 'trinket1', name: 'Trinket 1', icon: 'inv_misc_questionmark' },
    { id: 'trinket2', name: 'Trinket 2', icon: 'inv_misc_questionmark' }, { id: 'weapon', name: 'Weapon', icon: 'inv_misc_questionmark' }, { id: 'swapWeapons', name: 'Swap Weapons', icon: 'inv_sword_27' }, { id: 'potion', name: 'Resource Potion', icon: 'inv_potion_76' }, { id: 'offensivePotion', name: 'Offensive Potion', icon: 'inv_potion_41' },
    { id: 'defensivePotion', name: 'Defensive Potion', icon: 'inv_potion_69' },
    { id: 'conjured', name: 'Demonic Rune', icon: 'inv_misc_rune_04' }, { id: 'explosive', name: 'Explosive', icon: 'spell_fire_selfdestruct' },
  ] },
  { name: 'Cat Form', spells: [
    { id: 'shred', name: 'Shred', spellId: 9830, icon: 'spell_shadow_vampiricaura' },
    { id: 'claw', name: 'Claw', spellId: 9850, icon: 'ability_druid_rake' },
    { id: 'rake', name: 'Rake', spellId: 9904, icon: 'ability_druid_disembowel' },
    { id: 'rip', name: 'Rip', spellId: 9896, icon: 'ability_ghoulfrenzy' },
    { id: 'ferociousBite', name: 'Ferocious Bite', spellId: 22829, icon: 'ability_druid_ferociousbite' },
    { id: 'shiftingPower', name: 'Shifting Power', spellId: 1322605, icon: 'spell_druid_displacement', talent: 'shiftingPower' },
  ] },
  { name: 'Bear Form', spells: [
    { id: 'maul', name: 'Maul', spellId: 9881, icon: 'ability_druid_maul' },
    { id: 'lacerate', name: 'Lacerate', spellId: 1235827, icon: 'ability_druid_lacerate', talent: 'lacerate' },
    { id: 'primalBite', name: 'Primal Bite', spellId: 1238070, icon: 'ability_racial_cannibalize', talent: 'primalBite' },
    { id: 'swipe', name: 'Swipe', spellId: 9908, icon: 'inv_misc_monsterclaw_03' },
    { id: 'enrage', name: 'Enrage', spellId: 5229, icon: 'ability_druid_enrage' },
  ] },
  { name: 'Feral', spells: [
    { id: 'innervate', name: 'Innervate', spellId: 29166, icon: 'spell_nature_lightning' },
  ] },
];
