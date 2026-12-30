// Warlock data for WoW Forever. Numbers come from wowsims/forever (MIT, https://github.com/wowsims/forever):
//   sim/core/spelldata/spells_auto_gen.go  - spell damage (base points + points per level to 60), coefficients, cast
//                                            times, costs, cooldowns; talent rank curves (generatedCurves)
//   sim/warlock/*.go                       - how the spells, banes, curses, demons and talents behave
// Not modelled: summoning a demon in the fight (Inferno's Infernal aside), Fel Domination.
import { TALENT_TREE_DATA, TALENT_TREES } from './warlock-talent-tree.js';
import { PET_COMMANDS, PET_COMMAND_IDS } from './pet-commands.js';

export { TALENT_TREE_DATA, TALENT_TREES };

export const SPELL_MISS = 0.17;      // a level 63 boss (sim/core/target.go spellMissChance)
export const SPELL_CRIT_BONUS = 0.5; // a spell crit deals 150%; Ruin and Pandemic double the bonus

// The wowsims builds (ui/specs/warlock/dps/builds/*.build.json).
export const AFF_TALENTS = '25500020135201351-0050203001-05'; // aff_wrack as of wowsims b12d5ff: Demonic Sacrifice and Improved Shadow Bolt
export const DEMO_TALENTS = '011-0305003201220301351-0050055003';
export const DESTRO_TALENTS = '2550002013--0050355103101351';
export const DEFAULT_TALENTS = AFF_TALENTS;

export function parseTalents(str) {
  const out = {};
  const trees = String(str || '').split('-');
  TALENT_TREES.forEach((names, t) => {
    const digits = trees[t] || '';
    names.forEach((name, i) => { out[name] = Number(digits[i] || 0); });
  });
  return out;
}

// Talent values per rank (the wowsims rank curves), index = rank. Percent values as fractions unless named Pct.
const curve = (...v) => [0, ...v];
export const TALENT = {
  improvedLifeTap: { mana: curve(0.1, 0.2) },                                  // 18182
  suppression: { hitPct: curve(1, 2, 3, 4, 5) },                               // 18174: spell hit
  improvedCorruption: { cast: curve(0.4, 0.8, 1.2, 1.6, 2), dot: curve(0.02, 0.04, 0.06, 0.08, 0.1) }, // 17810
  improvedDrains: { dmg: curve(0.07, 0.13, 0.2) },                             // 403511: Drain Life's and Drain Soul's ticks
  improvedBaneOfAgony: { dot: curve(0.05, 0.1) },                              // 18827
  amplifyCurse: { mult: 1.5, duration: 30, cd: 180 },                          // 18288: the next Bane of Agony
  pandemic: { critBonus: curve(0.33, 0.67, 1) },                               // 427712: the shadow dots' crit bonus
  malevolence: { critPct: curve(1, 2, 3, 4, 5) },                              // 1310949: shadow spells and Lash of Pain
  nightfall: { chance: curve(0.02, 0.04), duration: 10 },                      // 18094 / 17941: an instant Shadow Bolt
  soulSiphon: { perEffect: curve(0.04, 0.08, 0.12) },                         // 17804: Wrack and the drains per Corruption, Siphon Life, Bane of Agony on the target
  shadowMastery: { direct: curve(0.02, 0.04, 0.06, 0.08, 0.1), dot: curve(0.02, 0.04, 0.06, 0.08, 0.1) }, // 18271
  improvedImp: { firebolt: curve(0.1, 0.2, 0.3) },                             // 18694
  unholyPower: { pet: curve(0.02, 0.04, 0.06, 0.08, 0.1) },                    // 18769: the demons' damage
  felVitality: { mana: curve(0.05, 0.1, 0.15) },                               // 18731: your maximum mana
  demonicEnergies: { petShare: curve(0.5, 1) },                                // 1225214: Life Tap's mana to the demon too
  decimation: { soulFireCd: curve(0.45, 0.9), below: 0.35, dmg: curve(0.03, 0.06), soulFireCast: curve(0.2, 0.4), duration: 10 }, // 440870 / 440873
  demonicBrand: { charges: curve(2, 4, 6), duration: 10, base: 34 * 1.5, low: 14, high: 17, coef: 0.078 }, // 1293695 / 1293696
  soulLink: { dmg: 0.03 },                                                     // 25228: you and the demon
  demonicKnowledge: { spellPowerPerLevel: curve(0.33, 0.67, 1) },              // 412732: you and the demon
  masterDemonologist: { dmg: curve(0.02, 0.04, 0.06, 0.08, 0.1) },             // 23785: Imp Fire, Succubus Shadow
  improvedShadowBolt: { shadow: curve(0.04, 0.08, 0.12, 0.16, 0.2), duration: 12 }, // 17793 / 17794: Shadow Vulnerability
  bane: { cast: curve(0.1, 0.2, 0.3, 0.4, 0.5), soulFire: curve(0.4, 0.8, 1.2, 1.6, 2) }, // 17788
  cataclysm: { cost: curve(0.03, 0.06, 0.1) },                                 // 17778
  aftermath: { immolate: curve(0.1, 0.2, 0.3, 0.4, 0.5) },                     // 18119: Immolate's first hit
  ruin: { critBonus: curve(0.2, 0.4, 0.6, 0.8, 1) },                           // 17959: the Destruction spells' crit bonus
  agonizingFlames: { searingCrit: curve(3, 7, 10), dmg: curve(0.03, 0.07, 0.1), dot: curve(0.03, 0.07, 0.1) }, // 17927
  fireAndBrimstone: { conflagrateCrit: curve(8, 17, 25) },                     // 412751
  shadowAndFlame: { keepImmolate: curve(0.2, 0.4, 0.6, 0.8, 1), buff: curve(0.04, 0.08, 0.12, 0.16, 0.2), duration: 20 }, // 426316: buffs at its effects 3 and 4, build 70755 (wowsims 2416a14)
};

