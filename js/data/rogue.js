// Rogue data for WoW Forever. Numbers come from wowsims/forever (MIT, https://github.com/wowsims/forever):
//   sim/core/spelldata/spells_auto_gen.go  - ability costs, cooldowns and damage, talent rank curves (generatedCurves)
//   sim/rogue/*.go                         - how the abilities, poisons and talents behave
//   sim/core/energy.go                     - 10 energy per second (1 per 0.1 s tick)
// Values marked APPROX are not stated in wowsims and are read from the game files' effect masks.
import { TALENT_TREE_DATA, TALENT_TREES } from './rogue-talent-tree.js';
import { RANGED_SHOTS, RANGED_SHOT_SPELLS } from './ranged-shots.js';

export { TALENT_TREE_DATA, TALENT_TREES };

export const ENERGY = { max: 100, regen: 10 }; // energy.go: EnergyPerTick 1 every 100 ms
export const MAX_COMBO_POINTS = 5;
export const ROGUE_GCD = 1; // GCDMs 1000 on every rogue ability
export const THREAT_MULT = 0.71; // Rogue Passive 21184: -29% threat
export const REFUND_ON_MISS = 0.8; // APPROX: share of the energy given back when an attack misses (IssueRefund)

// The wowsims presets (ui/specs/rogue/dps/presets.ts).
export const DEFAULT_TALENTS = '00530311231251031-32030302020103-001';

export function parseTalents(str) {
  const out = {};
  const trees = String(str || '').split('-');
  TALENT_TREES.forEach((names, t) => {
    const digits = trees[t] || '';
    names.forEach((name, i) => { out[name] = Number(digits[i] || 0); });
  });
  return out;
}

// Rogue talent strings saved before hotfix 113578 (wowsims 6dcd42d, 1683cdf, e370277: the trees of hotfix pushes 113351,
// 113483 and 113578) read by the old order. oldRogueTalents moves each talent's ranks by name (capped at its new maximum;
// Improved Eviscerate is Coup de Grace and Improved Sinister Strike Efficient Strikes now, the same spells), drops the
// removed ones (Murder, Improved Distract, Quietus, Cutthroat, Thousand Cuts), and returns null when the result breaks
// the new tree's rules (a row opens after 5 points per row above it, a prerequisite must be maxed, 51 points at most):
// the caller then falls back to the spec's default.
const OLD_TALENT_TREES = [
  ['improvedGouge', 'remorselessAttacks', 'malice', 'ruthlessness', 'murder', 'improvedSliceAndDice', 'relentlessStrikes',
    'improvedExposeArmor', 'lethality', 'vilePoisons', 'coldBlood', 'improvedPoisons', 'vigor', 'mutilate', 'improvedKidneyShot', 'sealFate', 'venom'],
  ['improvedEviscerate', 'improvedSinisterStrike', 'lightningReflexes', 'puncturingWounds', 'deflection', 'precision', 'endurance', 'riposte',
    'improvedSprint', 'improvedKick', 'flawlessExecution', 'dualWieldSpecialization', 'bladeFlurry', 'hackAndSlash', 'weaponExpertise',
    'aggression', 'adrenalineRush'],
  ['camouflage', 'masterOfDeception', 'opportunity', 'setup', 'elusiveness', 'dirtyTricks', 'improvedAmbush', 'initiative', 'ghostlyStrike',
    'improvedDistract', 'heightenedSenses', 'premeditation', 'serratedBlades', 'dirtyDeeds', 'preparation', 'hemorrhage', 'quietus',
    'cutthroat', 'thousandCuts'],
];
const RENAMED = { improvedEviscerate: 'coupDeGrace', improvedSinisterStrike: 'efficientStrikes' };
export function oldRogueTalents(str) {
  const ranks = {};
  String(str || '').split('-').forEach((digits, t) => (OLD_TALENT_TREES[t] || []).forEach((name, i) => { ranks[RENAMED[name] || name] = Number(digits[i] || 0); }));
  const next = TALENT_TREE_DATA.map((tree) => tree.talents.map((x) => Math.min(ranks[x.key] || 0, x.max)));
  let total = 0;
  for (const [t, tree] of TALENT_TREE_DATA.entries()) {
    for (const [i, x] of tree.talents.entries()) {
      const r = next[t][i];
      total += r;
      if (!r) continue;
      const above = tree.talents.reduce((sum, y, j) => sum + (y.row < x.row ? next[t][j] : 0), 0);
      const p = x.prereq ? tree.talents.findIndex((y) => y.row === x.prereq[0] && y.col === x.prereq[1]) : -1;
      if (above < x.row * 5 || (p >= 0 && next[t][p] < tree.talents[p].max)) return null;
    }
  }
  if (total > 51) return null;
  return next.map((r) => r.join('').replace(/0+$/, '')).join('-').replace(/-+$/, '');
}
// The rogue talent strings wowsims shipped before hotfix 113578 (the old presets): a character still on one of these
// takes its spec's new default rather than a migrated copy of an old build.
export const OLD_PRESET_TALENTS = new Set(['00532310151501031-302303202014', '00532310101401-302303202015152-001',
  '005323101012-32030320201515231', '00532310101-32030320201515231-002', '005323101014--4323200300013211501', '0053031-3203-4320203300013211051']);

