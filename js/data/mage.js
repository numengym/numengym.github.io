// Mage data for WoW Forever. Numbers come from wowsims/forever (MIT, https://github.com/wowsims/forever):
//   sim/core/spelldata/spells_auto_gen.go  - spell damage (base points + points per level to 60), coefficients, cast
//                                            times, costs, cooldowns; talent rank curves (generatedCurves)
//   sim/mage/*.go                          - how the spells, procs and talents behave
// Values marked APPROX are not stated in wowsims and are read from the game files' class masks.
import { TALENT_TREE_DATA, TALENT_TREES } from './mage-talent-tree.js';

export { TALENT_TREE_DATA, TALENT_TREES };

export const SPELL_MISS = 0.17;     // a level 63 boss (sim/core/target.go spellMissChance)
export const SPELL_CRIT_BONUS = 0.5; // a spell crit deals 150%; crit damage talents raise the bonus
export const MAGE_GCD = 1.5;

// The wowsims presets (ui/specs/mage/dps/presets.ts).
export const DEFAULT_TALENTS = '050205203100311531-53-0533';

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
  arcaneResilience: { armorPerInt: curve(0.25, 0.5, 0.75) },   // 28574: armor from Intellect
  arcaneGeometry: { yards: curve(3, 6) },                      // 11247: Arcane spells' range
  flameThrowing: { yards: curve(3, 6) },                       // 11100: Fire spells' range
  frostWarding: { iceBarrier: curve(0.1, 0.2) },               // 11189 effect 3: Ice Barrier's absorb
  arcticReach: { range: curve(0.1, 0.2) },                     // 16757: Frostbolt, Blizzard, Ice Lance; Cone of Cold's reach
  missileBarrage: { chance: curve(0.2, 0.4) },                       // 400588: Arcane Blast; half for Fireball, Frostbolt, Arcane Wrath
  arcaneConcentration: { chance: curve(0.02, 0.04, 0.06, 0.08, 0.1), icd: 1 }, // 11213: Clearcasting on a damage spell's hit (Arcane Missiles' channel start and missiles share it, a sixth each: wowsims 5ad9515; Flamestrike's ground ticks too), 1 s ICD
  arcaneImpact: { critPct: curve(2, 4, 6) },                         // 11242: arcane spells
  arcaneMeditation: { casting: curve(0.17, 0.33, 0.5) },             // 18462: regen while casting
  arcaneMind: { int: curve(0.02, 0.04, 0.06, 0.08, 0.1), critBonus: curve(0.2, 0.4, 0.6, 0.8, 1) }, // 11232
  wandSpecialization: { dmg: curve(0.13, 0.25) },               // 6057: the wand's damage (APPROX: the priest's ranks)
  arcaneInstability: { dmg: curve(0.01, 0.02, 0.03), critPct: curve(1, 2, 3) }, // 15058
  improvedFireBlast: { cd: curve(1, 2) },                            // 11078: Fire Blast's cooldown
  incineration: { critPct: curve(2, 4, 6, 8, 10) },                  // 18459: Fire Blast, Scorch, Arcane Blast
  accelerant: { cast: curve(0.1, 0.2, 0.3, 0.4, 0.5) },              // 11069: Fireball and Arcane Wrath cast faster
  ignite: { share: curve(0.08, 0.16, 0.24, 0.32, 0.4), duration: 4, period: 2 }, // 11119 / 412538
  improvedScorch: { chance: curve(0.33, 0.67, 1), perStack: 0.03, maxStacks: 5, duration: 30 }, // 11095 / 22959
  masterOfElements: { refund: curve(0.1, 0.2, 0.3) },                // 29074: a Fire or Frost crit refunds the base cost
  criticalMass: { critPct: curve(2, 4, 6) },                         // 11115: Fire spells
  improvedFlamestrike: { critPct: curve(5, 10, 15) },                // 11108: Flamestrike
  improvedFrostNova: { cd: curve(2, 4) },                            // 11165: Frost Nova's cooldown
  improvedBlizzard: { slow: curve(0.15, 0.25, 0.4) },                // 11185: Blizzard chills (a Chill effect)
  firePower: { perEffect: curve(0.01, 0.02, 0.03), maxEffects: 4 },  // 11124: per Fire effect on the target
  // 11210: the target's resistance to your spells lower (Spell Piercing); a boss's resistance is 0, so it turns into bonus
  // damage (wowsims spell_resistances.go, the average of the roll: P / (P + 8 * 60 + 19)).
  arcaneSubtlety: { piercing: curve(7.5, 15) },
  improvedFrostbolt: { cast: curve(0.1, 0.2, 0.3, 0.4, 0.5) },       // 11070
  precision: { hitPct: curve(2, 4, 6) },                             // 29438: every spell
  iceShards: { critBonus: curve(0.2, 0.4, 0.6, 0.8, 1) },            // 11207: Frost spells
  frostbite: { chance: curve(0.05, 0.1, 0.15) },                     // 11071: Fingers of Frost from a Chill
  frostChanneling: { cost: curve(0.05, 0.1, 0.15) },                 // 11160: Frost spells
  shatter: { critPct: curve(17, 33, 50) },                           // 11170: against a Frozen target
  improvedConeOfCold: { dmg: curve(0.12, 0.23, 0.35) },              // 11190
  fingersOfFrost: { charges: curve(1, 2), chance: 0.15, duration: 15 }, // 400647 / 400669
  wintersChill: { chance: curve(0.2, 0.4, 0.6, 0.8, 1), perStack: 0.2, coefPerStack: 0.07, maxStacks: 5, duration: 15 }, // 11180 / 12579
};