// Spells at level 60. school; castTime in seconds; cost in mana; base: damage (base points + points per level),
// variance: the roll's spread; coef: spell power coefficient. dot: { tick, coef, period, ticks }.
export const ABILITIES = {
  // Shadow Bolt, Immolate and Corruption: the trainer's top ranks, which every wowsims build rotation casts since its
  // book rank toggles went (wowsims 3a3abfa, #1166); the book ranks' ids an APL names map to them (apl.js).
  // 11661 (Rank 9): 3 s, 370 mana: 251 + 85.7%.
  shadowBolt: { name: 'Shadow Bolt', spellId: 11661, icon: 'spell_shadow_shadowbolt', key: '1', school: 'shadow', castTime: 3, cost: 370, base: 251, variance: 0.1081, coef: 0.857, gcd: true, spell: true },
  // 1293813 (talent): 2.5 s, 325 mana: 217 + 71.4%, 25% more against a target with Immolate.
  incinerate: { name: 'Incinerate', spellId: 1293813, icon: 'spell_fire_burnout', key: '1', school: 'fire', binary: true, castTime: 2.5, cost: 325, base: 217, variance: 0.15, coef: 0.714, immolateBonus: 0.25, talent: 'incinerate', gcd: true, spell: true },
  // 17923 (Rank 6): 1.5 s, 168 mana: 116.4 + 42.9%.
  searingPain: { name: 'Searing Pain', spellId: 17923, icon: 'spell_fire_soulburn', key: '1', school: 'fire', castTime: 1.5, cost: 168, base: 116.4, variance: 0.1622, coef: 0.429, gcd: true, spell: true },
  // 11668 (Rank 7): 2 s, 370 mana: 146 + 20% now, then 52 + 13% every 3 s for 15 s.
  immolate: { name: 'Immolate', spellId: 11668, icon: 'spell_fire_immolation', key: '2', school: 'fire', binary: true, castTime: 2, cost: 370, base: 146, coef: 0.2, dot: { tick: 52, coef: 0.13, period: 3, ticks: 5 }, gcd: true, spell: true },
  // 11672 (Rank 6): 2 s (Improved Corruption makes it faster), 290 mana: 57 + 20% every 3 s for 18 s.
  corruption: { name: 'Corruption', spellId: 11672, icon: 'spell_shadow_abominationexplosion', key: '3', school: 'shadow', castTime: 2, cost: 290, dot: { tick: 57, coef: 0.2, period: 3, ticks: 6 }, gcd: true, spell: true },
  // 11713 (Rank 6): instant, 215 mana: 46 + 13.3% every 2 s for 24 s, the base at half, whole and one and a half by thirds.
  baneOfAgony: { name: 'Bane of Agony', spellId: 11713, icon: 'spell_shadow_curseofsargeras', key: '4', school: 'shadow', binary: true, cost: 215, dot: { tick: 46, coef: 0.133, period: 2, ticks: 12 }, bane: true, gcd: true, spell: true },
  // 603: instant, 1 min, 300 mana: 1742 + 400% after 60 s.
  baneOfDoom: { name: 'Bane of Doom', spellId: 603, icon: 'spell_shadow_auraofdarkness', key: '5', school: 'shadow', cost: 300, cd: 60, dot: { tick: 1742, coef: 4, period: 60, ticks: 1 }, bane: true, gcd: true, spell: true },
  // 1225228 (talent): instant, 5% of base mana, 5 min: while it is on a target, 15% of the damage you deal to your other
  // targets is dealt to it as well (your demon's is not). On one target at a time; a Bane. Off the GCD in wowsims (its
  // spell has no cooldown row; unconfirmed in game).
  baneOfHavoc: { name: 'Bane of Havoc', spellId: 1225228, icon: 'ability_warlock_baneofhavoc', key: '', school: 'shadow', costPct: 0.05, duration: 300, share: 0.15, bane: true, talent: 'baneOfHavoc', gcd: true, spell: true }, // the 1.5 s GCD its row states since build 70888 (wowsims aa89718)
  // 18881 (Rank 4, talent): instant, 365 mana: 41 + 5% every 3 s for 30 s.
  siphonLife: { name: 'Siphon Life', spellId: 18881, icon: 'spell_shadow_requiem', key: 'Q', school: 'shadow', cost: 365, dot: { tick: 41, coef: 0.05, period: 3, ticks: 10 }, talent: 'siphonLife', gcd: true, spell: true },
  // 1316697 (talent): a 6 s channel, 200 mana: 60.2 (25.2 at level 40, +1.75 a level) + 20.02% a second, build 70888 (wowsims
  // aa89718), more per Corruption, Siphon Life and Bane of Agony on the target (Soul Siphon); meanwhile those three of yours on
  // it tick every period / (1 + 100%) on their own grid, the half points between their normal ticks ticking in full while it
  // channels, from its start up to its end, their own ticks unmoved (the row's A_DUMMY 100, wowsims wrack.go 58574f1).
  wrack: { name: 'Wrack', spellId: 1316697, icon: 'ability_deathknight_hemorrhagicfever', key: 'E', school: 'shadow', cost: 200, channel: 6, ticks: 6, tick: 60.2, coef: 0.2002, speedup: 1, talent: 'wrack', gcd: true, spell: true },
  // 18932 (talent): 10 s, 255 mana: 282 + 42.9%, on your Immolate (which it uses up unless Shadow and Flame keeps it).
  conflagrate: { name: 'Conflagrate', spellId: 18932, icon: 'spell_fire_fireball', key: 'E', school: 'fire', cost: 255, cd: 10, base: 282, variance: 0.2191, coef: 0.429, talent: 'conflagrate', gcd: true, spell: true },
  // 18871 (talent): 15 s, 365 mana and a Soul Shard: 273.2 + 42.9%.
  shadowburn: { name: 'Shadowburn', spellId: 18871, icon: 'spell_shadow_scourgebuild', key: 'R', school: 'shadow', binary: true, cost: 365, cd: 15, base: 273.2, variance: 0.1092, coef: 0.429, shard: true, talent: 'shadowburn', gcd: true, spell: true },
  // 17924 (Rank 2): 6 s, 1 min, 335 mana and a Soul Shard: 438.6 + 100%.
  soulFire: { name: 'Soul Fire', spellId: 17924, icon: 'spell_fire_fireball02', key: 'R', school: 'fire', castTime: 6, cd: 60, cost: 335, base: 438.6, variance: 0.2247, coef: 1, shard: true, gcd: true, spell: true },
  // 17926 (Rank 3): instant, 2 min, 600 mana: 460 + 21.4%.
  deathCoil: { name: 'Death Coil', spellId: 17926, icon: 'spell_shadow_deathcoil', key: 'F', school: 'shadow', binary: true, cost: 600, cd: 120, base: 460, coef: 0.214, gcd: true, spell: true },
  // 1311680 (Rank 4): instant, 200 mana: the target takes 10% more magic damage for 5 min.
  // 11717 (Rank 4): 115 mana, 2 min: the target's armor 505 lower (as Faerie Fire: not on top of the raid's). One curse
  // of yours on a target.
  curseOfRecklessness: { name: 'Curse of Recklessness', spellId: 11717, icon: 'spell_shadow_unholystrength', key: '', school: 'shadow', cost: 115, duration: 120, armor: 505, curse: true, gcd: true, spell: true },
  // 11708 (Rank 6): 175 mana, 2 min: the target deals 37 less damage per hit.
  curseOfWeakness: { name: 'Curse of Weakness', spellId: 11708, icon: 'spell_shadow_curseofmannoroth', key: '', school: 'shadow', cost: 175, duration: 120, weakness: 37, curse: true, gcd: true, spell: true },
  // 11700 (Rank 6): a 5 s channel, 300 mana: 51 + 10% of spell power Shadow a second (more per affliction with Soul
  // Siphon), and you heal as much.
  drainLife: { name: 'Drain Life', spellId: 11700, icon: 'spell_shadow_lifedrain02', key: '', school: 'shadow', cost: 300, channel: 5, ticks: 5, tick: 51, coef: 0.1, heals: true, siphon: true, range: 20, gcd: true, spell: true },
  // 11675 (Rank 4): a 15 s channel, 290 mana: 84 + 10% of spell power Shadow every 3 s (more with Soul Siphon).
  drainSoul: { name: 'Drain Soul', spellId: 11675, icon: 'spell_shadow_haunting', key: '', school: 'shadow', binary: true, cost: 290, channel: 15, ticks: 5, tick: 84, coef: 0.1, siphon: true, gcd: true, spell: true },
  // 11684 (Rank 3): a 15 s channel, 1300 mana: 206 + 0.7 x 6 levels, 2.2%, Fire to every enemy within 10 yards of you
  // each second (11682), and as much to you.
  hellfire: { name: 'Hellfire', spellId: 11684, icon: 'spell_fire_incinerate', key: '', school: 'fire', cost: 1300, channel: 15, ticks: 15, tick: 210.2, coef: 0.022, radius: 10, burnsYou: true, gcd: true, spell: true },
  // 11678 (Rank 4): an 8 s channel, 1185 mana: a wave of 220 + 0.6 x 2 levels, 8.3%, Fire every 2 s on every enemy in an
  // 8 yard area at your target (1282385).
  rainOfFire: { name: 'Rain of Fire', spellId: 11678, icon: 'spell_shadow_rainoffire', key: '', school: 'fire', cost: 1185, channel: 8, ticks: 4, tick: 221.2, coef: 0.083, radius: 8, ground: true, gcd: true, spell: true },
  // 1122 (Summon): a 2 s cast, 1 hour, 100% of base mana (and an Infernal Stone, not counted): 200 + 100% Fire to every
  // enemy within 10 yards of the target (22699: no class mask, so no talent of yours, crits at 150%), then the Infernal
  // (INFERNAL) takes your demon's place for Subjugate Demon's 5 min; Demonic Sacrifice's effect stays (wowsims 4845f41 /
  // 084d63e inferno.go, EV-0353). No preset casts it (no major cooldown).
  inferno: { name: 'Inferno', spellId: 1122, icon: 'spell_shadow_summoninfernal', key: '', school: 'fire', castTime: 2, cd: 3600, costPct: 1, base: 200, coef: 1, radius: 10, ground: true, gcd: true, spell: true },
  curseOfElements: { name: 'Curse of the Elements', spellId: 1311680, icon: 'warlock_curse_shadow', key: 'T', school: 'shadow', cost: 200, duration: 300, dmg: 0.1, curse: true, gcd: true, spell: true },
  // 18288 (talent): 3 min: the next Bane of Agony deals 50% more.
  amplifyCurse: { name: 'Amplify Curse', spellId: 18288, icon: 'spell_shadow_contagion', key: 'G', cost: 0, cd: 180, duration: 30, talent: 'amplifyCurse' },
  // 11689 (Rank 6): 424 + your Spirit of health into as much mana (Improved Life Tap more).
  lifeTap: { name: 'Life Tap', spellId: 11689, icon: 'spell_shadow_burningspirit', key: 'V', cost: 0, base: 424, gcd: true },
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
  // 5019: the wand's Shoot (classes/caster.js), off the global cooldown. APPROX: in Arcane; wowsims takes the wand's own school.
  wand: { name: 'Shoot', spellId: 5019, icon: 'ability_shootwand', key: '', cost: 0, school: 'arcane', range: 30, speed: 20, wand: true },
  // The pet bar (pet-commands.js) and the demon's own spells: a click casts one as soon as it can, a right-click turns
  // its autocast off or on.
  ...PET_COMMANDS,
  firebolt: { name: 'Firebolt', icon: 'spell_fire_firebolt', key: '', cost: 0, petSpell: 'imp', desc: "Your Imp's Firebolt: Fire damage, 2 sec cast." },
  lashOfPain: { name: 'Lash of Pain', icon: 'spell_shadow_curse', key: '', cost: 0, petSpell: ['succubus', 'incubus'], desc: "Your Succubus's Lash of Pain: Shadow damage, 12 sec cooldown." },
};