// Talent values per rank: the wowsims rank curves (generatedCurves), index = rank. Percent values as fractions.
const curve = (...v) => [0, ...v];
export const TALENT = {
  malice: { crit: curve(1, 2, 3, 4, 5) },                          // 14138: +crit
  ruthlessness: { chance: curve(0.2, 0.4, 0.6) },                  // 14156: +1 combo point after a finisher
  improvedSliceAndDice: { duration: curve(0.15, 0.3, 0.45) },      // 14165
  // 14179 / 14181: a finisher's chance per combo point to restore 25 energy (the triggered spell's dummy), Death Mark too.
  relentlessStrikes: { chancePerPoint: curve(0.04, 0.08, 0.12, 0.16, 0.2), energy: 25 },
  lethality: { critDamage: curve(0.1, 0.2) },                      // 14128: SS, BS, Gouge, GS, Hemo, Mutilate
  vilePoisons: { damage: curve(0.04, 0.08, 0.12, 0.16, 0.2) },     // 16513: poison damage
  improvedPoisons: { chance: curve(0.02, 0.04, 0.06, 0.08, 0.1) }, // 14113: poison proc chance
  vigor: { energy: curve(5, 10) },                                 // 14983: maximum energy
  sealFate: { chance: curve(0.33, 0.66, 1), icd: 0.5 },            // 14186: a builder's crit adds a combo point
  // 1329256: SPELLMOD_DURATION, Rupture 6 s and Garrote 9 s longer (the dots fit it into whole extra ticks, dot.go).
  bloodSplatter: { rupture: 6, garrote: 9 },
  // 14162: Eviscerate (effect 1) and Death Mark (effect 2, read in death_mark.go) 7/13/20% more.
  coupDeGrace: { damage: curve(0.07, 0.13, 0.2) },
  efficientStrikes: { cost: curve(3, 5) },                         // 13732: Sinister Strike and Hemorrhage
  // 1224716: Backstab +10/20/30% crit and 15/30/45% chance for a combo point; Mutilate +5/10/15% crit.
  puncturingWounds: { backstabCrit: curve(10, 20, 30), cpChance: curve(0.15, 0.3, 0.45), mutilateCrit: curve(5, 10, 15) },
  precision: { hit: curve(1, 2, 3) },                              // 13705: melee and spell hit
  composure: { cost: curve(5, 10) },                               // 1329265: Poised's cost reduction (poised.go)
  flawlessExecution: { eviscerateCost: 15 },                       // 1310711
  dualWieldSpecialization: { ohDamage: curve(0.5, 1) },            // 13715 (50/100% since build 71309, wowsims a04bfc5)
  // 13960: axe/sword: a chance on a melee hit for an extra attack (200 ms cooldown); fist/dagger: +crit; mace: armor ignored.
  hackAndSlash: { extraChance: curve(0.01, 0.02, 0.03, 0.04, 0.05), crit: curve(1, 2, 3, 4, 5), armorIgnore: curve(0.03, 0.06, 0.09, 0.12, 0.15), icd: 0.2 },
  // 1329284: Shank's energy (SPELLMOD_EFFECT2, shank.go) and its cooldown.
  flashOfSteel: { energy: curve(3, 6, 9, 12, 15), cd: curve(0.4, 0.8, 1.2, 1.6, 2) },
  weaponExpertise: { expertise: curve(1, 2) },                     // 30919: expertise percent
  aggression: { damage: curve(0.1, 0.2, 0.3) },                    // 18427: SS, Eviscerate (10/20/30% since build 71309)
  opportunity: { damage: curve(0.04, 0.08, 0.12, 0.16, 0.2) },     // 14057: BS, Ambush, Mutilate; Garrote's ticks
  improvedAmbush: { crit: curve(15, 30, 45) },                     // 14079
  initiative: { chance: curve(0.33, 0.67, 1) },                    // 13976: Garrote / Ambush add a combo point
  serratedBlades: { armorIgnore: curve(0.03, 0.06, 0.09), rupture: curve(0.1, 0.2, 0.3) }, // 14171
  improvedExposeArmor: { cost: curve(5, 10), refund: curve(1, 2) }, // 14168: a five-point Expose Armor gives points back
  dirtyDeeds: { cost: curve(10, 20) },                             // 14082: Garrote
  // 1329286 / 1329285: a landed Shank adds 2 combo points and, since build 71309 (wowsims a04bfc5 shank.go), puts up Boot
  // Knife for 10 s: the next finisher (the buff's class mask: Eviscerate, Slice and Dice, Expose Armor, Rupture, Kidney
  // Shot, Death Mark) costs 10 less energy; that finisher's cast spends the charge.
  bootKnife: { chance: curve(0.2, 0.4, 0.6, 0.8, 1), cp: 2, duration: 10, cost: 10 },
  // 1316709 / 1325758 (death_mark.go): the mark stores 12% per combo point of the damage you deal its target (twice for
  // Garrote and Rupture) and deals it when it ends, at most (156 + 245 per point + 4% of attack power per point) x
  // (1 + melee crit) x Coup de Grace x 1.5 (build 71309's $coup factor on the cap alone, wowsims 6812d0b). The tooltip's
  // rates; the store carries neither.
  deathMark: { stored: 0.12, capBase: 156, capPerPoint: 245, capApPerPoint: 0.04, capCoup: 1.5 },
};

// Damage bonuses by ability (the game files' class masks on each talent effect).
export const LETHALITY = new Set(['sinisterStrike', 'backstab', 'ghostlyStrike', 'hemorrhage', 'mutilateMh', 'mutilateOh']);
export const COLD_BLOODED = new Set(['sinisterStrike', 'backstab', 'ambush', 'eviscerate', 'mutilateMh', 'mutilateOh']);
export const BUILDERS = new Set(['sinisterStrike', 'backstab', 'ghostlyStrike', 'hemorrhage', 'mutilateMh', 'mutilateOh', 'ambush', 'garrote']);
export const FINISHERS = new Set(['eviscerate', 'sliceAndDice', 'rupture', 'deathMark']);
export const AGGRESSION = new Set(['sinisterStrike', 'eviscerate']);
// Poised (1328825 / 1328826, poised.go): at full energy out of combat, so from the pull, the first of these (the buff's
// class mask) costs 10 less (Composure more); a cast of one spends it. Not Shank or Death Mark.
export const POISED = { energy: 10, abilities: new Set(['sinisterStrike', 'backstab', 'kick', 'garrote', 'ambush', 'eviscerate', 'sliceAndDice',
  'exposeArmor', 'rupture', 'hemorrhage', 'ghostlyStrike', 'feint', 'bladeFlurry', 'mutilate']) };