// Spells. school; castTime / channel in seconds; cost in mana (costPct: of base mana); base: damage at level 60
// (base points + points per level), variance: the roll's spread around it; coef: spell power coefficient; speed:
// travel speed in yards per second. chill: a Chill effect (Fingers of Frost, Winter's Chill).
export const ABILITIES = {
  // 10181 (Rank 10, the last trainer rank): 3 s, 260 mana, 386 + 2.9 x 4 levels, 81.4% of spell power.
  frostbolt: { name: 'Frostbolt', spellId: 10181, icon: 'spell_frost_frostbolt02', key: '1', school: 'frost', binary: true, castTime: 3, cost: 260, base: 397.6, variance: 0.0762, coef: 0.814, speed: 28, chill: true, gcd: true, spell: true },
  // 10151 (Rank 11): 3.5 s, 395 mana, 510 (hotfix 2026-12-22, wowsims fc562e6; was 451), 100%; burns for 14 every 2 s for 8 s.
  fireball: { name: 'Fireball', spellId: 10151, icon: 'spell_fire_flamebolt', key: '1', school: 'fire', castTime: 3.5, cost: 395, base: 510, variance: 0.2414, coef: 1, speed: 24, dot: { tick: 14, period: 2, ticks: 4 }, gcd: true, spell: true },
  // 1237313 (Rank 3): Fire and Frost, 3 s, 370 mana: 292 (15% spread) + 81.4% of spell power, then 19 every 3 s for 9 s; a
  // Chill (Fingers of Frost), a Fire spell for Ignite, Heating Up and Fire Power (frostfire_bolt.go).
  frostfireBolt: { name: 'Frostfire Bolt', spellId: 1237313, icon: 'ability_mage_frostfirebolt', key: '', school: 'frostfire', binary: true, castTime: 3, cost: 370, base: 292, variance: 0.1534, coef: 0.814, speed: 24, dot: { tick: 19, period: 3, ticks: 3 }, chill: true, gcd: true, spell: true },
  // 10207 (Rank 7): 1.5 s, 150 mana, 199 + 1.9 x 2 levels (hotfix 2026-12-22, wowsims fc562e6; was 181), 42.9%.
  scorch: { name: 'Scorch', spellId: 10207, icon: 'spell_fire_soulburn', key: '2', school: 'fire', castTime: 1.5, cost: 150, base: 202.8, variance: 0.1654, coef: 0.429, gcd: true, spell: true },
  // 10199 (Rank 7): instant, 8 s cooldown, 340 mana, 477 + 3.3 x 5 levels (hotfix 2026-12-22, wowsims fc562e6; was 453), 42.9%.
  fireBlast: { name: 'Fire Blast', spellId: 10199, icon: 'spell_fire_fireball', key: '3', school: 'fire', cost: 340, cd: 8, base: 493.5, variance: 0.166, coef: 0.429, gcd: true, spell: true },
  // 18809 (Rank 8, talent): 6 s, 440 mana, 647 (hotfix 2026-12-22, wowsims fc562e6; was 583), 100%; 53 + 15% of spell power every 3 s for 12 s.
  pyroblast: { name: 'Pyroblast', spellId: 18809, icon: 'spell_fire_fireball02', key: '4', school: 'fire', castTime: 6, cost: 440, base: 647, variance: 0.2167, coef: 1, speed: 24, dot: { tick: 53, coef: 0.15, period: 3, ticks: 4 }, talent: 'pyroblast', gcd: true, spell: true },
  // 1239700 (Rank 5, talent): 1.5 s, 15% of base mana (+175% per Arcane Charge), 269 (hotfix 2026-12-22, wowsims fc562e6; was 236), 42.9%; adds an Arcane Charge.
  arcaneBlast: { name: 'Arcane Blast', spellId: 1239700, icon: 'spell_arcane_blast', key: '2', school: 'arcane', castTime: 1.5, costPct: 0.15, base: 269, variance: 0.151, coef: 0.429, talent: 'arcaneBlast', gcd: true, spell: true },
  // 10212 (Rank 7): a 5 s channel, 595 mana, a missile (10274) every second of 193 + 4 levels (hotfix 2026-12-22, wowsims fc562e6; was 175), 28.6% of spell power, flying at 20 yd/s.
  arcaneMissiles: { name: 'Arcane Missiles', spellId: 10212, icon: 'spell_nature_starfall', key: '5', school: 'arcane', channel: 5, ticks: 5, cost: 595, base: 197, coef: 0.286, speed: 20, gcd: true, spell: true },
  // 1326082 (Rank 4, talent): 3.5 s, 6 s cooldown, 395 mana, 537 (hotfix 2026-12-22, wowsims fc562e6; was 451), 100%, plus 5% of your maximum mana as spell power.
  arcaneWrath: { name: 'Arcane Wrath', spellId: 1326082, icon: 'ability_mage_netherwindpresence', key: '3', school: 'arcane', binary: true, castTime: 3.5, cd: 6, cost: 395, base: 537, variance: 0.201, coef: 1, manaShare: 0.05, speed: 24, talent: 'arcaneWrath', gcd: true, spell: true },
  // 10161 (Rank 5): instant, 10 s cooldown, 555 mana, 343, 12.9%, to every enemy within 10 yards in front.
  coneOfCold: { name: 'Cone of Cold', spellId: 10161, icon: 'spell_frost_glacier', key: 'Q', school: 'frost', binary: true, cost: 555, cd: 10, base: 343, variance: 0.0857, coef: 0.129, range: 10, chill: true, gcd: true, spell: true },
  // 1240047 (Rank 6, talent): instant, 160 mana, 149, 11.5% (measured in game, EV-0171, wowsims 543cc30, e017193; was TBC's 1/7);
  // 300% more against a Frozen target and an 8 s cooldown on Fire Blast's category 19 (hotfix 113531, wowsims 5508974).
  iceLance: { name: 'Ice Lance', spellId: 1240047, icon: 'spell_frost_frostblast', key: 'E', school: 'frost', binary: true, cost: 160, base: 148.6, variance: 0.1667, coef: 0.115, frozen: 4, cd: 8, speed: 38, talent: 'iceLance', gcd: true, spell: true },
  // 12042 (talent): 3 min: 30% more spell damage and 30% more mana cost for 15 s.
  arcanePower: { name: 'Arcane Power', spellId: 12042, icon: 'spell_nature_lightning', key: 'R', cost: 0, cd: 180, duration: 15, dmg: 0.3, costMore: 0.3, talent: 'arcanePower' },
  // 12043 (talent): 3 min from when it is spent: your next spell with a cast time is instant.
  presenceOfMind: { name: 'Presence of Mind', spellId: 12043, icon: 'spell_nature_enchantarmor', key: 'F', cost: 0, cd: 180, talent: 'presenceOfMind' },
  // 11129 (talent): 3 min from when it ends: each Fire hit adds 10% crit to your Fire spells until 3 of them crit.
  combustion: { name: 'Combustion', spellId: 11129, icon: 'spell_fire_sealoffire', key: 'T', cost: 0, cd: 180, charges: 3, critPerStack: 10, talent: 'combustion' },
  // 12472 (talent): 10 min: finishes the cooldowns of your Frost spells (Cone of Cold, Ice Barrier).
  coldSnap: { name: 'Cold Snap', spellId: 12472, icon: 'spell_frost_wizardmark', key: 'G', cost: 0, cd: 600, talent: 'coldSnap' },
  // 13033 (Rank 4, talent): 30 s cooldown, 480 mana: a shield for 60 s; while it holds, Frost spells deal 3% more.
  iceBarrier: { name: 'Ice Barrier', spellId: 13033, icon: 'spell_ice_lament', key: 'Z', cost: 480, cd: 30, duration: 60, absorb: 811, absorbCoef: 0.1, frostDmg: 0.05, frigidPower: 0.15, talent: 'iceBarrier', gcd: true },
  // 12051: 8 min: an 8 s channel; your mana regenerates 16 times as fast, casting or not.
  evocation: { name: 'Evocation', spellId: 12051, icon: 'spell_nature_purge', key: 'V', cost: 0, cd: 480, channel: 8, ticks: 8, regen: 16, gcd: true },
  // The area spells (one target or many; ground: on the ground under your target).
  // 10202 (Rank 6): instant, 390 mana: 242 + 1.3 x 5 levels, 14.3%, to every enemy within 10 yards of you.
  arcaneExplosion: { name: 'Arcane Explosion', spellId: 10202, icon: 'spell_nature_wispsplode', key: '', school: 'arcane', cost: 390, base: 248.5, variance: 0.079, coef: 0.143, radius: 10, gcd: true, spell: true },
  // 13021 (Rank 5, talent): instant, 45 s cooldown, 545 mana: 493, 12.9%, within 10 yards of you; it dazes them.
  blastWave: { name: 'Blast Wave', spellId: 13021, icon: 'spell_holy_excorcism_02', key: '', school: 'fire', binary: true, cost: 545, cd: 45, base: 493, variance: 0.163, coef: 0.129, radius: 10, talent: 'blastWave', gcd: true, spell: true },
  // 10187 (Rank 6): an 8 s channel, 1400 mana: 146 + 4.2% of spell power to every enemy in the area each second
  // (1279949; the ticks can crit); with Improved Blizzard a Chill.
  blizzard: { name: 'Blizzard', spellId: 10187, icon: 'spell_frost_icestorm', key: '', school: 'frost', cost: 1400, channel: 8, ticks: 8, tick: 146, coef: 0.042, radius: 8, ground: true, gcd: true, spell: true },
  // 10216 (Rank 6): 3 s, 990 mana: 417 + 1.7 x 4 levels, 15.7%, in a 5 yard area, then 83 + 3.2% every 2 s for 8 s
  // there (1279990).
  flamestrike: { name: 'Flamestrike', spellId: 10216, icon: 'spell_fire_selfdestruct', key: '', school: 'fire', binary: true, castTime: 3, cost: 990, base: 423.8, variance: 0.2014, coef: 0.157, radius: 5, ground: true, burn: { tick: 83, coef: 0.032, period: 2, ticks: 4 }, gcd: true, spell: true },
  // 10230 (Rank 4): instant, 25 s cooldown, 145 mana: 73 + 0.5 x 5 levels, 2.9%, within 10 yards of you, and roots them
  // (a boss and the dummies are immune).
  frostNova: { name: 'Frost Nova', spellId: 10230, icon: 'spell_frost_frostnova', key: '', school: 'frost', binary: true, cost: 145, cd: 25, base: 75.5, variance: 0.1067, coef: 0.029, radius: 10, gcd: true, spell: true },
  // 11958 (talent): 5 min cooldown: 10 sec immune to all damage, and you can do nothing.
  iceBlock: { name: 'Ice Block', spellId: 11958, icon: 'spell_frost_frost', key: '', cost: 15, cd: 300, duration: 10, talent: 'iceBlock', gcd: true },
  // 1953: 15 s cooldown, 35% of base mana: you leap 20 yards ahead at once and shake off stuns and roots for 1 sec.
  blink: { name: 'Blink', spellId: 1953, icon: 'spell_arcane_blink', key: '', costPct: 0.35, cd: 15, leap: 20, duration: 1, gcd: true },
  // 22783 (Rank 3): 30 min: 50% of your mana regeneration continues while casting.
  mageArmor: { name: 'Mage Armor', spellId: 22783, icon: 'spell_magearmor', key: 'X', cost: 490, duration: 1800, casting: 0.5, gcd: true },
  // A Mana Ruby (10058): 1100 mana (±9%), 2 min cooldown shared with the other conjured items; one per fight.
  manaGem: { name: 'Mana Ruby', spellId: 10058, icon: 'inv_misc_gem_ruby_01', key: 'C', cost: 0, cd: 120, mana: 1100, variance: 0.18, once: true },
  trinket1: { name: 'Trinket 1', icon: 'inv_misc_questionmark', key: '7', cost: 0, item: 'trinket1' },
  trinket2: { name: 'Trinket 2', icon: 'inv_misc_questionmark', key: '8', cost: 0, item: 'trinket2' },
  weapon: { name: 'Weapon', icon: 'inv_misc_questionmark', key: '', cost: 0, item: 'weapon' },
  swapWeapons: { name: 'Swap Weapons', icon: 'inv_sword_27', key: '', cost: 0 },
  potion: { name: 'Resource Potion', icon: 'inv_potion_76', key: '9', cost: 0, item: 'potion' },
  offensivePotion: { name: 'Offensive Potion', icon: 'inv_potion_41', key: '', cost: 0, item: 'offensivePotion' },
  defensivePotion: { name: 'Defensive Potion', icon: 'inv_potion_69', key: '', cost: 0, item: 'defensivePotion' },
  explosive: { name: 'Explosive', icon: 'spell_fire_selfdestruct', key: '', cost: 0, item: 'explosive' },
  racial: { name: 'Racial', icon: 'inv_misc_questionmark', key: 'B', cost: 0, racial: true },
  // 5019: the wand's Shoot (classes/caster.js), off the global cooldown. APPROX: in Arcane; wowsims takes the wand's own school.
  wand: { name: 'Shoot', spellId: 5019, icon: 'ability_shootwand', key: '', cost: 0, school: 'arcane', range: 30, speed: 20, wand: true },
};