// The demons, at level 60 (sim/warlock/pets.go): their own stats and what they take from you. The Succubus swings
// for 0.698 of the level 60 creature DPS at 2 s (±21.5%) plus attack power (186 + 17% of your spell damage), and
// casts Lash of Pain (11780: 50 + 42.9%, 12 s, 160 mana). The Imp casts Firebolt (11763: 45.2 + 57.1%, 2 s, 115 mana).
// A demon's spell damage is a tenth of yours (and Demonic Knowledge's), its crit your spell crit, its spell hit yours
// and its melee hit 8/17 of it. Its mana regenerates by a share of your Intellect as mana per 5 sec. The level 60
// creature dps is 72.54 since hotfix push 114836 (wowsims 4f9dcac; 60.45 before), and a demon's white swing takes
// Warlock Pet Scaling's (416189) -17% auto attack damage (PET_AUTO_ATTACK; wowsims 9aa8ca9, hotfix push 114916: -20% since
// 8bf0789; EV-0280: not yet in game,
// a bug being fixed).
export const CREATURE_DPS = 72.54349517822266;
export const PET_AUTO_ATTACK = 0.83;
export const PETS = {
  imp: {
    name: 'Imp', mana: 576 + 264 * 5, mp5PerOwnerInt: 0.3, school: 'fire',
    spell: { id: 'firebolt', name: 'Firebolt', spellId: 11763, icon: 'spell_fire_firebolt', castTime: 2, gcd: 1, cost: 115, base: 45.2, variance: 0.1136, coef: 0.571 },
  },
  succubus: {
    name: 'Succubus', mana: 1066 + 70 * 11.5, mp5PerOwnerInt: 0.1, school: 'shadow',
    melee: { avg: 0.698 * CREATURE_DPS * 2, spread: 0.215, speed: 2, ap: 186, apPerSpellDamage: 0.17 },
    spell: { id: 'lashOfPain', name: 'Lash of Pain', spellId: 11780, icon: 'spell_shadow_curse', cd: 12, gcd: 1.5, cost: 160, base: 50, variance: 0, coef: 0.429 },
  },
  // The Incubus: the Sayaad as the Succubus, in its other shape.
  incubus: {
    name: 'Incubus', mana: 1066 + 70 * 11.5, mp5PerOwnerInt: 0.1, school: 'shadow',
    melee: { avg: 0.698 * CREATURE_DPS * 2, spread: 0.215, speed: 2, ap: 186, apPerSpellDamage: 0.17 },
    spell: { id: 'lashOfPain', name: 'Lash of Pain', spellId: 11780, icon: 'spell_shadow_curse', cd: 12, gcd: 1.5, cost: 160, base: 50, variance: 0, coef: 0.429 },
  },
  // The Voidwalker and the Felhunter only swing in wowsims (Torment and Suffering are threat, the Felhunter's spells
  // utility): the Voidwalker 0.494 of the creature dps a swing (±26.4%) at half damage, the Felhunter 0.691 of it (±16.2%; 70-97
  // at the old creature dps, wowsims 9bfff59) at 80% with 2 attack power a point of its 129 Strength.
  voidwalker: {
    name: 'Voidwalker', mana: 1066 + 70 * 11.5, mp5PerOwnerInt: 0.1, school: 'shadow',
    melee: { avg: 0.494 * CREATURE_DPS * 2, spread: 0.264, speed: 2, ap: 186, apPerSpellDamage: 0.17, dmg: 0.5 },
  },
  felhunter: {
    name: 'Felhunter', mana: 1066 + 70 * 11.55, mp5PerOwnerInt: 0.1, school: 'shadow',
    melee: { avg: 0.691 * CREATURE_DPS * 2, spread: 0.162, speed: 2, ap: 258, apPerSpellDamage: 0.17, dmg: 0.8 },
  },
};
// Inferno's Infernal (creature 89, wowsims inferno.go, EV-0353): it takes nothing from you (no stats, haste, talents,
// Warlock Pet Scaling, Orc's Command). It swings at the target Inferno was cast on for 2.6 times the level 60 creature's
// 2 s swing (377.2 ±14%), first 2 s after the summon, 43% slower under Subjugate Demon (20882: A_MOD_MELEE_HASTE_3 -43,
// symmetric: 2.86 s), from behind at a level 60 creature's table (8% miss, 6.5% dodge, 40% glancing, 5% crit less 3%);
// it lands for 200 Fire on every enemy within 10 yards (22703) and burns those within 8 yards for 55 every 2 s
// (Immolation 19483 / 20153: 25 + 0.5 a level), its spells at 17% miss and no crit. It leaves after 5 min or at your
// next summon.
export const INFERNAL = {
  duration: 300, swing: { avg: 2.6 * CREATURE_DPS * 2, spread: 0.14, speed: 2 * 1.43, first: 2 }, crit: 0.05,
  landing: { spellId: 22703, name: 'Inferno Effect', base: 200, radius: 10 },
  immolation: { spellId: 20153, name: 'Immolation', base: 55, period: 2, radius: 8 },
};
// Demonic Sacrifice (18788): the demon given up before the fight grants its effect while no summon cancels it: the
// Imp 15% more Shadow damage (Burning Shadow, 18789), the Succubus 15% more Fire damage (Touch of Fire, 18791).
export const SACRIFICE = { imp: { school: 'shadow', dmg: 0.15, name: 'Burning Shadow' }, succubus: { school: 'fire', dmg: 0.15, name: 'Touch of Fire' } };
export const SOUL_SHARDS = 32; // a full Felcloth Bag, as the wowsims builds carry, and the most you can carry (wowsims bca2a2e soulShardsMax)