// Grimstitch Armor (item set 2099, the rogue's Tier 1, sim/common/forever/item_sets_auto_gen.go), 5 pieces: 1.60.0 - Item -
// Tier 1 - Rogue 5P Bonus - Eviscerate and Death Mark (1301708, a flat modifier of -5 energy on both). Its 3-piece Kidney
// Shot cooldown and its 4-piece attack power against Humanoids are not modelled (the 4-piece +24 attack power is character.js').
export const GRIMSTITCH = { set: 'Grimstitch Armor', pieces: 5, auraId: 1301708, cost: 5, abilities: new Set(['eviscerate', 'deathMark']) };
export const OPPORTUNITY = new Set(['backstab', 'ambush', 'mutilateMh', 'mutilateOh']);

// Poisons (sim/rogue/poisons.go): Instant Poison VI 11337 on the main hand (20%), Deadly Poison on the off hand
// (30%), each off its own weapon's melee hits. Instant: 106 +/- 13.8% + ~1.21% of attack power, nature, can crit.
// Deadly: stacks to 5, 12 s, a tick every 3 s for (31 + ~1.19% of attack power) per stack: the attack power share is
// per tick and stack. The shares are the log fits raised with build 71309's damage raise (poisons.go, wowsims db5d422,
// EV-0086, re-read in wowsims 533c291): Instant 1.00% x 106/88, Deadly 0.89% x 24/18.
export const POISONS = {
  instant: { name: 'Instant Poison', icon: 'ability_poisons', chance: 0.2, base: 106, variance: 0.2769, apCoef: 0.0100 * 1.205 },
  deadly: { name: 'Deadly Poison', icon: 'ability_rogue_dualweild', chance: 0.3, tick: 31, period: 3, duration: 12, maxStacks: 5, apCoef: 0.0089 * (24 / 18) },
};
// Poison items (poisons.go deadlyPoisonItemIDs / instantPoisonItemIDs) by wowsims consumable id.
export const POISON_ITEMS = {
  6947: 'instant', 6949: 'instant', 6950: 'instant', 8926: 'instant', 8927: 'instant', 8928: 'instant',
  2892: 'deadly', 2893: 'deadly', 8984: 'deadly', 8985: 'deadly', 20844: 'deadly',
};
// Each poison item's rank (2818 ... 25349 and 8680 ... 11337): Deadly Poison's tick, Instant Poison's damage (build 71309,
// wowsims a04bfc5).
export const DEADLY_TICKS = { 2892: 8, 2893: 12, 8984: 19, 8985: 24, 20844: 31 };
export const INSTANT_BASE = { 6947: 18, 6949: 28, 6950: 40, 8926: 61, 8927: 85, 8928: 106 };