// The Fire effects Fire Power counts on a target.
export const FIRE_SCHOOLS = new Set(['fire']);
// Talent crit by spell: Critical Mass (Fire), Incineration (Fire Blast, Scorch, Arcane Blast, Ice Lance), Arcane Impact (Arcane).
export const CRITICAL_MASS = new Set(['fireball', 'fireBlast', 'scorch', 'pyroblast', 'frostfireBolt', 'flamestrike', 'blastWave']);
export const INCINERATION = new Set(['fireBlast', 'scorch', 'arcaneBlast', 'iceLance']);
// Missile Barrage procs (full chance off Arcane Blast, half off these).
export const BARRAGE_HALF = new Set(['fireball', 'frostbolt', 'arcaneWrath', 'frostfireBolt']);
// Heating Up stacks from these spells' crits (and every Fire Blast that lands).
export const HEATING_UP = new Set(['fireball', 'fireBlast', 'scorch', 'frostfireBolt']);

// Enchant Weapon - Revelation (8217, sim/common/forever/enchants.go): a direct spell landing without a crit (each missile,
// each Blizzard and Flamestrike ground tick; an area spell or tick once, on its first target) has the enchant's chance
// to give the mage's Revelation (1248808, 15 s, one charge): +100% crit on the spells its row names (class mask
// 547494642/32768/0/8: not Fireball, Frostfire Bolt or Pyroblast). The mage's charge goes as the cast completes, so every
// hit of that cast crits; a channel (Arcane Missiles, Blizzard) gives it to its next tick, which crits and spends it
// (wowsims cfc7119, EV-0149).
export const REVELATION = {
  trigger: 1248806, buff: 1248808, duration: 15,
  spells: new Set(['frostbolt', 'scorch', 'fireBlast', 'arcaneBlast', 'arcaneMissiles', 'arcaneWrath', 'coneOfCold', 'iceLance', 'arcaneExplosion', 'blastWave', 'blizzard', 'flamestrike', 'frostNova']),
};