// Talent reach by spell (the class masks of the wowsims rows).
export const IMPROVED_DRAINS = new Set(['drainLife', 'drainSoul']); // Improved Drains
export const SHADOW_DOTS = new Set(['corruption', 'baneOfAgony', 'siphonLife', 'baneOfDoom', 'wrack', 'drainLife', 'drainSoul']); // Pandemic, Shadow Mastery
export const SHADOW_MASTERY_DIRECT = new Set(['shadowBolt', 'shadowburn', 'deathCoil']);
export const MALEVOLENCE = new Set(['shadowBolt', 'corruption', 'shadowburn', 'baneOfAgony', 'deathCoil', 'siphonLife', 'baneOfDoom', 'wrack', 'drainLife', 'drainSoul']);
export const DESTRUCTION = new Set(['shadowBolt', 'immolate', 'soulFire', 'shadowburn', 'searingPain', 'conflagrate', 'incinerate']); // Ruin, Cataclysm
export const AGONIZING_FLAMES = new Set(['shadowBolt', 'immolate', 'shadowburn', 'searingPain', 'incinerate', 'soulFire', 'conflagrate']);
export const BANE_CAST = new Set(['shadowBolt', 'immolate', 'incinerate']);
export const NIGHTFALL = new Set(['corruption', 'wrack', 'drainLife', 'drainSoul']); // their ticks can bring Shadow Trance
// One curse of yours on a target: each takes the others' place.
export const CURSES = { curseOfElements: 'coeEnd', curseOfRecklessness: 'corEnd', curseOfWeakness: 'cowEnd' };
// Wrack speeds these up while it channels on their target, and Soul Siphon counts them (wowsims warlock.go afflictionDots, aa89718).
export const AFFLICTION_DOTS = ['corruption', 'siphonLife', 'baneOfAgony'];