// Abilities. cost in energy, cd in seconds, gcd: the 1 s energy global cooldown. cp: combo points it adds.
export const ABILITIES = {
  // 11294 (Rank 8): 45 energy, 68 + normalized main-hand weapon damage.
  sinisterStrike: { name: 'Sinister Strike', spellId: 11294, icon: 'spell_shadow_ritualofsacrifice', key: '1', cost: 45, gcd: true, melee: true, base: 68, cp: 1 },
  // 11281 (Rank 8, the highest trainable): 60 energy, (140 + normalized dagger damage) x 150%, from behind.
  backstab: { name: 'Backstab', spellId: 11281, icon: 'ability_backstab', key: '2', cost: 60, gcd: true, melee: true, base: 140, weapon: 1.5, dagger: true, behind: true, cp: 1 },
  // 1241584 (Rank 3): 60 energy, 2 combo points, a main-hand and an off-hand strike (1241586, 1241590) of (88 + normalized
  // weapon damage) x 100%, 50% more on a poisoned target (build 71309, wowsims a04bfc5). Two daggers.
  mutilate: { name: 'Mutilate', spellId: 1241584, icon: 'ability_rogue_deadlybrew', key: '1', cost: 60, gcd: true, melee: true, base: 88, weapon: 1, poisoned: 0.5, daggers: true, cp: 2, talent: 'mutilate' },
  // 16511: 35 energy, normalized main-hand damage x 145% (x 210% with a dagger); the target takes 40% more Rupture and Garrote
  // damage from you for 15 s (build 71309, wowsims a04bfc5).
  hemorrhage: { name: 'Hemorrhage', spellId: 16511, icon: 'spell_shadow_lifedrain', key: '1', cost: 35, gcd: true, melee: true, weapon: 1.45, daggerWeapon: 2.1, cp: 1, talent: 'hemorrhage', duration: 15, rupture: 0.4 },
  // 14278: 40 energy, 20 s cooldown, normalized main-hand weapon damage x 125% (180% with a dagger); a landed strike lets
  // the next Ambush or Garrote within 7 s go without Stealth (1329326).
  ghostlyStrike: { name: 'Ghostly Strike', spellId: 14278, icon: 'spell_shadow_curse', key: '3', cost: 40, cd: 20, gcd: true, melee: true, weapon: 1.25, daggerWeapon: 1.8, cp: 1, talent: 'ghostlyStrike', buff: 7, dodge: 15 },
  // 1329549 (Rank 2, baseline): 5 energy, 10 s cooldown: the off hand's weapon damage x 50%; it cannot miss; since push 114281
  // it carries an off-hand special's proc mask, so the off hand's poison and procs reach it (shank.go, wowsims bbf77b7). Restores 25 energy (Flash of Steel more); with Venom it puts up Venom, with Boot
  // Knife it may add 2 combo points.
  shank: { name: 'Shank', spellId: 1329549, icon: 'ability_theblackarrow', key: 'R', cost: 5, cd: 10, gcd: true, melee: true, weapon: 0.5, energy: 25 },
  // 11269 (Rank 6): 60 energy, (116 + normalized dagger damage) x 250%, from stealth and behind.
  ambush: { name: 'Ambush', spellId: 11269, icon: 'ability_rogue_ambush', key: 'Q', cost: 60, gcd: true, melee: true, base: 116, weapon: 2.5, dagger: true, behind: true, stealth: true, cp: 1 },
  // 11290 (Rank 6): 50 energy, from stealth (or after Ghostly Strike) and behind: 109 + ~3.4% of attack power every 3 s for
  // 18 s, a bleed. The share is the log fit 2.91% x build 71309's tick raise 109/92 (garrote.go, wowsims db5d422/533c291, EV-0086).
  garrote: { name: 'Garrote', spellId: 11290, icon: 'ability_rogue_garrote', key: 'E', cost: 50, gcd: true, melee: true, tick: 109, apCoef: 0.0291 * 1.185, period: 3, duration: 18, stealth: true, behind: true, cp: 1 },
  // 11300 (Rank 8, the rank wowsims casts): 35 energy, 107 +/- 50% + 168 and ~3.2% of attack power per combo point: the
  // log fit 2.9% x build 71309's raise 168/151 (eviscerate.go, wowsims db5d422, EV-0086).
  eviscerate: { name: 'Eviscerate', spellId: 11300, icon: 'ability_rogue_eviscerate', key: '4', cost: 35, gcd: true, melee: true, finisher: true, base: 107, variance: 1, perPoint: 168, apPerPoint: 0.029 * 1.113 },
  // 6774 (Rank 2): 25 energy, 30% attack speed for 6 s + 3 s per combo point.
  sliceAndDice: { name: 'Slice and Dice', spellId: 6774, icon: 'ability_rogue_slicedice', key: '5', cost: 25, gcd: true, finisher: true, base: 6, perPoint: 3, haste: 0.3 },
  // 11275 (Rank 6): 25 energy, a bleed ticking every 2 s, 3 + 1 tick per combo point, 41 + 5.58 per point + a share
  // of attack power (rupture.go ruptureApScaling, x1.175 for build 71309's tick raise 68.9/58.65, wowsims db5d422, EV-0086).
  // 11198 (Rank 5): a finisher, 25 energy: the target's armor 450 lower per combo point for 30 sec. Sunder Armor and it do
  // not stack (the larger counts); a weaker one does not replace a stronger one.
  exposeArmor: { name: 'Expose Armor', spellId: 11198, icon: 'ability_warrior_riposte', key: '', cost: 25, gcd: true, melee: true, finisher: true, perPoint: 450, duration: 30 },
  rupture: { name: 'Rupture', spellId: 11275, icon: 'ability_rogue_rupture', key: '6', cost: 25, gcd: true, melee: true, finisher: true, tick: 41, perPoint: 5.58, period: 2, baseTicks: 3, apScaling: [0, 0.01, 0.02, 0.03, 0.03, 0.03].map((s) => s * 1.175) },
  // 1325758 (talent 1316709, Rank 4): a finisher, 25 energy, 10 s cooldown, 20 yards: a 6 s mark on the target that stores
  // part of the damage you deal it and deals that when it ends (TALENT.deathMark).
  deathMark: { name: 'Death Mark', spellId: 1325758, icon: 'ability_creature_cursed_02', key: '', cost: 25, cd: 10, gcd: true, finisher: true, range: 20, duration: 6, talent: 'deathMark' },
  // 13877: 25 energy, 2 min: 20% attack speed for 15 s; your melee hits strike a second enemy too.
  bladeFlurry: { name: 'Blade Flurry', spellId: 13877, icon: 'ability_warrior_punishingblow', key: 'F', cost: 25, cd: 120, gcd: true, duration: 15, haste: 0.2, talent: 'bladeFlurry' },
  // 13750: 5 min: 100% more energy regeneration for 15 s.
  adrenalineRush: { name: 'Adrenaline Rush', spellId: 13750, icon: 'spell_shadow_shadowworddominate', key: 'T', cost: 0, cd: 300, gcd: true, duration: 15, talent: 'adrenalineRush' },
  // 14177: 3 min, off the global cooldown: your next Sinister Strike, Backstab, Ambush, Eviscerate or Mutilate crits.
  coldBlood: { name: 'Cold Blood', spellId: 14177, icon: 'spell_ice_lament', key: 'G', cost: 0, cd: 180, talent: 'coldBlood' },
  // 14183: 2 min, off the global cooldown: 2 combo points.
  premeditation: { name: 'Premeditation', spellId: 14183, icon: 'spell_shadow_possession', key: 'Z', cost: 0, cd: 120, cp: 2, talent: 'premeditation' },
  // 14185: 10 min: finishes the cooldowns of Cold Blood, Premeditation, Vanish, Ghostly Strike, Blade Flurry and Adrenaline Rush.
  preparation: { name: 'Preparation', spellId: 14185, icon: 'spell_shadow_antishadow', key: 'X', cost: 0, cd: 600, gcd: true, talent: 'preparation' },
  // 1857 (Rank 2): 5 min, off the global cooldown: back into stealth (your swings stop).
  vanish: { name: 'Vanish', spellId: 1857, icon: 'ability_vanish', key: 'V', cost: 0, cd: 300 },
  // 1787 (Rank 4): 10 s cooldown, out of combat: stealth.
  stealth: { name: 'Stealth', spellId: 1787, icon: 'ability_stealth', key: 'C', cost: 0, cd: 10, outOfCombat: true },
  // 1769 (Rank 4): 25 energy, 10 s: 80 damage and an interrupt.
  kick: { name: 'Kick', spellId: 1769, icon: 'ability_kick', key: 'H', cost: 25, cd: 10, gcd: true, melee: true, damage: 80 },
  // 25302 (Rank 5): 20 energy, 10 s: 4000 less threat on the target.
  feint: { name: 'Feint', spellId: 25302, icon: 'ability_rogue_feint', key: 'Y', cost: 20, cd: 10, gcd: true, melee: true, threat: 4000 },
  // 5277: 5 min, off the global cooldown: 50% dodge for 15 s.
  evasion: { name: 'Evasion', spellId: 5277, icon: 'spell_shadow_shadowward', key: '', cost: 0, cd: 300, duration: 15, dodge: 50 },
  // Item actions: name and icon come from the equipped trinket or the chosen consumable.
  trinket1: { name: 'Trinket 1', icon: 'inv_misc_questionmark', key: '7', cost: 0, item: 'trinket1' },
  trinket2: { name: 'Trinket 2', icon: 'inv_misc_questionmark', key: '8', cost: 0, item: 'trinket2' },
  weapon: { name: 'Weapon', icon: 'inv_misc_questionmark', key: '', cost: 0, item: 'weapon' },
  swapWeapons: { name: 'Swap Weapons', icon: 'inv_sword_27', key: '', cost: 0 },
  potion: { name: 'Resource Potion', icon: 'inv_potion_41', key: '9', cost: 0, item: 'potion' },
  offensivePotion: { name: 'Offensive Potion', icon: 'inv_potion_41', key: '', cost: 0, item: 'offensivePotion' },
  defensivePotion: { name: 'Defensive Potion', icon: 'inv_potion_69', key: '', cost: 0, item: 'defensivePotion' },
  conjured: { name: 'Thistle Tea', icon: 'inv_drink_milk_05', key: '0', cost: 0, item: 'conjured' },
  racial: { name: 'Racial', icon: 'inv_misc_questionmark', key: 'B', cost: 0, racial: true },
  // A bow, crossbow, gun or thrown weapon's shot (ranged-shots.js).
  ...RANGED_SHOTS,
};