export const ACTION_BAR = [
  ['frostbolt', 'fireball', 'frostfireBolt', 'arcaneBlast', 'arcaneMissiles', 'arcaneWrath', 'scorch', 'fireBlast', 'pyroblast', 'coneOfCold', 'iceLance', 'arcaneExplosion', 'blastWave', 'blizzard', 'flamestrike', 'frostNova'],
  ['arcanePower', 'presenceOfMind', 'combustion', 'coldSnap', 'iceBarrier', 'evocation', 'mageArmor', 'manaGem', 'blink', 'iceBlock', 'racial', 'trinket1', 'trinket2', 'weapon', 'swapWeapons', 'potion', 'offensivePotion', 'defensivePotion', 'explosive', 'wand'],
];
export const ALL_ACTIONS = ACTION_BAR.flat();

export const AURAS = {
  arcaneCharges: { name: 'Arcane Charges', icon: 'spell_arcane_arcanetorrent' },
  missileBarrage: { name: 'Missile Barrage', icon: 'ability_mage_missilebarrage' },
  clearcasting: { name: 'Clearcasting', icon: 'spell_shadow_manaburn' },
  heatingUp: { name: 'Heating Up', icon: 'spell_fire_firebolt' },
  fingersOfFrost: { name: 'Fingers of Frost', icon: 'ability_mage_wintersgrasp' },
  arcanePower: { name: 'Arcane Power', icon: 'spell_nature_lightning' },
  presenceOfMind: { name: 'Presence of Mind', icon: 'spell_nature_enchantarmor' },
  combustion: { name: 'Combustion', icon: 'spell_fire_sealoffire' },
  iceBarrier: { name: 'Ice Barrier', icon: 'spell_ice_lament' },
  frigidPower: { name: 'Frigid Power', icon: 'ability_creature_cursed_05' },
  mageArmor: { name: 'Mage Armor', icon: 'spell_magearmor' },
  evocation: { name: 'Evocation', icon: 'spell_nature_purge' },
  blink: { name: 'Blink', icon: 'spell_arcane_blink' },
  revelation: { name: 'Revelation', icon: 'inv_misc_note_01' },
  iceBlock: { name: 'Ice Block', icon: 'spell_frost_frost' },
};