export const ACTION_BAR = [
  [...PET_COMMAND_IDS, 'firebolt', 'lashOfPain'],
  ['shadowBolt', 'incinerate', 'searingPain', 'immolate', 'corruption', 'baneOfAgony', 'baneOfDoom', 'siphonLife', 'wrack', 'conflagrate', 'shadowburn', 'soulFire', 'deathCoil', 'drainLife', 'drainSoul', 'hellfire', 'rainOfFire', 'inferno'],
  ['curseOfElements', 'curseOfRecklessness', 'curseOfWeakness', 'amplifyCurse', 'lifeTap', 'racial', 'trinket1', 'trinket2', 'weapon', 'swapWeapons', 'potion', 'offensivePotion', 'defensivePotion', 'conjured', 'explosive', 'wand'],
];
export const ALL_ACTIONS = ACTION_BAR.flat();

export const AURAS = {
  shadowTrance: { name: 'Shadow Trance', icon: 'spell_shadow_twilight' },
  amplifyCurse: { name: 'Amplify Curse', icon: 'spell_shadow_contagion' },
  decimation: { name: 'Decimation', icon: 'spell_fire_fireball02' },
  shadowAndFlameShadow: { name: 'Shadow (Shadow and Flame)', icon: 'spell_shadow_shadowandflame' },
  shadowAndFlameFire: { name: 'Flame (Shadow and Flame)', icon: 'spell_shadow_shadowandflame' },
  sacrifice: { name: 'Demonic Sacrifice', icon: 'spell_shadow_psychicscream' },
};

