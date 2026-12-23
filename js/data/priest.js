// Priest (Shadow) data for WoW Forever. Numbers come from wowsims/forever (MIT, https://github.com/wowsims/forever):
//   sim/core/spelldata/spells_auto_gen.go  - spell damage (base points + points per level to 60), coefficients, cast
//                                            times, costs, cooldowns; talent values at full rank
//   sim/priest/*.go                        - how the spells and talents behave
// Talent values per rank are the full-rank value spread evenly over the ranks (APPROX where wowsims reads a curve).
// The Smite build (Discipline and Holy) adds Smite, Holy Fire, Penance and Power Infusion. Not modelled: Vampiric Embrace (it heals the party; its line in the wowsims APL is switched off), the racial
// spells (Starshards, Shadowguard, Dark Sacrifice, Touch of Weakness), Shadow Word: Death's backlash on your own
// health, Holy Nova (three targets or more).
import { TALENT_TREE_DATA, TALENT_TREES } from './priest-talent-tree.js';

export { TALENT_TREE_DATA, TALENT_TREES };

export const SPELL_MISS = 0.17;      // a level 63 boss (sim/core/target.go spellMissChance)
export const SPELL_CRIT_BONUS = 0.5; // a spell crit deals 150%; Shadowform doubles the bonus for Shadow spells

// The wowsims Shadow preset (ui/specs/priest/dps/builds/testing.build.json).
export const DEFAULT_TALENTS = '00530200103-3-50042201251312051'; // wowsims defaults.siml (PR 1224, b3bdadc)

export function parseTalents(str) {
  const out = {};
  const trees = String(str || '').split('-');
  TALENT_TREES.forEach((names, t) => {
    const digits = trees[t] || '';
    names.forEach((name, i) => { out[name] = Number(digits[i] || 0); });
  });
  return out;
}

// Talent values per rank, index = rank. Percent values as fractions unless named Pct.
const curve = (...v) => [0, ...v];
const steps = (max, ranks) => curve(...Array.from({ length: ranks }, (_, i) => Math.round((max * (i + 1)) / ranks * 1e4) / 1e4));
export const TALENT = {
  holyBinding: { share: 0.5 },                                  // 1328569: Flash Heal on another heals you as well
  improvedRenew: { heal: curve(0.05, 0.1, 0.15) },              // 14908: Renew's ticks
  improvedPowerWordShield: { absorb: curve(0.07, 0.14, 0.2) },  // 14748
  improvedHealing: { cost: curve(0.05, 0.1, 0.15) },            // 14912: Heal, Greater Heal, Prayer of Mending
  litanyOfLight: { refund: curve(0.05, 0.1) },                  // 1317006: a heal after a different heal gives back its base cost's share
  spiritualGuidance: { dmg: curve(0.01, 0.03, 0.05, 0.06, 0.08), heal: curve(0.05, 0.1, 0.15, 0.2, 0.25) }, // 14901: from your Spirit
  spiritualHealing: { heal: curve(0.03, 0.07, 0.1) },           // 14898: your heals, not Power Word: Shield
  spellWarding: { taken: steps(0.1, 5) },                       // 27900: spell damage taken
  holyReach: { range: curve(0.1, 0.2) },                        // 27789: Smite's and Holy Fire's range
  twinDisciplines: { dmg: steps(0.05, 5) },                     // 1225132: Shadow Word: Pain, Mind Flay, Devouring Plague, Shadow Word: Death; Prayer of Mending's heal (wowsims 216650d)
  mentalStrength: { int: steps(0.1, 5) },                       // 18551: Intellect
  mentalAgility: { cost: steps(0.1, 3) },                       // 14520: instant spells
  meditation: { casting: steps(0.5, 3) },                       // 14521: regen while casting
  shadowFocus: { hitPct: steps(5, 5) },                         // 15260: Shadow spells
  improvedMindBlast: { cd: steps(2.5, 5) },                     // 15273: Mind Blast's cooldown
  improvedShadowWordPain: { ticks: curve(1, 2) },               // 15275: +3 / +6 sec
  shadowReach: { range: steps(0.2, 2) },                        // 17322: Shadow spells' range
  improvedMindFlay: { ramp: curve(0.18, 0.35) },                // 1225139: each tick more than the last (18/35% since build 71309, wowsims a04bfc5)
  darkInspiration: { spi: steps(0.15, 5), duration: 10 },       // 1326159 / 1326168: Mind Blast, a full Mind Flay
  shadowWeaving: { chance: steps(1, 3), perStack: 0.03, maxStacks: 5, duration: 15 }, // 15257 / 15258 (3% a stack since build 71309, wowsims a04bfc5)
  devouringContagion: { cost: steps(0.5, 2) },                  // 1309950: Devouring Plague
  earlyDemise: { critPct: steps(30, 2), health: curve(0.2, 0.2) }, // 1310076: Shadow Word: Death on a low target
  darkness: { dmg: steps(0.1, 5) },                             // 15259: Shadow damage
  powerInLight: { dmg: curve(0.02, 0.04, 0.06, 0.08, 0.1) },    // 1309969: Smite and Penance on a target with your Holy Fire or Shadow Word: Pain
  holyPrecision: { hitPct: curve(6, 12, 18) },                  // 1309957: Holy spells
  holySpecialization: { critPct: steps(5, 5) },                 // 14889: Holy spells
  divineFury: { cast: steps(0.5, 5) },                          // 18530: Smite's and Holy Fire's cast time
  searingLight: { dmg: curve(0.02, 0.05), holyPurpose: curve(0.05, 0.1), duration: 10 }, // 14909: Holy damage; a Holy Fire tick can make your next Holy Nova free (1284536)
  wandSpecialization: { dmg: curve(0.13, 0.25) },               // 14524: the wand's damage
};