export const METER_NAMES = { fireballDot: 'Fireball (DoT)', pyroblastDot: 'Pyroblast (DoT)', ignite: 'Ignite' };
export const METER_ICONS = { fireballDot: 'spell_fire_flamebolt', pyroblastDot: 'spell_fire_fireball02', ignite: 'spell_fire_incinerate' };
export const THREAT_NAMES = {};

// The wowsims Preraid gear set (ui/specs/mage/dps/gear_sets/preraid.gear.json, enchanted; one set for both factions since
// e1d9ac4 / 6f84ef1), used by every preset: since 7db34b7 / 382e3c4 a one-handed Sageblade (22383) with Revelation and
// Therazane's Touch (19315) in place of the two-hander 19102; since fe03f11 (PR #1466) the off hand enchanted, with Wisdom
// (7661) since cfb8408 (Superior Intellect, 7659, is not to be had in phase 1).
export const GEAR = [
  { id: 226935, enchant: 2543 }, { id: 22403, enchant: 8218 }, { id: 226936 }, { id: 272411 }, { id: 14152, enchant: 1893 },
  { id: 226929, enchant: 7665 }, { id: 226930, enchant: 7647 }, { id: 18405 }, { id: 226933, enchant: 2543 },
  { id: 226931, enchant: 8492 }, { id: 272406 }, { id: 12543 }, { id: 22268 }, { id: 13968 }, { id: 22383, enchant: 8217 }, { id: 19315, enchant: 7661 },
  { id: 13938 },
];
// The wowsims Fire Preraid gear set (ui/specs/mage/dps/gear_sets/preraidFire.gear.json, wowsims d3cdcc5 / PR #1094),
// the Fire build's own since then: the Elemental Mage Staff (944) with Spellblasting, Rugged Armor Kits on chest and
// hands, Mindtap Talisman (22339) and Rune of Arcane Power (272438), no off hand.
export const FIRE_GEAR = [
  { id: 226935, enchant: 2544 }, { id: 22403, enchant: 8218 }, { id: 226936 }, { id: 272411 }, { id: 14152, enchant: 8492 },
  { id: 226929, enchant: 7665 }, { id: 226930, enchant: 8492 }, { id: 18405 }, { id: 226933, enchant: 2544 },
  { id: 226931, enchant: 8492 }, { id: 272406 }, { id: 22339 }, { id: 272438 }, { id: 13968 }, { id: 944, enchant: 7662 }, {},
  { id: 13938 },
];
// The wowsims Frost Preraid gear set (ui/specs/mage/dps/gear_sets/preraidFrost.gear.json, wowsims 96b6a47 / PR #1111),
// both Frost builds' own since then: the Fire set with Enchant Gloves - Minor Haste (931; Frost Power, 2615, until
// wowsims cfb8408, as phase 1 does not hold it) on the hands and the Wand of Biting Cold (19108) in place of the
// Bonecreeper Stylus.
export const FROST_GEAR = [
  { id: 226935, enchant: 2543 }, { id: 22403, enchant: 8218 }, { id: 226936 }, { id: 272411 }, { id: 14152, enchant: 8492 },
  { id: 226929, enchant: 7665 }, { id: 226930, enchant: 931 }, { id: 18405 }, { id: 226933, enchant: 2544 },
  { id: 226931, enchant: 8492 }, { id: 272406 }, { id: 22339 }, { id: 272438 }, { id: 13968 }, { id: 944, enchant: 7662 }, {},
  { id: 19108 },
];
// The wowsims Raid gear sets (ui/specs/mage/dps/gear_sets/raidArcane|raidFire|raidFrost.gear.json, wowsims f098315 /
// PR #1563), every build's gear since then: the Manaflare set (280450-280455) with King's Covenant, Astral Veil, Band of
// the Bound Wyrm, Prism of Duality and the Wand of Forgotten Wails. Arcane (Arcane, Arcane Fire) since wowsims c60c6e2
// takes the staff 278229 (Enchant Staff 7662) with 278270, 280208, 278520 and 272438 in place of the Sageblade with
// Ancient Cornerstone Grimoire, 278539, 278210, 278389 and 22268; Fire (Fire, FFB) and Frost kept the Elemental Mage
// Staff, Frost on Dryad's Wrist Bindings, Webwoven Sash and Manaflare Pants with Minor Haste gloves. Finalised in
// wowsims f0e2e50 (#1689): every set takes Signet of Darkhallow (278981) for ring 272406; Fire takes Arcane's 278270,
// 278520 and Soulrip Staff (278229) with Warden's Signet of Brilliance (275982); Frost takes Shockseed Amulet (278546),
// Cloak of Wild Majesty (280205), Arcane's bracers 280208, Belt of the Archmage (18405), both rings 275982 and 278981,
// and Key to the Kingdom (228166, Enchant Staff 7662). Fire since wowsims 88ddeb4 (#1756): Deepburn Mantle (278946),
// Robe of the Archmage (14152), Gloves of Distant Self (278971), Wildweave Pants (278389) and Band of the Bound Wyrm
// (278395) for the Manaflare shoulders, robe, gloves and pants and Warden's Signet of Brilliance. Since wowsims 7fa8182
// (#1779) Arcane wears Arcanum of Rapidity (2543) on head and legs, Frost on the head, in the Preraid sets too; Fire keeps
// Arcanum of Focus (2544).
export const RAID_GEAR = [
  { id: 280455, enchant: 2543 }, { id: 278495, enchant: 8218 }, { id: 280454 }, { id: 278270 }, { id: 280450, enchant: 1893 },
  { id: 280208, enchant: 7665 }, { id: 280451, enchant: 7647 }, { id: 18405 }, { id: 278520, enchant: 2543 },
  { id: 280452, enchant: 8492 }, { id: 278981 }, { id: 278395 }, { id: 272438 }, { id: 278304 }, { id: 278229, enchant: 7662 }, {},
  { id: 278226 },
];
export const RAID_FIRE_GEAR = [
  { id: 280455, enchant: 2544 }, { id: 278495, enchant: 8218 }, { id: 278946 }, { id: 278270 }, { id: 14152, enchant: 8492 },
  { id: 279047, enchant: 7665 }, { id: 278971, enchant: 8492 }, { id: 18405 }, { id: 278389, enchant: 2544 },
  { id: 280452, enchant: 8492 }, { id: 278981 }, { id: 278395 }, { id: 272438 }, { id: 278304 }, { id: 278229, enchant: 7662 }, {},
  { id: 278226 },
];
export const RAID_FROST_GEAR = [
  { id: 280455, enchant: 2543 }, { id: 278546, enchant: 8218 }, { id: 280454 }, { id: 280205 }, { id: 14152, enchant: 8492 },
  { id: 280208, enchant: 7665 }, { id: 280451, enchant: 931 }, { id: 18405 }, { id: 280453, enchant: 2544 },
  { id: 280452, enchant: 8492 }, { id: 275982 }, { id: 278981 }, { id: 272438 }, { id: 278304 }, { id: 228166, enchant: 7662 }, {},
  { id: 278226 },
];