export const METER_NAMES = { petMelee: 'Melee (demon)', lashOfPain: 'Lash of Pain', firebolt: 'Firebolt', demonicBrand: 'Demonic Brand', infernalMelee: 'Melee (Infernal)', infernalLanding: 'Inferno Effect', infernalImmolation: 'Immolation (Infernal)' };
export const METER_ICONS = { petMelee: 'spell_shadow_summonsuccubus', lashOfPain: 'spell_shadow_curse', firebolt: 'spell_fire_firebolt', demonicBrand: 'spell_fire_soulburn', infernalMelee: 'spell_shadow_summoninfernal', infernalLanding: 'spell_shadow_summoninfernal', infernalImmolation: 'spell_fire_incinerate' };
export const THREAT_NAMES = {};

// One wowsims gear set per build (ui/specs/warlock/dps/gear_sets/<build>.gear.json), the P1 set each build equips since
// wowsims #1746 (3f2f5c7 Aff, 3c0b832 Demo Fire, 23e9b32 Destro; their Pre-raid sets beside them stay in wowsims' gear
// picker), the Demo (Fire Brand) set the default (wowsims' default gear, as its default rotation). Demo (Shadow Brand)
// wears its P1 set from its build export (wowsims-builds.js, e306e10; the Soulrip Staff with Spellblasting since 98d9333,
// Arcanum of Rapidity on head and legs since 7fa8182, #1779).
export const GEAR_SETS = {
  aff: [
    { id: 278280, enchant: 2544 }, { id: 278495, enchant: 8218 }, { id: 278946 }, { id: 278539 }, { id: 14153, enchant: 8492 },
    { id: 19595, enchant: 7665 }, { id: 278971, enchant: 8492 }, { id: 18405 }, { id: 279495, enchant: 2544 }, { id: 278463, enchant: 8492 },
    { id: 275982 }, { id: 278981 }, { id: 18467 }, { id: 272438 }, { id: 278229, enchant: 7662 }, {}, { id: 278226 },
  ],
  demo: [
    { id: 278615, enchant: 2544 }, { id: 278495, enchant: 8218 }, { id: 278946 }, { id: 278539 }, { id: 278236, enchant: 8492 },
    { id: 279047, enchant: 7665 }, { id: 278971, enchant: 8492 }, { id: 18405 }, { id: 278389, enchant: 2544 }, { id: 278463, enchant: 8492 },
    { id: 278981 }, { id: 278395 }, { id: 18467 }, { id: 272438 }, { id: 278229, enchant: 7662 }, {}, { id: 278226 },
  ],
  destro: [
    { id: 278615, enchant: 2544 }, { id: 278495, enchant: 8218 }, { id: 278946 }, { id: 278539 }, { id: 278236, enchant: 8492 },
    { id: 279047, enchant: 7665 }, { id: 278971, enchant: 8492 }, { id: 18405 }, { id: 278389, enchant: 2544 }, { id: 278501, enchant: 8492 },
    { id: 278395 }, { id: 278981 }, { id: 18467 }, { id: 272438 }, { id: 278229, enchant: 7662 }, {}, { id: 278226 },
  ],
};
export const GEAR = GEAR_SETS.demo;

// The builds' consumables, raid buffs and debuffs. Your own Curse of the Elements replaces the raid's.
export const CONSUMABLES = {
  // Baked Salmon and Elixir of Firepower beside Elixir of Shadow Power in every build (wowsims dd76052, 6ce89f2); Wrack
  // on Major Spellstone again (wowsims cf472a7, after Major Firestone in 7415f9e).
  aff: {
    flaskId: 13512, foodId: 13935, conjuredId: 12662, mhImbueId: 20750, mhWeaponImbueId: 13603, resourcePotId: 13444, offensivePotId: 250937,
    elixirIds: [250341, 250335, 13454, 250337, 9264, 6373], extraIds: [18269, 10309], // Owl again since wowsims 490b3bc; no Greater Spirit
  },
  // Demo Fire and Destro (wowsims 60b9eec, dd76052).
  demo: {
    flaskId: 13512, foodId: 13935, conjuredId: 12662, mhImbueId: 20750, mhWeaponImbueId: 13701, resourcePotId: 13444, offensivePotId: 250937,
    elixirIds: [250341, 250335, 13454, 250337, 9264, 6373], extraIds: [18269, 10309], // Owl again since wowsims 490b3bc; no Greater Spirit
  },
};
export const RAID_BUFFS = {
  aff: {
    arcaneBrilliance: true, giftOfTheWild: true, graceOfAirTotem: 1, leaderOfThePack: true, moonkinAura: true, prayerOfFortitude: true,
    prayerOfSpirit: true, windfuryTotem: true,
  },
  demo: {
    arcaneBrilliance: true, giftOfTheWild: true, graceOfAirTotem: 1, leaderOfThePack: true, moonkinAura: true, prayerOfFortitude: true,
    prayerOfSpirit: true, windfuryTotem: true,
  },
};
export const PARTY_BUFFS = { aff: {}, demo: {} };
export const BUFFS = { greaterBlessingOfKings: true, greaterBlessingOfWisdom: 1 };
export const DEBUFFS = {
  aff: { curseOfWeakness: true, exposeArmor: true, faerieFire: true, giftOfArthas: true, judgementOfWisdom: true, sunderArmor: true },
  demo: { exposeArmor: true, faerieFire: true, giftOfArthas: true, judgementOfWisdom: true, sunderArmor: true },
};