// Venom (talent 1329328): a landed Shank puts up Venom 1310703 for 6 s: poisons deal 30% more damage and are 20% more
// likely to be applied.
export const VENOM = { duration: 6, damage: 0.3, chance: 0.2 };

// Gnome Eureka! for rogues (1259812): the class mask's abilities cost 10% less and deal 10% more.
export const EUREKA_ABILITIES = ['sinisterStrike', 'backstab', 'mutilate', 'mutilateMh', 'mutilateOh', 'hemorrhage', 'ghostlyStrike', 'ambush', 'eviscerate'];

export const ACTION_BAR = [
  ['sinisterStrike', 'backstab', 'mutilate', 'hemorrhage', 'ghostlyStrike', 'shank', 'eviscerate', 'sliceAndDice', 'rupture', 'deathMark', 'ambush', 'garrote', 'exposeArmor'],
  ['stealth', 'vanish', 'coldBlood', 'premeditation', 'preparation', 'bladeFlurry', 'adrenalineRush', 'kick', 'feint', 'evasion', 'racial', 'trinket1', 'trinket2', 'weapon', 'swapWeapons', 'potion', 'offensivePotion', 'defensivePotion', 'conjured'],
  Object.keys(RANGED_SHOTS), // the ranged weapon's shots
];
export const ALL_ACTIONS = ACTION_BAR.flat();

export const AURAS = {
  ghostlyDodge: { name: 'Ghostly Strike', icon: 'spell_shadow_curse' },
  stealth: { name: 'Stealth', icon: 'ability_stealth' },
  sliceAndDice: { name: 'Slice and Dice', icon: 'ability_rogue_slicedice' },
  bladeFlurry: { name: 'Blade Flurry', icon: 'ability_warrior_punishingblow' },
  adrenalineRush: { name: 'Adrenaline Rush', icon: 'spell_shadow_shadowworddominate' },
  coldBlood: { name: 'Cold Blood', icon: 'spell_ice_lament' },
  venom: { name: 'Venom', icon: 'inv_sword_31' },
  ghostlyStrike: { name: 'Ghostly Strike', icon: 'spell_holy_removecurse' },
  poised: { name: 'Poised', icon: 'ability_rogue_fleetfooted' },
  bootKnife: { name: 'Boot Knife', icon: 'inv_sword_32' },
  evasion: { name: 'Evasion', icon: 'spell_shadow_shadowward' },
};

export const METER_NAMES = {
  mh: 'Main Hand', oh: 'Off Hand', mutilateMh: 'Mutilate (Main Hand)', mutilateOh: 'Mutilate (Off Hand)',
  instantPoison: 'Instant Poison', deadlyPoison: 'Deadly Poison', bladeFlurryHit: 'Blade Flurry', extra: 'Hack and Slash', deathMark: 'Death Mark',
};
export const METER_ICONS = { mutilateMh: 'ability_rogue_deadlybrew', mutilateOh: 'ability_rogue_deadlybrew', instantPoison: 'ability_poisons', deadlyPoison: 'ability_rogue_dualweild', bladeFlurryHit: 'ability_warrior_punishingblow' };
export const THREAT_NAMES = { feint: 'Feint' };