// The wowsims DefaultConsumables, raid buffs and debuffs for the mage, without its Scroll of Imbue Precision: a staff's
// scroll, which wowsims does not put on the Sageblade. Not modelled: a second Mana Spring Totem (wowsims has 2) and Mana
// Tide Totem. No Innervate either, as wowsims since d05f049.
export const CONSUMABLES = {
  flaskId: 13512, elixirIds: [13454, 250348, 250341, 250329], foodId: 13933, mhImbueId: 20750, resourcePotId: 13444, // Greater Mageblood, Elixir of the Phalanx, Lobster Stew and Wizard Oil since wowsims 57873e2
  extraIds: [277493], // Scroll of Cat Familiar (+12 Intellect) since wowsims #1739 (9617514)
  explosiveId: 277499, // Scroll of Greater Cryoblast (1302309: 400 Frost damage ±15%, 1 min) since wowsims 53fcc26 (#1758)
};
// The Frost builds take Scroll of Imbue Greater Frost (277501) on their staff (wowsims cba3250: Frost Incin and Frost
// Med, mhWeaponImbueId ScrollOfImbueGreaterFrost).
export const FROST_CONSUMABLES = { ...CONSUMABLES, mhWeaponImbueId: 277501 };
// The Fire and FFB builds take Scroll of Imbue Greater Flame (277500, +20 Fire spell power) (wowsims a0da6a2, #1228;
// FFB too since cba3250).
export const FIRE_CONSUMABLES = { ...CONSUMABLES, mhWeaponImbueId: 277500 };
export const RAID_BUFFS = { prayerOfSpirit: true, arcaneBrilliance: true, giftOfTheWild: true, prayerOfFortitude: true, moonkinAura: true };
export const PARTY_BUFFS = { manaSpringTotem: 1, darkInspiration: 5 }; // counts in wowsims (Dark Inspiration 5/5 as wowsims 630b5b6)
export const BUFFS = { greaterBlessingOfKings: true, greaterBlessingOfWisdom: 1 };
export const DEBUFFS = { curseOfElements: true, judgementOfWisdom: true };

// The wowsims mage talent presets (ui/specs/mage/dps/presets.ts), all eight in every mage spec's list as on the wowsims
// mage page (allSpecs): each is simmed with the spec's own gear and rotation.
export const BUILT_IN_BUILDS = [
  { id: 'arcane-frost', name: 'Deep Arcane (wowsims preset)', talents: '050205223101311531-5500003-003', playable: true, spec: 'arcane', allSpecs: true },
  { id: 'arcane-fire', name: 'Arcane Fire (wowsims preset)', talents: '050205203100311531-525000012001-003', playable: true, spec: 'arcaneFire', allSpecs: true },
  { id: 'ffb', name: 'FFB (wowsims preset)', talents: '-5550000123011303-2035010311013002', playable: true, spec: 'ffb', allSpecs: true },
  { id: 'fire', name: 'Fire (wowsims preset)', talents: '0502052001001-55500001230133031-003', playable: true, spec: 'fire', allSpecs: true },
  // The two Skyborne Fire presets of 4 November (wowsims e53a0e5), for fights under / over 180 sec: Fire (wowsims
  // preset) with one point out of Accelerant, into Arcane Impact (LT 180) or a second Arcane Meditation (GT 180);
  // both on the Fire APL.
  { id: 'fire-skyborne-lt180', name: 'Fire Skyborne LT 180 (wowsims preset)', talents: '0502052011001-54500001230133031-003', playable: true, spec: 'fire', allSpecs: true },
  { id: 'fire-skyborne-gt180', name: 'Fire Skyborne GT 180 (wowsims preset)', talents: '0502052001002-54500001230133031-003', playable: true, spec: 'fire', allSpecs: true },
  // Frost's two presets of 31 October (wowsims 859cc0a): Frost Incin (Fire's Incineration; 3 points with 3 in Frost
  // Channeling since wowsims 53fcc26, #1758) and Frost Med (Arcane Meditation), both on the Frost APL.
  { id: 'frost-incin', name: 'Frost Incin (wowsims preset)', talents: '203205-3-053500031121331251', playable: true, spec: 'frost', allSpecs: true },
  { id: 'frost-med', name: 'Frost Med (wowsims preset)', talents: '2032250100003--053500001121331251', playable: true, spec: 'frost', allSpecs: true },
];