export const BUILT_IN_BUILDS = [
  { id: 'affliction', name: 'Affliction (Wrack, wowsims)', talents: AFF_TALENTS, playable: true, spec: 'affliction' },
  { id: 'demonology', name: 'Demonology (Fire Brand, wowsims)', talents: DEMO_TALENTS, playable: true, spec: 'demonology' },
  { id: 'destruction', name: 'Destruction (wowsims)', talents: DESTRO_TALENTS, playable: true, spec: 'destruction' },
];

const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const T = TALENT;
export const TALENT_EFFECTS = {
  improvedLifeTap: (p) => `Life Tap gives ${pct(T.improvedLifeTap.mana[p])} more mana.`,
  suppression: (p) => `+${T.suppression.hitPct[p]}% hit with spells.`,
  improvedCorruption: (p) => `Corruption casts ${T.improvedCorruption.cast[p]} sec faster and deals ${pct(T.improvedCorruption.dot[p])} more.`,
  improvedDrains: (p) => `Drain Life and Drain Soul deal ${pct(T.improvedDrains.dmg[p])} more.`,
  improvedBaneOfAgony: (p) => `Bane of Agony deals ${pct(T.improvedBaneOfAgony.dot[p])} more.`,
  amplifyCurse: () => 'Learn Amplify Curse: your next Bane of Agony deals 50% more.',
  pandemic: (p) => `Your shadow damage over time crits for ${pct(T.pandemic.critBonus[p])} more bonus damage.`,
  malevolence: (p) => `+${T.malevolence.critPct[p]}% crit with your shadow spells and your Succubus\'s Lash of Pain.`,
  nightfall: (p) => `Corruption\'s and Wrack\'s ticks have a ${pct(T.nightfall.chance[p])} chance to make your next Shadow Bolt instant.`,
  siphonLife: () => 'Learn Siphon Life.',
  soulSiphon: (p) => `Wrack, Drain Life and Drain Soul deal ${pct(T.soulSiphon.perEffect[p])} more per Corruption, Siphon Life and Bane of Agony of yours on the target.`,
  shadowMastery: (p) => `Shadow Bolt, Shadowburn, Death Coil and your shadow damage over time deal ${pct(T.shadowMastery.direct[p])} more.`,
  wrack: () => 'Learn Wrack: a channel that makes your Corruption, Siphon Life and Bane of Agony on the target tick twice as fast meanwhile.',
  improvedImp: (p) => `Firebolt deals ${pct(T.improvedImp.firebolt[p])} more.`,
  unholyPower: (p) => `Your demons deal ${pct(T.unholyPower.pet[p])} more damage.`,
  felVitality: (p) => `+${pct(T.felVitality.mana[p])} maximum mana.`,
  demonicEnergies: (p) => `Your demon gains ${pct(T.demonicEnergies.petShare[p])} of the mana your Life Tap gives you.`,
  demonicSacrifice: () => 'Sacrifice your demon: the Imp gives 15% more Shadow damage, the Succubus 15% more Fire damage.',
  decimation: (p) => `Soul Fire recharges ${pct(T.decimation.soulFireCd[p])} faster. Shadow Bolt and Searing Pain deal ${pct(T.decimation.dmg[p])} more, and below 35% health make Soul Fire faster and free of its shard.`,
  demonicBrand: (p) => `Searing Pain brands the target: your demon\'s next ${T.demonicBrand.charges[p]} hits on it deal extra damage.`,
  soulLink: () => 'You and your demon deal 3% more damage.',
  demonicKnowledge: (p) => `You and your demon gain spell damage equal to ${pct(T.demonicKnowledge.spellPowerPerLevel[p])} of your level.`,
  masterDemonologist: (p) => `With the Imp out you and it deal ${pct(T.masterDemonologist.dmg[p])} more Fire damage; with the Succubus, Shadow.`,
  demonicPact: () => 'Demonic Sacrifice\'s effect stays with another demon out.',
  improvedShadowBolt: (p) => `Shadow Bolt\'s crits make the target take ${pct(T.improvedShadowBolt.shadow[p])} more Shadow damage from you for 12 sec.`,
  bane: (p) => `Shadow Bolt, Immolate and Incinerate cast ${T.bane.cast[p]} sec faster, Soul Fire ${T.bane.soulFire[p]} sec.`,
  cataclysm: (p) => `Your Destruction spells cost ${pct(T.cataclysm.cost[p])} less mana.`,
  aftermath: (p) => `Immolate\'s first hit deals ${pct(T.aftermath.immolate[p])} more.`,
  ruin: (p) => `Your Destruction spells crit for ${pct(T.ruin.critBonus[p])} more bonus damage.`,
  shadowburn: () => 'Learn Shadowburn.',
  agonizingFlames: (p) => `Your Destruction spells deal ${pct(T.agonizingFlames.dmg[p])} more; Searing Pain crits ${T.agonizingFlames.searingCrit[p]}% more.`,
  conflagrate: () => 'Learn Conflagrate.',
  baneOfHavoc: () => 'Learn Bane of Havoc: while it is on a target, 15% of the damage you deal to your other targets is dealt to it too.',
  fireAndBrimstone: (p) => `Conflagrate crits ${T.fireAndBrimstone.conflagrateCrit[p]}% more.`,
  shadowAndFlame: (p) => `Conflagrate keeps Immolate ${pct(T.shadowAndFlame.keepImmolate[p])} of the time; Conflagrate and Shadowburn raise your Shadow and Fire damage ${pct(T.shadowAndFlame.buff[p])} for 20 sec.`,
  incinerate: () => 'Learn Incinerate.',
};
export const NO_DPS_EFFECT = new Set(['grimReach', 'soulHarvest', 'felConcentration', 'curseOfExhaustion', 'improvedHealthFunnel',
  'demonicEmbrace', 'demonicAegis', 'improvedVoidwalker', 'improvedSayaad', 'masterSummoner', 'felDomination', 'improvedFelhunter',
  'destructiveReach', 'moltenSkin', 'intensity', 'pyroclasm']);