// Spells. school; castTime / channel in seconds; cost in mana (costPct: of base mana); base: damage at level 60
// (base points + points per level), variance: the roll's spread; coef: spell power coefficient. dot: a periodic
// effect (tick damage, its coefficient, period, ticks); periodic ticks can crit (ATTR_EX_8_PERIODIC_CAN_CRIT).
export const ABILITIES = {
  // 10894 (Rank 8): instant, 470 mana: 127 + 20% of spell power every 3 s for 18 s.
  shadowWordPain: { name: 'Shadow Word: Pain', spellId: 10894, icon: 'spell_shadow_shadowwordpain', key: '1', school: 'shadow', cost: 470, dot: { tick: 127, coef: 0.2, period: 3, ticks: 6 }, instant: true, gcd: true, spell: true },
  // 10947 (Rank 9): 1.5 s, 8 s cooldown, 350 mana: 485 + 2.6 x 2 levels, 42.9%.
  mindBlast: { name: 'Mind Blast', spellId: 10947, icon: 'spell_shadow_unholyfrenzy', key: '2', school: 'shadow', castTime: 1.5, cd: 8, cost: 350, base: 490.2, variance: 0.0542, coef: 0.429, gcd: true, spell: true },
  // 18807 (Rank 6, talent): a 3 s channel, 205 mana, 20 yards: a tick a second of 130 + 16.7% of spell power.
  mindFlay: { name: 'Mind Flay', spellId: 18807, icon: 'spell_shadow_siphonmana', key: '3', school: 'shadow', binary: true, channel: 3, ticks: 3, cost: 205, tick: 130, coef: 0.167, range: 20, talent: 'mindFlay', gcd: true, spell: true },
  // 19280 (Rank 6): instant, 24 s cooldown, 985 mana: 106 + 10% of spell power every 3 s for 24 s; heals you as much.
  devouringPlague: { name: 'Devouring Plague', spellId: 19280, icon: 'spell_shadow_devouringplague', key: '4', school: 'shadow', cd: 24, cost: 985, dot: { tick: 106, coef: 0.1, period: 3, ticks: 8 }, instant: true, gcd: true, spell: true },
  // 1309636 (Rank 4): instant, 18 s cooldown, 340 mana: 448 + 2.5 x 4 levels, 42.9%; costs you 30% of your health.
  shadowWordDeath: { name: 'Shadow Word: Death', spellId: 1309636, icon: 'spell_shadow_demonicfortitude', key: '5', school: 'shadow', binary: true, cd: 18, cost: 340, base: 458, variance: 0.0605, coef: 0.429, instant: true, gcd: true, spell: true },
  // 10934 (Rank 8): 2.5 s, 280 mana: 170 + 1.3 x 5 levels, 71.4%.
  smite: { name: 'Smite', spellId: 10934, icon: 'spell_holy_holysmite', key: '', school: 'holy', castTime: 2.5, cost: 280, base: 176.5, variance: 0.112, coef: 0.714, divineFury: true, agility: true, gcd: true, spell: true },
  // 1004 (Rank 5), the Smite APL's below 20% mana: 140 mana, 81 + 1 x 5 levels.
  smiteR5: { name: 'Smite (Rank 5)', spellId: 1004, icon: 'spell_holy_holysmite', key: '', school: 'holy', castTime: 2.5, cost: 140, base: 86, variance: 0.125, coef: 0.714, divineFury: true, agility: true, gcd: true, spell: true },
  // 15261 (Rank 8): 3.5 s, 255 mana: 208, 75%; then 15 + 5% of spell power every 2 s for 10 s.
  holyFire: { name: 'Holy Fire', spellId: 15261, icon: 'spell_holy_searinglight', key: '', school: 'holy', castTime: 3.5, cost: 255, base: 208, variance: 0.2338, coef: 0.75, dot: { tick: 15, coef: 0.05, period: 2, ticks: 5 }, divineFury: true, agility: true, gcd: true, spell: true },
  // 15265 (Rank 5), the Smite APL's below 20% mana: 170 mana, 106 + 1.5 x 6 levels; 9 a tick (its tooltip says 13).
  holyFireR5: { name: 'Holy Fire (Rank 5)', spellId: 15265, icon: 'spell_holy_searinglight', key: '', school: 'holy', castTime: 3.5, cost: 170, base: 115, variance: 0.2338, coef: 0.75, dot: { tick: 9, coef: 0.05, period: 2, ticks: 5 }, divineFury: true, agility: true, gcd: true, spell: true },
  // 1316995 (Rank 4, talent): a 2 s channel, 12 s cooldown, 385 mana: a bolt at once and one a second, each 92 + 19%
  // of spell power (1316993). Shoot cuts it short.
  penance: { name: 'Penance', spellId: 1316995, icon: 'spell_holy_penance', key: '', school: 'holy', channel: 2, ticks: 2, cd: 12, cost: 385, bolt: 92, coef: 0.19, range: 36, talent: 'penance', gcd: true, spell: true },
  // 10060 (talent): 20% of base mana, 3 min cooldown, off the global cooldown: 20% more spell damage for 15 sec.
  powerInfusion: { name: 'Power Infusion', spellId: 10060, icon: 'spell_holy_powerinfusion', key: '', costPct: 0.2, cd: 180, duration: 15, dmg: 0.2, agility: true, talent: 'powerInfusion' },
  // 5019: the wand's auto shot, off the global cooldown (the Smite APL shoots below 10% mana): the wand's damage, which no
  // spell power raises, in its school (Fire: the build's Brilliant Wand); its bolt flies 20 yards a second.
  wand: { name: 'Shoot', spellId: 5019, icon: 'ability_shootwand', key: '', school: 'fire', range: 30, speed: 20, wand: true },
  // 27801 (Rank 6, talent): instant, 750 mana: 187, 10.7%, to every enemy within 10 yards of you; it causes no threat.
  holyNova: { name: 'Holy Nova', spellId: 27801, icon: 'spell_holy_holynova', key: '', school: 'holy', cost: 750, base: 187, variance: 0.1436, coef: 0.107, radius: 10, talent: 'holyNova', instant: true, gcd: true, spell: true },
  // 15286 (talent): instant, 30 s cooldown, 40 mana: for 30 sec your Shadow damage to the target heals you for 20% of it.
  // 15286 (push 114093): the party heals for 10% of the Shadow damage, the priest for 100% more of it: 20% (wowsims bbf77b7).
  vampiricEmbrace: { name: 'Vampiric Embrace', spellId: 15286, icon: 'spell_shadow_unsummonbuilding', key: '', school: 'shadow', cost: 40, cd: 30, duration: 30, heal: 0.2, talent: 'vampiricEmbrace', instant: true, gcd: true, spell: true },
  // The racial spells (wowsims priest.go: one race each).
  // 19305 (Rank 7, Night Elf): a 6 s channel, 30 s cooldown, 350 mana: 300 + 16.7% of spell power Arcane each second.
  starshards: { name: 'Starshards', spellId: 19305, icon: 'spell_arcane_starfire', key: '', school: 'arcane', cost: 350, cd: 30, channel: 6, ticks: 6, tick: 300, coef: 0.167, race: 'RaceNightElf', gcd: true, spell: true },
  // 2651 (Night Elf): 5 min cooldown, 3% of base mana: for 15 sec the next 3 attacks on you have 50% less chance to hit.
  elunesGrace: { name: "Elune's Grace", spellId: 2651, icon: 'spell_holy_elunesgrace', key: '', costPct: 0.03, cd: 300, duration: 15, charges: 3, miss: 0.5, race: 'RaceNightElf', gcd: true },
  // 19312 (Rank 6, Troll): 250 mana, 10 min: the next 3 attacks that land on you (once in 3.5 sec) take 96 + 26.7% of
  // spell power Shadow damage back (28382), with no threat.
  shadowguard: { name: 'Shadowguard', spellId: 19312, icon: 'spell_nature_lightningshield', key: '', school: 'shadow', cost: 250, duration: 600, charges: 3, icd: 3.5, strike: 96, coef: 0.267, race: 'RaceTroll', gcd: true },
  // 19285 (Rank 6, Troll): 240 mana: the target's attack power 204 lower for 2 min (as Demoralizing Shout: the larger counts).
  hexOfWeakness: { name: 'Hex of Weakness', spellId: 19285, icon: 'spell_shadow_fingerofdeath', key: '', school: 'shadow', cost: 240, duration: 120, apReduction: 204, race: 'RaceTroll', gcd: true, spell: true, instant: true },
  // 19266 (Rank 6, Undead): 195 mana, 10 min: the next attack that lands on you takes 56 + 10.7% of spell power Shadow
  // damage back (19254) and its attack power 204 lower for 2 min.
  touchOfWeakness: { name: 'Touch of Weakness', spellId: 19266, icon: 'spell_shadow_deadofnight', key: '', school: 'shadow', binary: true, cost: 195, duration: 600, strike: 56, coef: 0.107, apReduction: 204, weaken: 120, race: 'RaceUndead', gcd: true },
  // 1277328 (Rank 5, Undead): 10 min cooldown, free: every 3 s for 15 sec you lose 320 health and gain 320 mana plus a
  // fifth of your Spirit.
  darkSacrifice: { name: 'Dark Sacrifice', spellId: 1277328, icon: 'spell_shadow_lifedrain02', key: '', cost: 0, cd: 600, period: 3, ticks: 5, health: 320, mana: 320, race: 'RaceUndead', gcd: true },
  // 1277335 (Rank 5, Dwarf): 2 min cooldown, 225 mana: 289, 14.3%, to a humanoid (none of the trainer's targets).
  chastise: { name: 'Chastise', spellId: 1277335, icon: 'spell_holy_chastise', key: '', school: 'holy', cost: 225, cd: 120, base: 289, variance: 0.12, coef: 0.143, race: 'RaceDwarf', humanoidOnly: true, instant: true, gcd: true, spell: true },
  // 19243 (Rank 7, Dwarf): 10 min cooldown, free: heals you 1383 + 8.2 x 2 levels plus 42.9% of spell power.
  desperatePrayer: { name: 'Desperate Prayer', spellId: 19243, icon: 'spell_holy_restoration', key: '', cost: 0, cd: 600, heal: 1399.4, variance: 0.1649, coef: 0.429, race: 'RaceDwarf', gcd: true },
  // 15473 (talent): 40% of base mana: Shadow damage +10%, Shadow spells cost 50% less and crit for 200%, 15% less
  // damage taken. Up from the start (wowsims preShadowform).
  shadowform: { name: 'Shadowform', spellId: 15473, icon: 'spell_shadow_shadowform', key: 'X', costPct: 0.4, cd: 1.5, gcd: true, dmg: 0.1, costCut: 0.5, critBonusMult: 2, talent: 'shadowform' },
  // 14751 (talent): 3 min from when it is spent: your next spell is free and, if it is not periodic, crits 25% more.
  innerFocus: { name: 'Inner Focus', spellId: 14751, icon: 'spell_frost_windwalkon', key: 'R', cost: 0, cd: 180, critPct: 25, talent: 'innerFocus' },
  trinket1: { name: 'Trinket 1', icon: 'inv_misc_questionmark', key: '7', cost: 0, item: 'trinket1' },
  trinket2: { name: 'Trinket 2', icon: 'inv_misc_questionmark', key: '8', cost: 0, item: 'trinket2' },
  weapon: { name: 'Weapon', icon: 'inv_misc_questionmark', key: '', cost: 0, item: 'weapon' },
  swapWeapons: { name: 'Swap Weapons', icon: 'inv_sword_27', key: '', cost: 0 },
  potion: { name: 'Resource Potion', icon: 'inv_potion_76', key: '9', cost: 0, item: 'potion' },
  offensivePotion: { name: 'Offensive Potion', icon: 'inv_potion_41', key: '', cost: 0, item: 'offensivePotion' },
  defensivePotion: { name: 'Defensive Potion', icon: 'inv_potion_69', key: '', cost: 0, item: 'defensivePotion' },
  conjured: { name: 'Demonic Rune', icon: 'inv_misc_rune_04', key: '0', cost: 0, item: 'conjured' },
  racial: { name: 'Racial', icon: 'inv_misc_questionmark', key: 'B', cost: 0, racial: true },
};