const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const T = TALENT;
export const TALENT_EFFECTS = {
  arcaneResilience: (p) => `Armor equal to ${pct(T.arcaneResilience.armorPerInt[p])} of your Intellect.`,
  arcaneGeometry: (p) => `Your Arcane spells reach ${T.arcaneGeometry.yards[p]} yards further.`,
  flameThrowing: (p) => `Your Fire spells reach ${T.flameThrowing.yards[p]} yards further.`,
  frostWarding: (p) => `Ice Barrier absorbs ${pct(T.frostWarding.iceBarrier[p])} more.`,
  arcticReach: (p) => `Frostbolt, Blizzard and Ice Lance reach ${pct(T.arcticReach.range[p])} further, and Cone of Cold ${pct(T.arcticReach.range[p])} wider.`,
  missileBarrage: (p) => `Arcane Blast has a ${pct(T.missileBarrage.chance[p])} chance (Fireball, Frostbolt and Arcane Wrath half that) to make your next Arcane Missiles free and twice as fast.`,
  arcaneConcentration: (p) => `A ${pct(T.arcaneConcentration.chance[p])} chance on a damage spell's hit (Arcane Missiles' start and its missiles share it, a sixth each; each Flamestrike burn tick too) to make your next spell free (Clearcasting). At most once a second.`,
  arcaneImpact: (p) => `+${T.arcaneImpact.critPct[p]}% crit with Arcane spells.`,
  arcaneBlast: () => 'Learn Arcane Blast: each cast adds an Arcane Charge (12% of your Intellect as spell power, Arcane Blast costs 100% more).',
  arcaneMeditation: (p) => `${pct(T.arcaneMeditation.casting[p])} of your mana regeneration continues while casting.`,
  arcaneWrath: () => 'Learn Arcane Wrath: 537 Arcane damage plus spell power and 5% of your maximum mana.',
  presenceOfMind: () => 'Learn Presence of Mind: your next spell with a cast time is instant.',
  arcaneMind: (p) => `+${pct(T.arcaneMind.int[p])} Intellect; your Arcane crits deal ${pct(T.arcaneMind.critBonus[p])} more bonus damage.`,
  wandSpecialization: (p) => `Your wand deals ${pct(T.wandSpecialization.dmg[p])} more damage.`,
  arcaneInstability: (p) => `Your spells deal ${pct(T.arcaneInstability.dmg[p])} more damage and crit ${T.arcaneInstability.critPct[p]}% more.`,
  arcanePower: () => 'Learn Arcane Power: 30% more damage and 30% more mana cost for 15 sec.',
  improvedFireBlast: (p) => `Fire Blast's cooldown is ${T.improvedFireBlast.cd[p]} sec shorter.`,
  incineration: (p) => `+${T.incineration.critPct[p]}% crit with Fire Blast, Scorch and Arcane Blast.`,
  accelerant: (p) => `Fireball and Arcane Wrath cast ${T.accelerant.cast[p]} sec faster.`,
  ignite: (p) => `Your Fire crits burn the target for ${pct(T.ignite.share[p])} of their damage over ${T.ignite.duration} sec.`,
  pyroblast: () => 'Learn Pyroblast.',
  improvedScorch: (p) => `Scorch has a ${pct(T.improvedScorch.chance[p])} chance to make the target take 3% more Fire damage from you, stacking to 5.`,
  heatingUp: () => 'Crits with Fireball, Fire Blast and Scorch (and every Fire Blast) stack Heating Up: each stack makes Pyroblast cast 25% faster.',
  masterOfElements: (p) => `Your Fire and Frost crits refund ${pct(T.masterOfElements.refund[p])} of the spell's base mana cost.`,
  arcaneSubtlety: (p) => `Targets resist your spells ${T.arcaneSubtlety.piercing[p]} less; a boss at 0 resistance takes it as bonus damage on hits, Pyroblast's ticks included, but not on other ticks.`,
  criticalMass: (p) => `+${T.criticalMass.critPct[p]}% crit with Fire spells.`,
  firePower: (p) => `Your Fire spells deal ${pct(T.firePower.perEffect[p])} more damage per Fire effect on the target, up to 4.`,
  combustion: () => 'Learn Combustion.',
  improvedFrostbolt: (p) => `Frostbolt casts ${T.improvedFrostbolt.cast[p]} sec faster.`,
  precision: (p) => `+${T.precision.hitPct[p]}% hit with spells.`,
  iceShards: (p) => `Your Frost crits deal ${pct(T.iceShards.critBonus[p])} more bonus damage.`,
  frostbite: (p) => `Your Chill effects have an extra ${pct(T.frostbite.chance[p])} chance to grant Fingers of Frost.`,
  frostChanneling: (p) => `Your Frost spells cost ${pct(T.frostChanneling.cost[p])} less mana.`,
  iceLance: () => 'Learn Ice Lance: four times the damage against a Frozen target; it shares an 8 sec cooldown with Fire Blast.',
  shatter: (p) => `+${T.shatter.critPct[p]}% crit against a Frozen target.`,
  improvedConeOfCold: (p) => `Cone of Cold deals ${pct(T.improvedConeOfCold.dmg[p])} more damage.`,
  coldSnap: () => 'Learn Cold Snap: finishes the cooldowns of your Frost spells.',
  fingersOfFrost: (p) => `Your Chill effects have a 15% chance to make your next ${T.fingersOfFrost.charges[p]} spells treat the target as Frozen.`,
  wintersChill: (p) => `Frostbolt has a ${pct(T.wintersChill.chance[p])} chance to stack Winter's Chill: your next Cone of Cold deals 20% more and gains 7% of your spell power per stack.`,
  improvedFlamestrike: (p) => `+${T.improvedFlamestrike.critPct[p]}% crit with Flamestrike.`,
  improvedFrostNova: (p) => `Frost Nova's cooldown is ${T.improvedFrostNova.cd[p]} sec shorter.`,
  improvedBlizzard: (p) => `Blizzard slows its targets by ${pct(T.improvedBlizzard.slow[p])}: a Chill effect.`,
  blastWave: () => 'Learn Blast Wave: Fire damage to every enemy within 10 yards of you.',
  iceBlock: () => 'Learn Ice Block: 10 sec immune to all damage.',
  iceBarrier: () => 'Learn Ice Barrier: a shield; while it holds your Frost spells deal 5% more, and Frigid Power 15% more for 1 min.',
};
export const NO_DPS_EFFECT = new Set(['improvedChanneling', 'magicAbsorption', 'arcaneResilience',
  'arcaneGeometry', 'arcaneShielding', 'improvedCounterspell', 'flameThrowing', 'impact', 'burningSoul', 'improvedFlamestrike',
  'improvedFireWard', 'frostWarding', 'permafrost', 'arcticReach']);