// The wowsims gear sets (ui/specs/rogue/dps/gear_sets, as of 8bf5bd4): backstab and muti are a dagger in each
// hand (Felstriker, Distracting Dagger); backstab moved to the post-hotfix pieces (60a4baa) while muti keeps the
// older ones; sinister is backstab's items with a slow main hand and an axe off hand, and hemo (worn by Subtlety Death Mark
// and Hemo Seal Fate) is now the same as sinister (8bf5bd4 swapped its daggers for Persuader and Flurry Axe).
// These are the Pre-raid sets, kept beside the BiS sets the builds wear.
const DAGGERS = [
  { id: 226829, enchant: 1508 }, { id: 15411, enchant: 904 }, { id: 226826 }, { id: 272414, enchant: 7667 }, { id: 252483, enchant: 1891 },
  { id: 226830, enchant: 7656 }, { id: 15063, enchant: 8206 }, { id: 272395 }, { id: 15062, enchant: 1508 }, { id: 226831, enchant: 8737 },
  { id: 19325 }, { id: 272408 }, { id: 11815 }, { id: 22321 }, { id: 12590, enchant: 1900 }, { id: 18392, enchant: 1900 }, { id: 18323 },
];
// muti.gear.json keeps Stormshroud Shoulders, Armor and Gloves and wears Darkmantle Pants (590c4a1 swapped the
// Darkmantle Tunic and Stormshroud Pants for those) where backstab now wears Darkmantle Spaulders, Dawn Armor and
// Devilsaur Gauntlets and Leggings.
const MUTI = DAGGERS.map((it, i) => ({ 2: { id: 15058 }, 4: { id: 15056, enchant: 1891 }, 6: { id: 21278, enchant: 8206 }, 8: { id: 226827, enchant: 1508 } })[i] || it);
export const PRE_RAID_GEAR = {
  backstab: DAGGERS,
  muti: MUTI,
  // sinister: Persuader (Teebu's Blazing Longsword until wowsims b265302) and Flurry Axe, for Sinister Strike.
  sinister: [...DAGGERS.slice(0, 14), { id: 22384, enchant: 1900 }, { id: 871, enchant: 1900 }, { id: 18323 }],
};
PRE_RAID_GEAR.hemo = PRE_RAID_GEAR.sinister;

// The wowsims BiS sets (gear_sets/*/muti|backstab|sinister_ar|hemo.gear.json, wowsims 221ef25 / 93d9ebf), which its "BiS"
// builds wear with the Pre-raid builds' talents, rotation and poisons: five Grimstitch pieces with Thaloruun, Eskhandar's
// Pelt and Moonsplitter Cord. Mutilate: Secare'alas and Felstriker. Combat BS: Premier High Warlord's Razor and Rumination.
// Combat SS and Venom: Deathbringer and Rumination, with Darkmoon Card: Maelstrom. Subtlety Death Mark and Hemo Seal
// Fate: Deathbringer and Eskhandar's Left Claw, with Eskhandar's Collar for the set.
export const GEAR = {
  muti: [
    { id: 278488, enchant: 1508 }, { id: 279498, enchant: 904 }, { id: 280876 }, { id: 18204, enchant: 7667 }, { id: 280879, enchant: 1891 },
    { id: 278977, enchant: 7656 }, { id: 280875, enchant: 8206 }, { id: 278308 }, { id: 280872, enchant: 1508 }, { id: 280878, enchant: 8737 },
    { id: 280212 }, { id: 278945 }, { id: 22321 }, { id: 19120 }, { id: 278461, enchant: 1900 },
    { id: 12590, enchant: 2564 }, { id: 278260 },
  ],
  backstab: [
    { id: 278488, enchant: 1508 }, { id: 279498, enchant: 904 }, { id: 280876 }, { id: 18204, enchant: 7667 }, { id: 280879, enchant: 1891 },
    { id: 278977, enchant: 7656 }, { id: 280875, enchant: 8206 }, { id: 278308 }, { id: 280872, enchant: 1508 }, { id: 280878, enchant: 8737 },
    { id: 280212 }, { id: 278945 }, { id: 22321 }, { id: 19120 }, { id: 272596, enchant: 1900 },
    { id: 278218, enchant: 1900 }, { id: 278260 },
  ],
  sinister: [
    { id: 278488, enchant: 1508 }, { id: 279498, enchant: 904 }, { id: 280876 }, { id: 18204, enchant: 7667 }, { id: 280879, enchant: 1891 },
    { id: 278977, enchant: 7656 }, { id: 280875, enchant: 8206 }, { id: 278308 }, { id: 280872, enchant: 1508 }, { id: 280878, enchant: 8737 },
    { id: 278945 }, { id: 280212 }, { id: 22321 }, { id: 19289 }, { id: 17068, enchant: 1900 },
    { id: 278218, enchant: 1900 }, { id: 278260 },
  ],
  hemo: [
    { id: 278488, enchant: 1508 }, { id: 18205, enchant: 904 }, { id: 280876 }, { id: 18204, enchant: 7667 }, { id: 280879, enchant: 1891 },
    { id: 278977, enchant: 7656 }, { id: 280875, enchant: 8206 }, { id: 278308 }, { id: 280872, enchant: 1508 }, { id: 280878, enchant: 8737 },
    { id: 280212 }, { id: 278945 }, { id: 22321 }, { id: 19120 }, { id: 17068, enchant: 1900 },
    { id: 18202, enchant: 2564 }, { id: 278260 },
  ],
};

// The wowsims DefaultConsumables: Mongoose, Greater Fortitude, Elixir of Minor Force (Greater Strength until wowsims #1659,
// Ferocity until b265302), Juju Might (an extra since #1185), Juju Power (since #1659) and Ground Scorpok Assay, Swiftstrike
// Steak, Major Frenzy Potion, Thistle Tea, an Elemental Sharpening Stone on each hand (wowsims #1661, e33b67c; a Dense
// Weightstone and a Dense Sharpening Stone until then), Instant Poison VI and Deadly Poison IV, and
// Flask of Natural Precision since wowsims #1659 (9b825ea; Natural Aggression since #1505). Not modelled: Dragonbreath Chili
// (an extra since b265302).
export const CONSUMABLES = {
  flaskId: 274275, elixirIds: [13452, 250335, 247755], extraIds: [12460, 12451, 8412], foodId: 250072, offensivePotId: 250943, conjuredId: 7676,
  mhImbueId: 18262, ohImbueId: 18262, mhWeaponImbueId: 8928, ohWeaponImbueId: 8985,
};