// Enchant Weapon - Revelation (8217, sim/common/forever/enchants.go): a direct spell landing without a crit has the
// enchant's chance to give the priest's Revelation (1323377): the next of these spells is a sure crit (one charge, 15 s;
// a Mind Flay crits on every tick).
export const REVELATION = { trigger: 1248806, buff: 1323377, duration: 15, spells: new Set(['mindBlast', 'mindFlay', 'shadowWordDeath']) };

// Twin Disciplines: these spells' damage.
export const TWIN_DISCIPLINES = new Set(['shadowWordPain', 'mindFlay', 'devouringPlague', 'shadowWordDeath', 'penance']);
// Power in Light: these spells' damage on a target with your Holy Fire or Shadow Word: Pain.
export const POWER_IN_LIGHT = new Set(['smite', 'smiteR5', 'penance']);

export const ACTION_BAR = [
  ['shadowWordPain', 'mindBlast', 'mindFlay', 'devouringPlague', 'shadowWordDeath', 'smite', 'holyFire', 'penance', 'smiteR5', 'holyFireR5', 'wand'],
  ['holyNova', 'vampiricEmbrace', 'starshards', 'elunesGrace', 'shadowguard', 'hexOfWeakness', 'touchOfWeakness', 'darkSacrifice', 'chastise', 'desperatePrayer'],
  ['shadowform', 'innerFocus', 'powerInfusion', 'racial', 'trinket1', 'trinket2', 'weapon', 'swapWeapons', 'potion', 'offensivePotion', 'defensivePotion', 'conjured'],
];
export const ALL_ACTIONS = ACTION_BAR.flat();