export const SPELLBOOK_TABS = [
  { name: 'General', spells: [
    { id: 'racial', name: 'Racial', icon: 'inv_misc_questionmark' }, { id: 'trinket1', name: 'Trinket 1', icon: 'inv_misc_questionmark' },
    { id: 'trinket2', name: 'Trinket 2', icon: 'inv_misc_questionmark' }, { id: 'weapon', name: 'Weapon', icon: 'inv_misc_questionmark' }, { id: 'swapWeapons', name: 'Swap Weapons', icon: 'inv_sword_27' }, { id: 'potion', name: 'Resource Potion', icon: 'inv_potion_76' }, { id: 'offensivePotion', name: 'Offensive Potion', icon: 'inv_potion_41' },
    { id: 'defensivePotion', name: 'Defensive Potion', icon: 'inv_potion_69' }, { id: 'explosive', name: 'Explosive', icon: 'spell_fire_selfdestruct' },
    { id: 'manaGem', name: 'Mana Ruby', icon: 'inv_misc_gem_ruby_01' }, { id: 'wand', name: 'Shoot', spellId: 5019, icon: 'ability_shootwand' },
  ] },
  { name: 'Arcane', spells: [
    { id: 'arcaneMissiles', name: 'Arcane Missiles', spellId: 10212, icon: 'spell_nature_starfall' },
    { id: 'evocation', name: 'Evocation', spellId: 12051, icon: 'spell_nature_purge' },
    { id: 'mageArmor', name: 'Mage Armor', spellId: 22783, icon: 'spell_magearmor' },
    { id: 'blink', name: 'Blink', spellId: 1953, icon: 'spell_arcane_blink' },
    { id: 'arcaneExplosion', name: 'Arcane Explosion', spellId: 10202, icon: 'spell_nature_wispsplode' },
    { id: 'arcaneBlast', name: 'Arcane Blast', spellId: 1239700, icon: 'spell_arcane_blast', talent: 'arcaneBlast' },
    { id: 'arcaneWrath', name: 'Arcane Wrath', spellId: 1326082, icon: 'ability_mage_netherwindpresence', talent: 'arcaneWrath' },
    { id: 'presenceOfMind', name: 'Presence of Mind', spellId: 12043, icon: 'spell_nature_enchantarmor', talent: 'presenceOfMind' },
    { id: 'arcanePower', name: 'Arcane Power', spellId: 12042, icon: 'spell_nature_lightning', talent: 'arcanePower' },
  ] },
  { name: 'Fire', spells: [
    { id: 'fireball', name: 'Fireball', spellId: 10151, icon: 'spell_fire_flamebolt' },
    { id: 'fireBlast', name: 'Fire Blast', spellId: 10199, icon: 'spell_fire_fireball' },
    { id: 'scorch', name: 'Scorch', spellId: 10207, icon: 'spell_fire_soulburn' },
    { id: 'pyroblast', name: 'Pyroblast', spellId: 18809, icon: 'spell_fire_fireball02', talent: 'pyroblast' },
    { id: 'frostfireBolt', name: 'Frostfire Bolt', spellId: 1237313, icon: 'ability_mage_frostfirebolt' },
    { id: 'combustion', name: 'Combustion', spellId: 11129, icon: 'spell_fire_sealoffire', talent: 'combustion' },
    { id: 'flamestrike', name: 'Flamestrike', spellId: 10216, icon: 'spell_fire_selfdestruct' },
    { id: 'blastWave', name: 'Blast Wave', spellId: 13021, icon: 'spell_holy_excorcism_02', talent: 'blastWave' },
  ] },
  { name: 'Frost', spells: [
    { id: 'frostbolt', name: 'Frostbolt', spellId: 10181, icon: 'spell_frost_frostbolt02' },
    { id: 'coneOfCold', name: 'Cone of Cold', spellId: 10161, icon: 'spell_frost_glacier' },
    { id: 'blizzard', name: 'Blizzard', spellId: 10187, icon: 'spell_frost_icestorm' },
    { id: 'frostNova', name: 'Frost Nova', spellId: 10230, icon: 'spell_frost_frostnova' },
    { id: 'iceBlock', name: 'Ice Block', spellId: 11958, icon: 'spell_frost_frost', talent: 'iceBlock' },
    { id: 'iceLance', name: 'Ice Lance', spellId: 1240047, icon: 'spell_frost_frostblast', talent: 'iceLance' },
    { id: 'coldSnap', name: 'Cold Snap', spellId: 12472, icon: 'spell_frost_wizardmark', talent: 'coldSnap' },
    { id: 'iceBarrier', name: 'Ice Barrier', spellId: 13033, icon: 'spell_ice_lament', talent: 'iceBarrier' },
  ] },
];