const petTab = (spells) => ({ name: 'Pet', spells: [...PET_COMMAND_IDS.map((id) => ({ id, name: PET_COMMANDS[id].name, icon: PET_COMMANDS[id].icon })), ...spells] });
export const SPELLBOOK_TABS = [
  { name: 'General', spells: [
    { id: 'racial', name: 'Racial', icon: 'inv_misc_questionmark' }, { id: 'trinket1', name: 'Trinket 1', icon: 'inv_misc_questionmark' },
    { id: 'trinket2', name: 'Trinket 2', icon: 'inv_misc_questionmark' }, { id: 'weapon', name: 'Weapon', icon: 'inv_misc_questionmark' }, { id: 'swapWeapons', name: 'Swap Weapons', icon: 'inv_sword_27' }, { id: 'potion', name: 'Resource Potion', icon: 'inv_potion_76' }, { id: 'offensivePotion', name: 'Offensive Potion', icon: 'inv_potion_41' },
    { id: 'defensivePotion', name: 'Defensive Potion', icon: 'inv_potion_69' },
    { id: 'conjured', name: 'Demonic Rune', icon: 'inv_misc_rune_04' }, { id: 'explosive', name: 'Explosive', icon: 'spell_fire_selfdestruct' },
    { id: 'wand', name: 'Shoot', spellId: 5019, icon: 'ability_shootwand' },
  ] },
  { name: 'Affliction', spells: [
    { id: 'corruption', name: 'Corruption', spellId: 11672, icon: 'spell_shadow_abominationexplosion' },
    { id: 'baneOfAgony', name: 'Bane of Agony', spellId: 11713, icon: 'spell_shadow_curseofsargeras' },
    { id: 'baneOfDoom', name: 'Bane of Doom', spellId: 603, icon: 'spell_shadow_auraofdarkness' },
    { id: 'curseOfElements', name: 'Curse of the Elements', spellId: 1311680, icon: 'warlock_curse_shadow' },
    { id: 'curseOfRecklessness', name: 'Curse of Recklessness', spellId: 11717, icon: 'spell_shadow_unholystrength' },
    { id: 'curseOfWeakness', name: 'Curse of Weakness', spellId: 11708, icon: 'spell_shadow_curseofmannoroth' },
    { id: 'drainLife', name: 'Drain Life', spellId: 11700, icon: 'spell_shadow_lifedrain02' },
    { id: 'drainSoul', name: 'Drain Soul', spellId: 11675, icon: 'spell_shadow_haunting' },
    { id: 'siphonLife', name: 'Siphon Life', spellId: 18881, icon: 'spell_shadow_requiem', talent: 'siphonLife' },
    { id: 'wrack', name: 'Wrack', spellId: 1316697, icon: 'ability_deathknight_hemorrhagicfever', talent: 'wrack' },
    { id: 'amplifyCurse', name: 'Amplify Curse', spellId: 18288, icon: 'spell_shadow_contagion', talent: 'amplifyCurse' },
    { id: 'deathCoil', name: 'Death Coil', spellId: 17926, icon: 'spell_shadow_deathcoil' },
    { id: 'lifeTap', name: 'Life Tap', spellId: 11689, icon: 'spell_shadow_burningspirit' },
  ] },
  { name: 'Destruction', spells: [
    { id: 'shadowBolt', name: 'Shadow Bolt', spellId: 11661, icon: 'spell_shadow_shadowbolt' },
    { id: 'immolate', name: 'Immolate', spellId: 11668, icon: 'spell_fire_immolation' },
    { id: 'searingPain', name: 'Searing Pain', spellId: 17923, icon: 'spell_fire_soulburn' },
    { id: 'soulFire', name: 'Soul Fire', spellId: 17924, icon: 'spell_fire_fireball02' },
    { id: 'incinerate', name: 'Incinerate', spellId: 1293813, icon: 'spell_fire_burnout', talent: 'incinerate' },
    { id: 'conflagrate', name: 'Conflagrate', spellId: 18932, icon: 'spell_fire_fireball', talent: 'conflagrate' },
    { id: 'shadowburn', name: 'Shadowburn', spellId: 18871, icon: 'spell_shadow_scourgebuild', talent: 'shadowburn' },
    { id: 'baneOfHavoc', name: 'Bane of Havoc', spellId: 1225228, icon: 'ability_warlock_baneofhavoc', talent: 'baneOfHavoc' },
  ] },
  petTab([{ id: 'firebolt', name: 'Firebolt', icon: 'spell_fire_firebolt' }, { id: 'lashOfPain', name: 'Lash of Pain', icon: 'spell_shadow_curse' }]),
];