export const AURAS = {
  holyPurpose: { name: 'Holy Purpose', icon: 'spell_holy_holynova' },
  shadowform: { name: 'Shadowform', icon: 'spell_shadow_shadowform' },
  innerFocus: { name: 'Inner Focus', icon: 'spell_frost_windwalkon' },
  darkInspiration: { name: 'Dark Inspiration', icon: 'spell_warlock_demonsoul' },
  revelation: { name: 'Revelation', icon: 'inv_misc_note_01' },
  powerInfusion: { name: 'Power Infusion', icon: 'spell_holy_powerinfusion' },
  elunesGrace: { name: "Elune's Grace", icon: 'spell_holy_elunesgrace' },
  shadowguard: { name: 'Shadowguard', icon: 'spell_nature_lightningshield' },
  touchOfWeakness: { name: 'Touch of Weakness', icon: 'spell_shadow_deadofnight' },
  darkSacrifice: { name: 'Dark Sacrifice', icon: 'spell_shadow_lifedrain02' },
};

export const METER_NAMES = {};
export const METER_ICONS = {};
export const THREAT_NAMES = {};

// The wowsims Phase 1 BiS Shadow gear (ui/specs/priest/dps/defaults.siml gear:, the default since wowsims 048dc29,
// #1718, in place of the Spellweaver's Turban set, now its Pre-Raid BiS preset; the slugs resolved by
// sim/siml/names.json): Crown of the Hollow Queen, Shockseed Amulet, Deepburn Mantle, Decayer's Drape, Robe of Withered
// Boughs, Bracers of the Unmade King, Gloves of Distant Self, Belt of the Archmage, Leggings of Overwhelming Power,
// Shriekstep Slippers, Warden's Signet of Brilliance (275982, 'brilliant_watchers_signet_ilvl65'), Signet of Darkhallow,
// Weakness Analyzer, Prism of Duality, Soulrip Staff with Spellblasting (7662), Wand of Forgotten Wails; no off-hand
// beside the staff. Enchanted as wowsims has them: Arcanum of Focus on head and legs, Spell Power on the neck, Mystic
// Rugged Armor Kits on chest, hands and feet, Greater Spellpower bracers; the rest bare.
export const GEAR = [
  { id: 278615, enchant: 2544 }, { id: 278546, enchant: 8218 }, { id: 278946 }, { id: 278270 }, { id: 278236, enchant: 8492 },
  { id: 280208, enchant: 7665 }, { id: 278971, enchant: 8492 }, { id: 18405 }, { id: 279495, enchant: 2544 },
  { id: 278463, enchant: 8492 }, { id: 275982 }, { id: 278981 }, { id: 272438 }, { id: 278304 }, { id: 278229, enchant: 7662 },
  {}, { id: 278226 },
];