// Builds: the wowsims talent presets.
export const BUILT_IN_BUILDS = [
  { id: 'asn-muti', name: 'Assassination Mutilate (wowsims preset)', talents: '00530311231251031-32030302020103-001', playable: true, spec: 'assassination' },
  { id: 'combat-ss', name: 'Combat Sinister Strike (wowsims preset)', talents: '00530320201-3200132202012321551', playable: true, spec: 'combat' },
  { id: 'combat-bs', name: 'Combat Backstab (wowsims preset)', talents: '005303002-3203030202012321351-005', playable: true, spec: 'combat', note: 'Needs a dagger in the main hand' },
  { id: 'combat-venom', name: 'Combat Venom (wowsims preset)', talents: '00530320241001-320013220201232115', playable: true, spec: 'combat' },
  { id: 'sub-hemo', name: 'Death Mark no Slice (wowsims preset)', talents: '005320012-320002-025210231321101151', playable: true, spec: 'subtlety' },
  { id: 'sub-dm', name: 'Death Mark with Slice (wowsims preset)', talents: '005303012-320001-025210231321101151', playable: true, spec: 'subtlety' },
];

const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const T = TALENT;
export const TALENT_EFFECTS = {
  malice: (p) => `+${T.malice.crit[p]}% crit chance.`,
  ruthlessness: (p) => `Your finishers have a ${pct(T.ruthlessness.chance[p])} chance to give a combo point.`,
  improvedExposeArmor: (p) => `Expose Armor costs ${T.improvedExposeArmor.cost[p]} less energy; at 5 combo points it gives ${T.improvedExposeArmor.refund[p]} back.`,
  improvedSliceAndDice: (p) => `Slice and Dice lasts ${pct(T.improvedSliceAndDice.duration[p])} longer.`,
  vigor: (p) => `+${T.vigor.energy[p]} maximum energy.`,
  bloodSplatter: () => `Rupture lasts ${T.bloodSplatter.rupture} sec and Garrote ${T.bloodSplatter.garrote} sec longer.`,
  lethality: (p) => `The crits of Sinister Strike, Backstab, Ghostly Strike, Hemorrhage and Mutilate deal ${pct(T.lethality.critDamage[p])} more damage.`,
  vilePoisons: (p) => `Your poisons deal ${pct(T.vilePoisons.damage[p])} more damage.`,
  coldBlood: () => 'Learn Cold Blood: your next Sinister Strike, Backstab, Ambush, Eviscerate or Mutilate is a critical strike.',
  improvedPoisons: (p) => `Your poisons are ${pct(T.improvedPoisons.chance[p])} more likely to be applied.`,
  relentlessStrikes: (p) => `Your finishers have a ${pct(T.relentlessStrikes.chancePerPoint[p])} chance per combo point to restore ${T.relentlessStrikes.energy} energy.`,
  venom: () => `Shank puts up Venom for ${VENOM.duration} sec: your poisons deal ${pct(VENOM.damage)} more damage and are ${pct(VENOM.chance)} more likely to be applied.`,
  sealFate: (p) => `Your builders' crits have a ${pct(T.sealFate.chance[p])} chance to add a combo point.`,
  mutilate: () => 'Learn Mutilate: strike with both daggers for 2 combo points, 50% more damage on a poisoned target.',
  coupDeGrace: (p) => `Eviscerate and Death Mark deal ${pct(T.coupDeGrace.damage[p])} more damage.`,
  efficientStrikes: (p) => `Sinister Strike and Hemorrhage cost ${T.efficientStrikes.cost[p]} less energy.`,
  puncturingWounds: (p) => `Backstab: +${T.puncturingWounds.backstabCrit[p]}% crit and a ${pct(T.puncturingWounds.cpChance[p])} chance for a combo point; Mutilate: +${T.puncturingWounds.mutilateCrit[p]}% crit.`,
  precision: (p) => `+${T.precision.hit[p]}% hit with melee attacks and poisons.`,
  composure: (p) => `Poised takes ${T.composure.cost[p]} more energy off your first ability.`,
  flawlessExecution: () => `Eviscerate costs ${T.flawlessExecution.eviscerateCost} less energy.`,
  weaponExpertise: (p) => `Your attacks are ${T.weaponExpertise.expertise[p]}% less likely to be dodged.`,
  aggression: (p) => `Sinister Strike and Eviscerate deal ${pct(T.aggression.damage[p])} more damage.`,
  dualWieldSpecialization: (p) => `Your off hand deals ${pct(T.dualWieldSpecialization.ohDamage[p])} more damage.`,
  bladeFlurry: () => 'Learn Blade Flurry: 20% attack speed and your melee hits strike a second enemy for 15 sec.',
  hackAndSlash: (p) => `Axe or sword: a ${pct(T.hackAndSlash.extraChance[p])} chance on a hit for an extra attack. Fist or dagger: +${T.hackAndSlash.crit[p]}% crit with it. Mace: ignore ${pct(T.hackAndSlash.armorIgnore[p])} of the target's armor.`,
  flashOfSteel: (p) => `Shank restores ${T.flashOfSteel.energy[p]} more energy and its cooldown is ${T.flashOfSteel.cd[p]} sec shorter.`,
  adrenalineRush: () => 'Learn Adrenaline Rush: twice the energy regeneration for 15 sec.',
  opportunity: (p) => `Backstab, Ambush, Mutilate and Garrote deal ${pct(T.opportunity.damage[p])} more damage.`,
  dirtyDeeds: (p) => `Garrote costs ${T.dirtyDeeds.cost[p]} less energy and can be used from the front.`,
  improvedAmbush: (p) => `+${T.improvedAmbush.crit[p]}% crit chance on Ambush.`,
  initiative: (p) => `Garrote and Ambush have a ${pct(T.initiative.chance[p])} chance to add a combo point.`,
  premeditation: () => 'Learn Premeditation: 2 combo points.',
  serratedBlades: (p) => `Your attacks ignore ${pct(T.serratedBlades.armorIgnore[p])} of the target's armor and Rupture deals ${pct(T.serratedBlades.rupture[p])} more damage.`,
  ghostlyStrike: () => 'Learn Ghostly Strike: after it lands, your next Ambush or Garrote within 7 sec needs no Stealth.',
  preparation: () => 'Learn Preparation: finishes your other rogue cooldowns.',
  hemorrhage: () => 'Learn Hemorrhage: the target takes 40% more Rupture and Garrote damage from you for 15 sec.',
  bootKnife: (p) => `Shank has a ${pct(T.bootKnife.chance[p])} chance to add ${T.bootKnife.cp} combo points; then your next finisher within ${T.bootKnife.duration} sec costs ${T.bootKnife.cost} less energy.`,
  deathMark: () => 'Learn Death Mark: a finisher that marks the target for 6 sec, storing 12% per combo point of the damage you deal it (24% for Garrote and Rupture), dealt when the mark ends.',
};
export const NO_DPS_EFFECT = new Set(['improvedGouge', 'remorselessAttacks', 'improvedKidneyShot',
  'lightningReflexes', 'deflection', 'endurance', 'riposte', 'improvedSprint', 'improvedKick', 'camouflage', 'masterOfDeception',
  'setup', 'elusiveness', 'dirtyTricks', 'quickGetaway', 'heightenedSenses']);