// The build's consumables, raid buffs and debuffs.
export const CONSUMABLES = {
  // wowsims defaults.siml (PR 1224, b3bdadc): Baked Salmon, Wizard Oil, and Elixirs of Shadow Power, Greater Arcane,
  // Greater Mageblood, the Owl and Greater Fortitude.
  flaskId: 13512, foodId: 13935, conjuredId: 12662, mhImbueId: 20750, elixirIds: [9264, 13454, 250341, 250337, 250335],
  // The Major Spellblasting Potion, and the Major Mana Potion the APL drinks low on mana since wowsims 73b7c4c.
  offensivePotId: 250937, resourcePotId: 13444,
  extraIds: [8423], // Cerebral Cortex Compound since wowsims 572038d
};
export const RAID_BUFFS = { arcaneBrilliance: true, prayerOfSpirit: true, giftOfTheWild: true, prayerOfFortitude: true, moonkinAura: true };
export const PARTY_BUFFS = { manaSpringTotem: 1 }; // counts in wowsims
export const BUFFS = { greaterBlessingOfKings: true, greaterBlessingOfWisdom: 1 };
export const DEBUFFS = { judgementOfTheCrusader: 'TristateEffectRegular', judgementOfWisdom: true, curseOfElements: true };

export const BUILT_IN_BUILDS = [
  { id: 'shadow', name: 'Shadow (wowsims preset)', talents: DEFAULT_TALENTS, playable: true, spec: 'shadow' },
];

const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const T = TALENT;
export const TALENT_EFFECTS = {
  improvedRenew: (p) => `Renew heals ${pct(T.improvedRenew.heal[p])} more.`,
  improvedPowerWordShield: (p) => `Power Word: Shield absorbs ${pct(T.improvedPowerWordShield.absorb[p])} more.`,
  improvedHealing: (p) => `Heal, Greater Heal and Prayer of Mending cost ${pct(T.improvedHealing.cost[p])} less mana.`,
  litanyOfLight: (p) => `A heal after a different heal gives back ${pct(T.litanyOfLight.refund[p])} of its base mana cost.`,
  spiritualGuidance: (p) => `Healing power equal to ${pct(T.spiritualGuidance.heal[p])} of your Spirit, and spell damage equal to ${pct(T.spiritualGuidance.dmg[p])}.`,
  spiritualHealing: (p) => `Your heals heal ${pct(T.spiritualHealing.heal[p])} more.`,
  spellWarding: (p) => `You take ${pct(T.spellWarding.taken[p])} less spell damage.`,
  holyReach: (p) => `Smite and Holy Fire reach ${pct(T.holyReach.range[p])} further.`,
  prayerOfMending: () => 'Learn Prayer of Mending: a heal that jumps through the raid, 5 heals in all.',
  holyBinding: () => 'Your Flash Heal on someone else heals you for 50% as much.',
  twinDisciplines: (p) => `Shadow Word: Pain, Mind Flay, Devouring Plague and Shadow Word: Death deal ${pct(T.twinDisciplines.dmg[p])} more damage, and Prayer of Mending heals ${pct(T.twinDisciplines.dmg[p])} more.`,
  mentalStrength: (p) => `+${pct(T.mentalStrength.int[p])} Intellect.`,
  mentalAgility: (p) => `Your instant spells cost ${pct(T.mentalAgility.cost[p])} less mana.`,
  innerFocus: () => 'Learn Inner Focus: your next spell is free and crits 25% more.',
  meditation: (p) => `${pct(T.meditation.casting[p])} of your mana regeneration continues while casting.`,
  shadowFocus: (p) => `+${T.shadowFocus.hitPct[p]}% hit with Shadow spells.`,
  improvedMindBlast: (p) => `Mind Blast's cooldown is ${T.improvedMindBlast.cd[p]} sec shorter.`,
  improvedShadowWordPain: (p) => `Shadow Word: Pain lasts ${3 * T.improvedShadowWordPain.ticks[p]} sec longer.`,
  shadowReach: (p) => `Your Shadow spells reach ${pct(T.shadowReach.range[p])} farther.`,
  mindFlay: () => 'Learn Mind Flay.',
  improvedMindFlay: (p) => `Each tick of Mind Flay deals ${pct(T.improvedMindFlay.ramp[p])} more than the one before it.`,
  darkInspiration: (p) => `Mind Blast and a full Mind Flay raise your Spirit by ${pct(T.darkInspiration.spi[p])} for 10 sec.`,
  shadowWeaving: (p) => `Your Shadow spells have a ${pct(T.shadowWeaving.chance[p])} chance to make the target take ${pct(T.shadowWeaving.perStack)} more Shadow damage from you, stacking to ${T.shadowWeaving.maxStacks}.`,
  devouringContagion: (p) => `Devouring Plague costs ${pct(T.devouringContagion.cost[p])} less mana.`,
  earlyDemise: (p) => `Shadow Word: Death crits ${T.earlyDemise.critPct[p]}% more on a target at or below ${pct(T.earlyDemise.health[p])} health.`,
  darkness: (p) => `Your Shadow spells deal ${pct(T.darkness.dmg[p])} more damage.`,
  shadowform: () => 'Learn Shadowform: Shadow damage +10%, Shadow spells cost 50% less and crit for 200%.',
  powerInLight: (p) => `Smite and Penance deal ${pct(T.powerInLight.dmg[p])} more damage to a target with your Holy Fire or Shadow Word: Pain.`,
  holyPrecision: (p) => `+${T.holyPrecision.hitPct[p]}% hit with Holy spells.`,
  holySpecialization: (p) => `+${T.holySpecialization.critPct[p]}% crit with Holy spells.`,
  divineFury: (p) => `Smite, Holy Fire, Heal and Greater Heal cast ${T.divineFury.cast[p]} sec faster.`,
  searingLight: (p) => `Your Holy spells deal ${pct(T.searingLight.dmg[p])} more damage; each Holy Fire tick has a ${pct(T.searingLight.holyPurpose[p])} chance to make your next Holy Nova free.`,
  penance: () => 'Learn Penance: three bolts of Holy damage over 2 sec.',
  powerInfusion: () => 'Learn Power Infusion: 20% more spell damage for 15 sec.',
  holyNova: () => 'Learn Holy Nova: Holy damage to every enemy within 10 yards of you.',
  wandSpecialization: (p) => `Your wand deals ${pct(T.wandSpecialization.dmg[p])} more damage.`,
};
export const NO_DPS_EFFECT = new Set(['vampiricEmbrace','silentResolve', 'martyrdom', 'improvedPowerWordShield',
  'improvedInnerFire', 'improvedManaBurn', 'soulWarding', 'renewedHope', 'divineAegis', 'twilightFocus', 'improvedRenew',
  'spellWarding', 'blessedRecovery', 'inspiration', 'holyReach', 'improvedHealing',
  'holyBinding', 'litanyOfLight', 'spiritOfRedemption', 'spiritualGuidance', 'spiritualHealing', 'prayerOfMending', 'blackout', 'spiritTap',
  'improvedPsychicScream', 'vampiricEmbrace', 'silence']);