// The spellbook at level 60, in the game's tabs; talent spells only when talented.
export const SPELLBOOK_TABS = [
  { name: 'General', spells: [
    { id: 'racial', name: 'Racial', icon: 'inv_misc_questionmark' }, { id: 'trinket1', name: 'Trinket 1', icon: 'inv_misc_questionmark' },
    { id: 'trinket2', name: 'Trinket 2', icon: 'inv_misc_questionmark' }, { id: 'weapon', name: 'Weapon', icon: 'inv_misc_questionmark' }, { id: 'swapWeapons', name: 'Swap Weapons', icon: 'inv_sword_27' }, { id: 'potion', name: 'Resource Potion', icon: 'inv_potion_41' }, { id: 'offensivePotion', name: 'Offensive Potion', icon: 'inv_potion_41' },
    { id: 'defensivePotion', name: 'Defensive Potion', icon: 'inv_potion_69' },
    { id: 'conjured', name: 'Thistle Tea', icon: 'inv_drink_milk_05' },
    ...RANGED_SHOT_SPELLS,
  ] },
  { name: 'Assassination', spells: [
    { id: 'eviscerate', name: 'Eviscerate', spellId: 11300, icon: 'ability_rogue_eviscerate' },
    { id: 'exposeArmor', name: 'Expose Armor', spellId: 11198, icon: 'ability_warrior_riposte' },
    { id: 'sliceAndDice', name: 'Slice and Dice', spellId: 6774, icon: 'ability_rogue_slicedice' },
    { id: 'rupture', name: 'Rupture', spellId: 11275, icon: 'ability_rogue_rupture' },
    { id: 'garrote', name: 'Garrote', spellId: 11290, icon: 'ability_rogue_garrote' },
    { id: 'ambush', name: 'Ambush', spellId: 11269, icon: 'ability_rogue_ambush' },
    { id: 'coldBlood', name: 'Cold Blood', spellId: 14177, icon: 'spell_ice_lament', talent: 'coldBlood' },
    { id: 'mutilate', name: 'Mutilate', spellId: 1241584, icon: 'ability_rogue_deadlybrew', talent: 'mutilate' },
  ] },
  { name: 'Combat', spells: [
    { id: 'sinisterStrike', name: 'Sinister Strike', spellId: 11294, icon: 'spell_shadow_ritualofsacrifice' },
    { id: 'backstab', name: 'Backstab', spellId: 11281, icon: 'ability_backstab' },
    { id: 'shank', name: 'Shank', spellId: 1329549, icon: 'ability_theblackarrow' },
    { id: 'kick', name: 'Kick', spellId: 1769, icon: 'ability_kick' },
    { id: 'feint', name: 'Feint', spellId: 25302, icon: 'ability_rogue_feint' },
    { id: 'evasion', name: 'Evasion', spellId: 5277, icon: 'spell_shadow_shadowward' },
    { id: 'bladeFlurry', name: 'Blade Flurry', spellId: 13877, icon: 'ability_warrior_punishingblow', talent: 'bladeFlurry' },
    { id: 'adrenalineRush', name: 'Adrenaline Rush', spellId: 13750, icon: 'spell_shadow_shadowworddominate', talent: 'adrenalineRush' },
  ] },
  { name: 'Subtlety', spells: [
    { id: 'stealth', name: 'Stealth', spellId: 1787, icon: 'ability_stealth' },
    { id: 'vanish', name: 'Vanish', spellId: 1857, icon: 'ability_vanish' },
    { id: 'ghostlyStrike', name: 'Ghostly Strike', spellId: 14278, icon: 'spell_shadow_curse', talent: 'ghostlyStrike' },
    { id: 'premeditation', name: 'Premeditation', spellId: 14183, icon: 'spell_shadow_possession', talent: 'premeditation' },
    { id: 'preparation', name: 'Preparation', spellId: 14185, icon: 'spell_shadow_antishadow', talent: 'preparation' },
    { id: 'hemorrhage', name: 'Hemorrhage', spellId: 16511, icon: 'spell_shadow_lifedrain', talent: 'hemorrhage' },
    { id: 'deathMark', name: 'Death Mark', spellId: 1325758, icon: 'ability_creature_cursed_02', talent: 'deathMark' },
  ] },
];