export const SPELLBOOK_TABS = [
  { name: 'General', spells: [
    { id: 'racial', name: 'Racial', icon: 'inv_misc_questionmark' }, { id: 'trinket1', name: 'Trinket 1', icon: 'inv_misc_questionmark' },
    { id: 'trinket2', name: 'Trinket 2', icon: 'inv_misc_questionmark' }, { id: 'weapon', name: 'Weapon', icon: 'inv_misc_questionmark' }, { id: 'swapWeapons', name: 'Swap Weapons', icon: 'inv_sword_27' }, { id: 'potion', name: 'Resource Potion', icon: 'inv_potion_76' }, { id: 'offensivePotion', name: 'Offensive Potion', icon: 'inv_potion_41' },
    { id: 'defensivePotion', name: 'Defensive Potion', icon: 'inv_potion_69' },
    { id: 'conjured', name: 'Demonic Rune', icon: 'inv_misc_rune_04' },
  ] },
  { name: 'Discipline', spells: [
    { id: 'innerFocus', name: 'Inner Focus', spellId: 14751, icon: 'spell_frost_windwalkon', talent: 'innerFocus' },
    { id: 'penance', name: 'Penance', spellId: 1316995, icon: 'spell_holy_penance', talent: 'penance' },
    { id: 'powerInfusion', name: 'Power Infusion', spellId: 10060, icon: 'spell_holy_powerinfusion', talent: 'powerInfusion' },
    { id: 'starshards', name: 'Starshards', spellId: 19305, icon: 'spell_arcane_starfire' },
    { id: 'elunesGrace', name: "Elune's Grace", spellId: 2651, icon: 'spell_holy_elunesgrace' },
    { id: 'shadowguard', name: 'Shadowguard', spellId: 19312, icon: 'spell_nature_lightningshield' },
    { id: 'hexOfWeakness', name: 'Hex of Weakness', spellId: 19285, icon: 'spell_shadow_fingerofdeath' },
    { id: 'touchOfWeakness', name: 'Touch of Weakness', spellId: 19266, icon: 'spell_shadow_deadofnight' },
    { id: 'darkSacrifice', name: 'Dark Sacrifice', spellId: 1277328, icon: 'spell_shadow_lifedrain02' },
    { id: 'chastise', name: 'Chastise', spellId: 1277335, icon: 'spell_holy_chastise' },
    { id: 'desperatePrayer', name: 'Desperate Prayer', spellId: 19243, icon: 'spell_holy_restoration' },
  ] },
  { name: 'Holy', spells: [
    { id: 'smite', name: 'Smite', spellId: 10934, icon: 'spell_holy_holysmite' },
    { id: 'smiteR5', name: 'Smite (Rank 5)', spellId: 1004, icon: 'spell_holy_holysmite' },
    { id: 'holyFire', name: 'Holy Fire', spellId: 15261, icon: 'spell_holy_searinglight' },
    { id: 'holyFireR5', name: 'Holy Fire (Rank 5)', spellId: 15265, icon: 'spell_holy_searinglight' },
    { id: 'wand', name: 'Shoot', spellId: 5019, icon: 'ability_shootwand' },
    { id: 'holyNova', name: 'Holy Nova', spellId: 27801, icon: 'spell_holy_holynova', talent: 'holyNova' },
  ] },
  { name: 'Shadow', spells: [
    { id: 'shadowWordPain', name: 'Shadow Word: Pain', spellId: 10894, icon: 'spell_shadow_shadowwordpain' },
    { id: 'mindBlast', name: 'Mind Blast', spellId: 10947, icon: 'spell_shadow_unholyfrenzy' },
    { id: 'devouringPlague', name: 'Devouring Plague', spellId: 19280, icon: 'spell_shadow_devouringplague' },
    { id: 'shadowWordDeath', name: 'Shadow Word: Death', spellId: 1309636, icon: 'spell_shadow_demonicfortitude' },
    { id: 'mindFlay', name: 'Mind Flay', spellId: 18807, icon: 'spell_shadow_siphonmana', talent: 'mindFlay' },
    { id: 'shadowform', name: 'Shadowform', spellId: 15473, icon: 'spell_shadow_shadowform', talent: 'shadowform' },
    { id: 'vampiricEmbrace', name: 'Vampiric Embrace', spellId: 15286, icon: 'spell_shadow_unsummonbuilding', talent: 'vampiricEmbrace' },
  ] },
];
