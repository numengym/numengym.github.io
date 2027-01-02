// The warrior specs the trainer plays. Each has its own saved character (gear, talents, consumables), keybinds,
// action bar layout and APL; switching the spec in the top bar swaps all of them.
import { DEFAULT_LOADOUT } from '../character.js';
import { WOWSIMS_PRESETS } from './wowsims-presets.js';
import { DEFAULT_APL, FURY_2H_APL } from './fury-apl.js';
import { ARMS_APL } from './arms-apl.js';
import { PROT_APL } from './prot-apl.js';
import { ROGUE_APL } from './rogue-apl.js';
import { CONSUMABLES as ROGUE_CONSUMABLES, GEAR as ROGUE_GEAR } from './rogue.js';
import { withVariables } from '../apl.js';
import { ARCANE_APL, FIRE_APL, FROST_APL } from './mage-apl.js';
import { ARCANE_FIRE_APL, DEMO_SHADOW_BRAND, FFB_APL, SMITE, SMITE_APL } from './wowsims-builds.js';
import * as MAGE from './mage.js';
import { HOLY_SHOCK_APL, PROT_PALADIN_APL, RET_APL } from './paladin-apl.js';
import * as PALADIN from './paladin.js';
import { SHADOW_APL } from './priest-apl.js';
import * as PRIEST from './priest.js';
import { ELEMENTAL_APL, ENHANCEMENT_APL } from './shaman-apl.js';
import * as SHAMAN from './shaman.js';
import { BALANCE_APL } from './druid-apl.js';
import { AFFLICTION_APL, DEMONOLOGY_APL, DEMO_SHADOW_BRAND_APL, DESTRUCTION_APL } from './warlock-apl.js';
import { BEAST_MASTERY_APL, MARKSMANSHIP_APL, SURVIVAL_APL } from './hunter-apl.js';
import { MELEE_APL, WEAVE_APL } from './hunter-weave-apl.js';
import * as HUNTER from './hunter.js';
import * as WARLOCK from './warlock.js';
import * as DRUID from './druid.js';
import { BEAR_APL, CAT_APL } from './feral-apl.js';
import * as FERAL from './feral.js';

// The warrior's defaults (js/character.js) with the raid buffs of wowsims' warrior DefaultRaidBuffs
// (ui/specs/warrior/shared/presets.ts), which took Grace of Air Totem.
const WARRIOR_LOADOUT = { ...DEFAULT_LOADOUT, raidBuffs: { ...DEFAULT_LOADOUT.raidBuffs, graceOfAirTotem: 1 } };

// The wowsims BiS Balanced Protection set (ui/specs/warrior/protection/gear_sets/bis_balanced.gear.json, wowsims
// 2ba0ebc, 9576f59): the Protection sim's default gear since then, all plate, from Hyjal Summit, the Barrow Deeps, Onyxia
// and phase 1 PvP, ranked there on DPS against TMI on Onyxia; the Glory set, Shattering Star Girdle, Mortal King
// Legguards, the Pre-BiS trinkets (Royal Seal of Eldre'Thalas, Adaptive Combat Assistant) and The Watchers' exalted ring.
// Amalgamation Splitter with Crusader and the Premier High Warlord's Shield Wall with a Thorium Shield Spike.
const PROT_GEAR = [
  { id: 280904, enchant: 1503 }, { id: 278475, enchant: 856 }, { id: 278297, enchant: 2486 }, { id: 278550, enchant: 7667 },
  { id: 280902, enchant: 8719 }, { id: 278549, enchant: 1886 }, { id: 280899, enchant: 2563 },
  { id: 278303 }, { id: 278486, enchant: 8719 }, { id: 280906, enchant: 8719 }, { id: 275981 }, { id: 278311 },
  { id: 18466 }, { id: 272437 }, { id: 280207, enchant: 1900 }, { id: 272591, enchant: 1704 }, { id: 278666 },
];

// The wowsims Pre-BiS Fury 2H set (no longer the preset since wowsims #1633; ui/specs/warrior/dps/gear_sets/prebis_fury_2h.gear.json, wowsims 6e1d3c6, f49c1c5,
// 02a36b0 #1162): the Pre-BiS Fury sources with Destiny, a sword, in place of the dual-wield pair (no known source; its
// Strength proc rate is a log fit, EV-0132); Battleborn Armbraces, the Battleboots of Heroism (Greater Agility), Hand of
// Justice (it beats Blackhand's Breadth on fights of 180 s and longer), Don Julio's Band and Bloodseeker, Alterac Valley
// rewards; the Agility necklace enchant (904, wowsims 5402938); Superior Strength (2563) on the gloves (wowsims 5ee9061).
// No longer among wowsims' presets since ce11849 (Fury 2H commented out in its UI): the fury2h spec starts in it from here.
export const PRE_BIS_FURY_2H_GEAR = [
  { id: 12640, enchant: 2543 }, { id: 15411, enchant: 904 }, { id: 22241 }, { id: 272414, enchant: 7667 },
  { id: 252484, enchant: 1891 }, { id: 13400, enchant: 1885 }, { id: 15063, enchant: 2563 },
  { id: 272403 }, { id: 15062, enchant: 2543 }, { id: 226857, enchant: 1887 }, { id: 272408 }, { id: 19325 },
  { id: 22321 }, { id: 11815 }, { id: 647, enchant: 1900 }, {}, { id: 19107 },
];

// The wowsims Pre-BiS Arms set (no longer the preset since wowsims #1633; ui/specs/warrior/dps/gear_sets/prebis_arms.gear.json): the Fury 2H set with Blackhand's
// Breadth in place of Hand of Justice (wowsims d809f22 #1162) and the Strength necklace enchant (856) in place of
// Agility (wowsims 5402938, bf6de8f). Destiny beats Arcanite Champion, the Blacksmithing craft, by 4 to 5 %. Superior
// Strength (2563) on the gloves since wowsims 5ee9061.
export const PRE_BIS_ARMS_GEAR = [
  { id: 12640, enchant: 2543 }, { id: 15411, enchant: 856 }, { id: 22241 }, { id: 272414, enchant: 7667 },
  { id: 252484, enchant: 1891 }, { id: 13400, enchant: 1885 }, { id: 15063, enchant: 2563 },
  { id: 272403 }, { id: 15062, enchant: 2543 }, { id: 226857, enchant: 1887 }, { id: 272408 }, { id: 19325 },
  { id: 22321 }, { id: 13965 }, { id: 647, enchant: 1900 }, {}, { id: 19107 },
];

// The wowsims BiS Fury 2H set (ui/specs/warrior/dps/gear_sets/bis_fury_2h.gear.json, BiSFury2HBuild, wowsims #1633,
// 91e6538 and 750c88b): the raid items of the BiS Fury set (js/data/warrior.js DEFAULT_GEAR) with Wyr'raendor, the
// Rotcleaver, an axe; Eskhandar's Pelt, Vest of the Lightless Sky and Grips of Fading Life for the hit the Fury set's
// dual wield needs elsewhere, the Agility necklace enchant (904).
const FURY_2H_GEAR = [
  { id: 278488, enchant: 2543 }, { id: 279498, enchant: 904 }, { id: 280903 }, { id: 18204, enchant: 7667 },
  { id: 278509, enchant: 1891 }, { id: 278977, enchant: 1885 }, { id: 278239, enchant: 8207 },
  { id: 278308 }, { id: 278486, enchant: 2543 }, { id: 280900, enchant: 1887 }, { id: 278311 }, { id: 280212 },
  { id: 22321 }, { id: 11815 }, { id: 278217, enchant: 1900 }, {}, { id: 278666 },
];

// The wowsims BiS Arms set (ui/specs/warrior/dps/gear_sets/bis_arms.gear.json, BiSArmsBuild, wowsims #1633, 1c79880
// and 750c88b): swords only, for Sword Specialization: the Premier High Warlord's Greatsword, with the Cloak of the
// Unerring and the Strength necklace enchant (856); otherwise the BiS Fury 2H set.
const ARMS_GEAR = [
  { id: 278488, enchant: 2543 }, { id: 279498, enchant: 856 }, { id: 280903 }, { id: 278412, enchant: 7667 },
  { id: 278509, enchant: 1891 }, { id: 278977, enchant: 1885 }, { id: 278239, enchant: 8207 },
  { id: 278308 }, { id: 278486, enchant: 2543 }, { id: 280900, enchant: 1887 }, { id: 278311 }, { id: 280212 },
  { id: 11815 }, { id: 22321 }, { id: 272604, enchant: 1900 }, {}, { id: 278666 },
];

// The rogue specs: wowsims has one rogue sim with its talent presets (ui/specs/rogue/dps/presets.ts); each spec here is
// a preset build with the gear set it is simmed with, and the "Direct APL" with Use Backstab off, as wowsims' simple
// rotation has it for these builds. The buffs and debuffs are the rogue sim's defaults (ui/specs/rogue/dps/spec.ts).
const ROGUE_LOADOUT = {
  ...DEFAULT_LOADOUT,
  classId: 'rogue',
  race: 'RaceHuman',
  consumables: ROGUE_CONSUMABLES,
  buffs: { greaterBlessingOfKings: true, greaterBlessingOfMight: 1 },
  raidBuffs: {
    giftOfTheWild: true, strengthOfEarthTotem: 1, windfuryTotem: true, battleShout: 1, leaderOfThePack: true, graceOfAirTotem: 1,
    prayerOfFortitude: true,
  },
  partyBuffs: {},
  // No Moonkin Aura, Faerie Fire or Armor Shatter since wowsims 5490222.
  debuffs: { curseOfRecklessness: true, giftOfArthas: true, sunderArmor: true, curseOfElements: true },
  trainer: { sunderHelp: false, warriors: 2 },
};
const ROGUE_BARS = (main) => ({ main, stances: [], cds: ['coldBlood', 'premeditation', 'vanish', 'preparation', 'bladeFlurry', 'adrenalineRush', 'kick', 'feint', 'evasion', 'stealth', 'exposeArmor', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'conjured'] });
// wowsims #1659 (9b825ea): the simple rotation's Use Slice and Dice follows Improved Slice and Dice at 3/3 (spec.ts
// derivedSettings), so here the switch reads the talent rank and follows the player's talents.
const withSliceAndDiceFromTalents = (apl) => ({
  ...apl,
  valueVariables: apl.valueVariables.map((v) => (v.name === 'Use Slice and Dice'
    ? { name: v.name, value: { cmp: { op: 'OpEq', lhs: { talentRank: { talentId: { spellId: 14165 } } }, rhs: { const: { val: '3' } } } } }
    : v)),
});
const ROGUE_SPEC_APL = withSliceAndDiceFromTalents(withVariables(ROGUE_APL, { 'Use Backstab': false }));
// wowsims #1659: Combat SS, Combat BS and Subtlety Death Mark take the "Deadly MH" settings, Deadly Poison IV on the main
// hand and Instant Poison VI on the off hand.
const ROGUE_DEADLY_MH = { ...ROGUE_CONSUMABLES, mhWeaponImbueId: ROGUE_CONSUMABLES.ohWeaponImbueId, ohWeaponImbueId: ROGUE_CONSUMABLES.mhWeaponImbueId };

// The mage specs: wowsims has one mage sim; each spec here is one of its preset builds (ui/specs/mage/dps/presets.ts) with
// its APL, on the wowsims Raid gear of its group (Arcane, Fire or Frost; Preraid until wowsims f098315), the wowsims default
// consumables, raid buffs and debuffs.
const MAGE_LOADOUT = {
  ...DEFAULT_LOADOUT,
  classId: 'mage',
  race: 'RaceGnome',
  items: MAGE.RAID_GEAR,
  consumables: MAGE.CONSUMABLES,
  buffs: MAGE.BUFFS,
  raidBuffs: MAGE.RAID_BUFFS,
  partyBuffs: MAGE.PARTY_BUFFS,
  debuffs: MAGE.DEBUFFS,
  trainer: { sunderHelp: false, warriors: 2 },
};
// The paladin specs: wowsims' Protection Paladin and Retribution Paladin sims with their preset talents and gear; Holy
// Shock is a Retribution preset build. Human, as the wowsims presets.
const PALADIN_LOADOUT = {
  ...DEFAULT_LOADOUT,
  classId: 'paladin',
  race: 'RaceHuman',
  buffs: PALADIN.BUFFS,
  raidBuffs: PALADIN.RAID_BUFFS,
  partyBuffs: PALADIN.PARTY_BUFFS,
  debuffs: PALADIN.DEBUFFS,
  trainer: { sunderHelp: false, warriors: 2 },
};
const PALADIN_BARS = (main, cds) => ({ main, stances: [], cds: [...cds, 'racial', 'trinket1', 'trinket2', 'weapon', 'potion', 'offensivePotion', 'defensivePotion', 'conjured'], auras: [...PALADIN.PALADIN_AURAS] });
const MAGE_BARS = (main) => ({ main, stances: [], cds: ['arcanePower', 'presenceOfMind', 'combustion', 'coldSnap', 'iceBarrier', 'evocation', 'mageArmor', 'manaGem', 'blink', 'iceBlock', 'frostNova', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'explosive'] });
// The priest: wowsims' Shadow defaults (ui/specs/priest/dps/defaults.siml, PR 1224), Human as there; its Phase 1 BiS
// gear since 048dc29 (#1718).
const PRIEST_LOADOUT = {
  ...DEFAULT_LOADOUT,
  classId: 'priest',
  race: 'RaceHuman',
  items: PRIEST.GEAR,
  consumables: PRIEST.CONSUMABLES,
  buffs: PRIEST.BUFFS,
  raidBuffs: PRIEST.RAID_BUFFS,
  partyBuffs: PRIEST.PARTY_BUFFS,
  debuffs: PRIEST.DEBUFFS,
  trainer: { sunderHelp: false, warriors: 2 },
};
// The shaman: wowsims' Elemental preset (ui/specs/shaman/elemental/defaults.siml since wowsims 2ec8399; Phase 1 BiS gear
// and the Mana Tide talents since 5ccdf7c), Windshaper Skyborne as there.
const SHAMAN_LOADOUT = {
  ...DEFAULT_LOADOUT,
  classId: 'shaman',
  race: 'RaceWindshaperSkyborne',
  items: SHAMAN.GEAR,
  consumables: SHAMAN.CONSUMABLES,
  buffs: SHAMAN.BUFFS,
  raidBuffs: SHAMAN.RAID_BUFFS,
  partyBuffs: SHAMAN.PARTY_BUFFS,
  debuffs: SHAMAN.DEBUFFS,
  trainer: { sunderHelp: false, warriors: 2 },
};
// The druid: wowsims' Balance preset (ui/specs/druid/balance/presets.ts), Night Elf (Balance itself is Windshaper
// Skyborne since wowsims PR 1216).
const DRUID_LOADOUT = {
  ...DEFAULT_LOADOUT,
  classId: 'druid',
  race: 'RaceNightElf',
  items: DRUID.GEAR,
  consumables: DRUID.CONSUMABLES,
  buffs: DRUID.BUFFS,
  raidBuffs: DRUID.RAID_BUFFS,
  partyBuffs: DRUID.PARTY_BUFFS,
  debuffs: DRUID.DEBUFFS,
  trainer: { sunderHelp: false, warriors: 2 },
};

// The Feral druid: wowsims' Feral Cat and Feral Bear presets (ui/specs/druid/feralcat/presets.ts, feralbear/presets.ts),
// Tauren as there (the Cat Night Elf since wowsims 4671652); the druid played in a form (variant feral, form cat or bear).
const FERAL_LOADOUT = {
  ...DRUID_LOADOUT,
  race: 'RaceTauren',
  variant: 'feral',
  buffs: FERAL.BUFFS,
  raidBuffs: FERAL.RAID_BUFFS,
  partyBuffs: FERAL.PARTY_BUFFS,
  debuffs: FERAL.DEBUFFS,
};
const FERAL_BARS = (main, cds) => ({ main, stances: [], cds: [...cds, 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'conjured', 'explosive'] });

// The warlock: the wowsims builds (ui/specs/warlock/dps/builds) on their own gear sets, Orc, each with its demon.
const WARLOCK_LOADOUT = {
  ...DEFAULT_LOADOUT,
  classId: 'warlock',
  race: 'RaceOrc',
  items: WARLOCK.GEAR,
  consumables: WARLOCK.CONSUMABLES.demo,
  buffs: WARLOCK.BUFFS,
  raidBuffs: WARLOCK.RAID_BUFFS.demo,
  partyBuffs: WARLOCK.PARTY_BUFFS.demo,
  debuffs: WARLOCK.DEBUFFS.demo,
  trainer: { sunderHelp: false, warriors: 2 },
};
// The pet bar in WoW's order (Ctrl+1 to Ctrl+0): Attack, Follow, Stay, the pet's spells, then its modes.
const PET_BAR = (spells) => ['petAttack', 'petFollow', 'petStay', ...spells, 'petAssist', 'petDefensive', 'petPassive'];
const WARLOCK_BARS = (main, cds) => ({ main: [...main, 'drainLife', 'drainSoul', 'hellfire', 'rainOfFire'], stances: [], pet: PET_BAR(['firebolt', 'lashOfPain']), cds: [...cds, 'curseOfRecklessness', 'curseOfWeakness', 'lifeTap', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'conjured', 'explosive'] });

// The hunter: the wowsims presets on their playstyle's BiS set (the weave set here), Orc, no pet (Lone Wolf; MM
// and BM bring theirs).
const HUNTER_LOADOUT = {
  ...DEFAULT_LOADOUT,
  classId: 'hunter',
  race: 'RaceOrc',
  items: HUNTER.GEAR,
  consumables: HUNTER.CONSUMABLES,
  buffs: HUNTER.BUFFS,
  raidBuffs: HUNTER.RAID_BUFFS,
  partyBuffs: HUNTER.PARTY_BUFFS,
  debuffs: HUNTER.DEBUFFS,
  trainer: { sunderHelp: false, warriors: 2 },
};
const HUNTER_MELEE = ['raptorStrike', 'mongooseBite', 'wingClip', 'striderKick', 'counterattack'];
// The aspects and traps on the small bar above the main one.
const HUNTER_BARS = (main) => ({ main: [...main, 'scorpidSting', 'sniperShot', 'volley', ...HUNTER_MELEE], stances: [...HUNTER.ASPECTS, ...HUNTER.TRAPS], pet: PET_BAR(Object.keys(HUNTER.PET_SPELLS)), cds: ['rapidFire', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'conjured', 'explosive'] });

export const SPECS = {
  fury: {
    classId: 'warrior',
    name: 'Fury', build: 'Fury',
    loadout: WARRIOR_LOADOUT,
    apl: DEFAULT_APL,
    startStance: 'berserker',
    bars: {
      main: ['bloodthirst', 'whirlwind', 'execute', 'heroicStrike', 'cleave', 'overpower', 'rend', 'hamstring', 'sunderArmor'],
      stances: ['battleStance', 'berserkerStance'],
      cds: ['charge', 'intercept', 'deathWish', 'recklessness', 'recklessSwings', 'spearingStrike', 'berserkerRage', 'bloodrage', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'explosive', 'battleShout'],
    },
  },
  // wowsims Fury 2H (BiSFury2HBuild, wowsims #1633; #1162): Fury2HTalents (Two-Handed Weapon Specialization, Blood Craze,
  // a Gore Drinker point and a fifth Enrage point for Dual Wield Specialization and Furious Precision), the BiS Fury 2H
  // gear and ArmsConsumables (an Elemental Sharpening Stone on the two-hander, no off hand), and the Fury 2H rotation.
  fury2h: {
    classId: 'warrior',
    name: 'Fury', build: 'Fury 2H', base: 'fury',
    loadout: {
      ...WARRIOR_LOADOUT,
      items: FURY_2H_GEAR,
      talentsString: '30303213032-050500350122110231',
      consumables: { ...DEFAULT_LOADOUT.consumables, ohImbueId: 0 },
    },
    apl: FURY_2H_APL,
    startStance: 'berserker',
    bars: {
      main: ['bloodthirst', 'whirlwind', 'execute', 'heroicStrike', 'cleave', 'overpower', 'rend', 'hamstring', 'sunderArmor'],
      stances: ['battleStance', 'berserkerStance'],
      cds: ['charge', 'intercept', 'deathWish', 'recklessness', 'recklessSwings', 'spearingStrike', 'berserkerRage', 'bloodrage', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'explosive', 'battleShout'],
    },
  },
  arms: {
    classId: 'warrior',
    name: 'Arms', build: 'Arms',
    // wowsims BiSArmsBuild (#1633): ArmsTalents, the BiS Arms gear and ArmsConsumables: an Elemental Sharpening Stone on
    // the two-hander (wowsims c1e860c), no off hand.
    // ArmsTalents take 5/5 Enrage and Reckless Swings over Booming Voice and an Improved Bloodrage point (wowsims a62ff5a).
    loadout: {
      ...WARRIOR_LOADOUT,
      items: ARMS_GEAR,
      talentsString: '30303213132215201-05050005012-1',
      consumables: { ...DEFAULT_LOADOUT.consumables, ohImbueId: 0 },
    },
    apl: ARMS_APL,
    startStance: 'battle',
    bars: {
      main: ['mortalStrike', 'slam', 'overpower', 'rend', 'execute', 'whirlwind', 'heroicStrike', 'cleave', 'hamstring', 'sunderArmor'],
      stances: ['battleStance', 'berserkerStance'],
      cds: ['charge', 'intercept', 'sweepingStrikes', 'recklessSwings', 'spearingStrike', 'deathWish', 'recklessness', 'berserkerRage', 'bloodrage', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'explosive', 'battleShout'],
    },
  },
  prot: {
    classId: 'warrior',
    name: 'Protection', build: 'Protection',
    // wowsims BalancedTalents and BiSConsumables (ui/specs/warrior/protection/presets.ts, the Protection sim's defaults
    // since wowsims 2ba0ebc and 9576f59): Deflection 4, Vanguard and Improved Shield Wall in place of Deflection 5,
    // Improved Bloodrage and Improved Thunder Clap. Flask of the Titans, Mongoose, Elixir of the Phalanx and Gift of
    // Arthas, Rumsey Rum Black Label, the Jujus and R.O.I.D.S., an Elemental Sharpening Stone (it fits any melee weapon),
    // with the trainer's potion slot on the Mighty Rage Potion. SAF-T Clever Dynamite (260814) as wowsims 55f90b9: it
    // states no stun, so a level 63 boss does not shrug it off as it does the EZ-Thro Dark Bomb. Not modelled:
    // Dragonbreath Chili, the healthstone and the defensive and offensive potions. The tank keeps Sunder Armor up itself,
    // so no other warriors sunder.
    loadout: {
      ...WARRIOR_LOADOUT,
      items: PROT_GEAR,
      talentsString: '04-05050005-050530120301021351',
      consumables: { flaskId: 13510, foodId: 20452, elixirIds: [13452, 250329, 9088], extraIds: [21151, 12451, 12460, 8410], mhImbueId: 18262, ohImbueId: 0, resourcePotId: 13442, explosiveId: 260814 },
      debuffs: { giftOfArthas: true, faerieFire: true, curseOfRecklessness: true },
      trainer: { sunderHelp: false, warriors: 1 },
    },
    apl: PROT_APL,
    startStance: 'defensive',
    // Scored on threat per second, and the target hits back (a tank fight): Settings → Fight.
    metric: 'tps',
    tank: true,
    bars: {
      main: ['shieldSlam', 'revenge', 'sunderArmor', 'heroicStrike', 'cleave', 'thunderClap', 'demoralizingShout', 'shieldBlock', 'rend', 'execute'],
      stances: ['battleStance', 'defensiveStance', 'berserkerStance'],
      cds: ['charge', 'taunt', 'bloodrage', 'shieldWall', 'lastStand', 'concussionBlow', 'shieldBash', 'berserkerRage', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'battleShout'],
    },
  },
  assassination: {
    classId: 'rogue',
    name: 'Assassination', build: 'Asn Muti',
    // Asn Muti: daggers in both hands, Mutilate, Venom (off Shank), Blood Splatter's Rupture and Seal Fate.
    loadout: { ...ROGUE_LOADOUT, items: ROGUE_GEAR.muti, talentsString: '00530311231251031-32030302020103-001' },
    apl: ROGUE_SPEC_APL,
    bars: ROGUE_BARS(['mutilate', 'sliceAndDice', 'shank', 'eviscerate', 'rupture', 'garrote', 'ambush', 'sinisterStrike', 'backstab']),
  },
  combat: {
    classId: 'rogue',
    name: 'Combat', build: 'Combat SS',
    // Combat SS: a slow main hand, Sinister Strike, Shank with Flash of Steel, Blade Flurry and Adrenaline Rush.
    loadout: { ...ROGUE_LOADOUT, items: ROGUE_GEAR.sinister, consumables: ROGUE_DEADLY_MH, talentsString: '00530320201-3200132202012321551' },
    apl: ROGUE_SPEC_APL,
    bars: ROGUE_BARS(['sinisterStrike', 'sliceAndDice', 'eviscerate', 'shank', 'rupture', 'garrote', 'ambush', 'backstab', 'bladeFlurry', 'adrenalineRush']),
  },
  subtlety: {
    classId: 'rogue',
    name: 'Subtlety', build: 'Subtlety Death Mark',
    // Subtlety Death Mark (wowsims 8bf5bd4, was Subtlety Hemo): Deathbringer and Eskhandar's Left Claw, Hemorrhage, Ghostly Strike,
    // Premeditation, Preparation, Boot Knife and Death Mark; since wowsims #1659 (9b825ea) on the "Death Mark no Slice"
    // talents again (no Improved Slice and Dice, so the APL leaves Slice and Dice out) and Deadly Poison in the main hand.
    loadout: { ...ROGUE_LOADOUT, items: ROGUE_GEAR.hemo, consumables: ROGUE_DEADLY_MH, talentsString: '005320012-320002-025210231321101151' },
    apl: ROGUE_SPEC_APL,
    bars: ROGUE_BARS(['hemorrhage', 'sliceAndDice', 'rupture', 'deathMark', 'shank', 'ghostlyStrike', 'garrote', 'ambush', 'sinisterStrike', 'backstab']),
  },
  arcane: {
    classId: 'mage',
    name: 'Arcane', build: 'Arcane',
    // Deep Arcane: Arcane Missiles on Missile Barrage, Arcane Wrath with Presence of Mind, Fire Blast, Arcane Blast as
    // the filler, Evocation at 10% mana.
    loadout: { ...MAGE_LOADOUT, talentsString: '050205223101311531-5500003-003' },
    apl: ARCANE_APL,
    bars: MAGE_BARS(['arcaneBlast', 'arcaneWrath', 'arcaneMissiles', 'frostbolt', 'fireBlast', 'scorch', 'coneOfCold', 'arcaneExplosion']),
  },
  fire: {
    classId: 'mage',
    name: 'Fire', build: 'Fire',
    // Deep Fire: Pyroblast on 3 Heating Up, Fire Blast, Scorch to 5 Fire Vulnerability, Fireball.
    // The wowsims Fire build's own gear (a staff) since wowsims d3cdcc5: the Raid Fire set since f098315.
    loadout: { ...MAGE_LOADOUT, items: MAGE.RAID_FIRE_GEAR, consumables: MAGE.FIRE_CONSUMABLES, talentsString: '0502052001001-55500001230133031-003' },
    apl: FIRE_APL,
    bars: MAGE_BARS(['fireball', 'scorch', 'fireBlast', 'pyroblast', 'arcaneBlast', 'arcaneMissiles', 'frostbolt', 'flamestrike', 'blastWave']),
  },
  frost: {
    classId: 'mage',
    name: 'Frost', build: 'Frost Incin',
    // Frost (the wowsims Frost Incin preset): Frostbolt, Cone of Cold on five Winter's Chill with Cold Snap, Ice Lance
    // after a Frostbolt on the last Fingers of Frost charge, Ice Barrier before Frigid Power drops.
    // The wowsims Frost builds' own gear (a staff, Minor Haste gloves) since wowsims 96b6a47: the Raid Frost set since f098315.
    loadout: { ...MAGE_LOADOUT, items: MAGE.RAID_FROST_GEAR, consumables: MAGE.FROST_CONSUMABLES, talentsString: '203205-3-053500031121331251' },
    apl: FROST_APL,
    bars: MAGE_BARS(['frostbolt', 'iceLance', 'coneOfCold', 'arcaneBlast', 'arcaneMissiles', 'fireBlast', 'scorch', 'blizzard']),
  },
  retribution: {
    classId: 'paladin',
    name: 'Retribution', build: 'Unsealed Wrath',
    // Two-hander, Seal of Command and Seal of Righteousness swapped for Unsealed Wrath's Echoes (the wowsims Unsealed Wrath
    // preset of hotfix 113554), Judgement of the Crusader from the opening Judgement. Precision 3/3 for Reverence since
    // wowsims cecb84a. The P1 BiS set (js/data/paladin.js).
    loadout: { ...PALADIN_LOADOUT, items: PALADIN.GEAR.ret, talentsString: '050050002-503-05233011201301351', consumables: PALADIN.CONSUMABLES.ret },
    apl: RET_APL,
    bars: PALADIN_BARS(['judgement', 'holyStrike', 'sealOfCommand', 'sealOfTheCrusader', 'hammerOfWrath', 'exorcism', 'consecration'], ['sealOfRighteousness']),
  },
  holyShock: {
    classId: 'paladin',
    name: 'Retribution', build: 'Holy Shock', base: 'retribution',
    // The Holy Shock Retribution build: Seal of Command (Seal of Righteousness while the Manual Crowd Pummeler's Haste is
    // up and in the 10 s before it is ready, wowsims cecb84a, when the Pummeler is worn), Holy Shock with Divine Favor,
    // Champion of the Light (Intellect as spell damage). Since wowsims 523c3ef 2/2 Consecrated Ground and 3/5 Champion of
    // the Light, the P1 BiS set (js/data/paladin.js) and no Manual Crowd Pummeler swap; since wowsims 071964d a point in
    // Oath of Light in place of Infusion of Light.
    loadout: { ...PALADIN_LOADOUT, items: PALADIN.GEAR.holyShock, talentsString: '05025210220121--0523300121130133', consumables: PALADIN.CONSUMABLES.holyShock },
    apl: HOLY_SHOCK_APL,
    bars: PALADIN_BARS(['holyShock', 'judgement', 'sealOfCommand', 'holyStrike', 'consecration', 'exorcism', 'hammerOfWrath'], ['divineFavor', 'sealOfRighteousness', 'sealOfTheCrusader']),
  },
  protPaladin: {
    classId: 'paladin',
    name: 'Protection', build: 'Protection',
    // The wowsims Protection preset: a one-hander and a shield, Seal of Fury, Holy Shield, Consecration; scored on threat.
    // Talents and gear: the Balanced BiS build, wowsims' default since 7ffe5bc (#1455).
    loadout: { ...PALADIN_LOADOUT, items: PALADIN.GEAR.prot, talentsString: '-05302102313501531-50233000201', consumables: PALADIN.CONSUMABLES.prot },
    apl: PROT_PALADIN_APL,
    metric: 'tps',
    tank: true,
    bars: PALADIN_BARS(['judgement', 'sealOfFury', 'consecration', 'holyShield', 'holyShock', 'holyStrike', 'exorcism'], ['swiftJudgement', 'righteousFury', 'sealOfTheCrusader', 'sealOfRighteousness']),
  },
  shadow: {
    classId: 'priest',
    name: 'Shadow', build: 'Shadow',
    // Shadowform: Shadow Word: Pain and Devouring Plague kept up, Mind Blast (with Inner Focus), Shadow Word: Death, Mind Flay.
    loadout: { ...PRIEST_LOADOUT, talentsString: PRIEST.DEFAULT_TALENTS },
    apl: SHADOW_APL,
    bars: { main: ['shadowWordPain', 'devouringPlague', 'mindBlast', 'mindFlay', 'shadowWordDeath'], stances: [], cds: ['shadowform', 'innerFocus', 'vampiricEmbrace', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'conjured'] },
  },
  elemental: {
    classId: 'shaman',
    name: 'Elemental', build: 'Elemental',
    // Totems down, Flame Shock kept up, Lightning Mastery, Earth Shock on Revelation, Chain Lightning above 40% mana
    // outside Lightning Mastery, Lightning Bolt; Fire Nova first on several targets (the Default build, wowsims 349937d).
    loadout: { ...SHAMAN_LOADOUT, talentsString: SHAMAN.DEFAULT_TALENTS },
    apl: ELEMENTAL_APL,
    bars: { main: ['lightningBolt', 'chainLightning', 'flameShock', 'earthShock', 'searingTotem', 'fireNova', 'lightningBoltR8'], stances: [], cds: ['lightningMastery', 'manaTideTotem', 'waterShield', 'manaSpringTotem', 'strengthOfEarthTotem', 'windfuryTotem', 'callOfTheElements', 'totemicRecall', 'totemicCall', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'conjured'] },
  },
  marksmanship: {
    classId: 'hunter',
    name: 'Marksmanship', build: 'MM',
    // Turret: Hunter's Mark, Serpent Sting, Arcane Shot, Aimed Shot, Sniper Shot between your Auto Shots; Rapid Fire.
    // Aimed Shot Rank 1 and Serpent Sting Rank 4 when mana runs short (wowsims 16a742d).
    // A Raptor out since wowsims 3118b3f (no Lone Wolf).
    loadout: { ...HUNTER_LOADOUT, talentsString: HUNTER.MM_TALENTS, items: HUNTER.TURRET_GEAR, consumables: HUNTER.TURRET_CONSUMABLES, classOptions: { pet: 'raptor' } },
    apl: MARKSMANSHIP_APL,
    bars: HUNTER_BARS(['aimedShot', 'arcaneShot', 'serpentSting', 'multiShot', 'huntersMark']),
  },
  survival: {
    classId: 'hunter',
    name: 'Survival', build: 'SV',
    // Turret: Hunter's Mark, Serpent Sting, Arcane Shot, Aimed Shot.
    loadout: { ...HUNTER_LOADOUT, talentsString: HUNTER.SV_TALENTS, items: HUNTER.TURRET_GEAR, consumables: HUNTER.TURRET_CONSUMABLES },
    apl: SURVIVAL_APL,
    bars: HUNTER_BARS(['aimedShot', 'arcaneShot', 'serpentSting', 'multiShot', 'huntersMark']),
  },
  beastMastery: {
    classId: 'hunter',
    name: 'Beast Mastery', build: 'BM',
    // Turret with the pet and hawks: Hunter's Mark, Serpent Sting, Summon Hawk x2 + Arcane Shot, Aimed Shot; Bestial
    // Wrath (wowsims 65b3f51, turret_hawk; the turret's mana downranks since d786007). A Cat (Faster Attack II) for the Raptor since wowsims 3118b3f.
    loadout: { ...HUNTER_LOADOUT, talentsString: HUNTER.BM_TALENTS, items: HUNTER.TURRET_GEAR, consumables: HUNTER.TURRET_CONSUMABLES, classOptions: { pet: 'cat' } },
    apl: BEAST_MASTERY_APL,
    bars: { main: ['aimedShot', 'arcaneShot', 'serpentSting', 'multiShot', 'huntersMark', 'summonHawk', 'scorpidSting', 'volley', ...HUNTER_MELEE], stances: [...HUNTER.ASPECTS, ...HUNTER.TRAPS], pet: PET_BAR(Object.keys(HUNTER.PET_SPELLS)), cds: ['bestialWrath', 'intimidation', 'rapidFire', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'conjured', 'explosive'] },
  },
  affliction: {
    classId: 'warlock',
    name: 'Affliction', build: 'Aff (Wrack)',
    // Wrack (wowsims 202831a): Amplify Curse and Bane of Agony (no Bane of Doom on one target), Corruption and Siphon
    // Life kept up, Shadow Bolt on Nightfall, the cooldowns on an amplified Agony, Wrack as the filler; the Imp given up
    // to Demonic Sacrifice, no demon out (the build names the Succubus, which Demonic Sacrifice without Demonic Pact
    // leaves unsummoned); its own gear set (wowsims 79d2236).
    loadout: {
      ...WARLOCK_LOADOUT, items: WARLOCK.GEAR_SETS.aff, talentsString: WARLOCK.AFF_TALENTS, consumables: WARLOCK.CONSUMABLES.aff, raidBuffs: WARLOCK.RAID_BUFFS.aff,
      partyBuffs: WARLOCK.PARTY_BUFFS.aff, debuffs: WARLOCK.DEBUFFS.aff, classOptions: { summon: 'succubus', sacrificedDemon: 'imp' },
    },
    apl: AFFLICTION_APL,
    bars: WARLOCK_BARS(['wrack', 'shadowBolt', 'corruption', 'baneOfAgony', 'baneOfDoom', 'siphonLife', 'curseOfElements'], ['amplifyCurse', 'deathCoil']),
  },
  demonology: {
    classId: 'warlock',
    name: 'Demonology', build: 'Demo (Fire Brand)',
    // Fire Brand: the Imp out with the Succubus given up (Demonic Pact), Searing Pain branding the target for the Imp,
    // Bane of Doom, the damage over time, Soul Fire on Decimation.
    loadout: { ...WARLOCK_LOADOUT, talentsString: WARLOCK.DEMO_TALENTS, classOptions: { summon: 'imp', sacrificedDemon: 'succubus' } },
    apl: DEMONOLOGY_APL,
    bars: WARLOCK_BARS(['searingPain', 'immolate', 'corruption', 'baneOfAgony', 'baneOfDoom', 'soulFire', 'curseOfElements'], ['deathCoil']),
  },
  destruction: {
    classId: 'warlock',
    name: 'Destruction', build: 'Destro',
    // Incinerate on Immolate, Conflagrate (Shadow and Flame keeps Immolate), Shadowburn, Bane of Doom, the Succubus.
    loadout: { ...WARLOCK_LOADOUT, items: WARLOCK.GEAR_SETS.destro, talentsString: WARLOCK.DESTRO_TALENTS, classOptions: { summon: 'succubus' } },
    apl: DESTRUCTION_APL,
    bars: WARLOCK_BARS(['incinerate', 'immolate', 'conflagrate', 'shadowburn', 'corruption', 'baneOfDoom', 'baneOfAgony', 'curseOfElements'], ['amplifyCurse', 'deathCoil']),
  },
  enhancement: {
    classId: 'shaman',
    name: 'Enhancement', build: 'Enhancement',
    // A two-hander with Windfury Weapon: Stormstrike, Flame Shock kept up, Earth Shock, Lightning Bolt at five Maelstrom
    // Weapon stacks, Fire Nova off Magma Totem, your own totems; the wowsims defaults (defaults.siml, 502b672), Windshaper
    // Skyborne (041ac77, #1880; was Dwarf), with Wyr'raendor, the Rotcleaver (Crusader, 06c063e) and five Spiritcaller
    // pieces (8d115f3, #1880). The item swap set holds The Blackrock Slicer but is off, as wowsims' (1e89edc: 'MCP swap
    // off'); with the Manual Crowd Pummeler in it and turned on, the rotation swaps to it before the pull for its Haste
    // and back after (f4b05de).
    loadout: {
      ...SHAMAN_LOADOUT, variant: 'enhancement', race: 'RaceWindshaperSkyborne', items: SHAMAN.ENH_GEAR, talentsString: SHAMAN.ENH_TALENTS,
      enableItemSwap: false, itemSwap: SHAMAN.ENH_ITEM_SWAP,
      consumables: SHAMAN.ENH_CONSUMABLES, classOptions: { imbueMh: SHAMAN.ENH_IMBUE },
      buffs: SHAMAN.ENH_BUFFS, raidBuffs: SHAMAN.ENH_RAID_BUFFS, partyBuffs: {}, debuffs: SHAMAN.ENH_DEBUFFS,
    },
    apl: ENHANCEMENT_APL,
    bars: { main: ['stormstrike', 'earthShock', 'flameShock', 'lightningBolt', 'fireNova', 'magmaTotem', 'chainLightning'], stances: [], cds: ['rageOfTheFarseer', 'windfuryTotem', 'strengthOfEarthTotem', 'manaSpringTotem', 'searingTotem', 'callOfTheElements', 'totemicRecall', 'totemicCall', 'racial', 'trinket1', 'trinket2', 'weapon', 'swapWeapons', 'potion', 'offensivePotion', 'defensivePotion', 'conjured', 'explosive'] },
  },
  balance: {
    classId: 'druid',
    name: 'Balance', build: 'Moonkin',
    // Moonkin: Moonfire and Insect Swarm kept up, Starfire on Eclipse charges, Wrath to build them, Innervate when low.
    // wowsims' defaults.siml (PR 1216, bb271a6): Windshaper Skyborne, Enchanting and Leatherworking, and a Major Mana
    // Potion beside the Spellblasting Potion for the APL's potion choice; its Phase 1 BiS gear, enchanted (bdcd6ab, #1715).
    loadout: { ...DRUID_LOADOUT, race: 'RaceWindshaperSkyborne', items: DRUID.BALANCE_GEAR, consumables: { ...DRUID.CONSUMABLES, resourcePotId: 13444, extraIds: [8423] }, talentsString: DRUID.DEFAULT_TALENTS }, // Cerebral Cortex Compound since wowsims 4d00ca0
    apl: BALANCE_APL,
    bars: { main: ['wrath', 'starfire', 'moonfire', 'insectSwarm', 'hurricane'], stances: [], cds: ['innervate', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'conjured', 'explosive'] },
  },
  feralCat: {
    classId: 'druid',
    name: 'Feral Cat', build: 'Cat',
    // Cat Form: Rip and Rake kept up, Ferocious Bite at 5 combo points, Shred, Shifting Power for energy. Night Elf in
    // the Phase 1 set, as wowsims' defaults since 4671652 (#1885; was Tauren in the Cat set).
    loadout: { ...FERAL_LOADOUT, race: 'RaceNightElf', form: 'cat', items: FERAL.GEAR.cat, talentsString: FERAL.CAT_TALENTS, consumables: FERAL.CONSUMABLES.cat },
    apl: CAT_APL,
    bars: FERAL_BARS(['shred', 'rake', 'rip', 'ferociousBite', 'claw', 'shiftingPower', 'ravage', 'pounce', 'faerieFire'], ['innervate', 'prowl', 'dash', 'feralChargeCat', 'barkskin']),
  },
  feralBear: {
    classId: 'druid',
    name: 'Feral Bear', build: 'Bear',
    // Dire Bear Form: five Lacerates kept up, Primal Bite, Maul on the swings, Swipe for more targets; scored on threat.
    loadout: { ...FERAL_LOADOUT, form: 'bear', items: FERAL.GEAR.bear, talentsString: FERAL.BEAR_TALENTS, consumables: FERAL.CONSUMABLES.bear },
    apl: BEAR_APL,
    metric: 'tps',
    tank: true,
    bars: FERAL_BARS(['lacerate', 'primalBite', 'maul', 'swipe', 'demoralizingRoar', 'faerieFire'], ['enrage', 'feralCharge', 'frenziedRegeneration', 'barkskin']),
  },
};

// ---- the wowsims preset builds of a spec beyond its first --------------------------------------------------
// Each is a spec of its own (its saved character, keys and bars), under its base spec in the menus.

// A wowsims build export (wowsims-builds.js) as a loadout on top of the class's: its race, gear (a build that names
// none keeps the class's, as wowsims keeps yours), talents, consumables, buffs and debuffs.
function exportLoadout(base, json, classOptions) {
  const p = json.player;
  return {
    ...base,
    race: p.race,
    items: p.equipment ? p.equipment.items.map((it) => (it.id ? { id: it.id, enchant: it.enchant || 0, randomSuffix: it.randomSuffix || 0 } : {})) : base.items,
    talentsString: p.talentsString,
    consumables: p.consumables,
    buffs: p.buffs || {},
    raidBuffs: json.raidBuffs || {},
    partyBuffs: json.partyBuffs || {},
    debuffs: json.debuffs || {},
    classOptions,
  };
}
const ROGUE_BS_APL = withSliceAndDiceFromTalents(withVariables(ROGUE_APL, { 'Use Backstab': true }));

Object.assign(SPECS, {
  combatBs: {
    classId: 'rogue', name: 'Combat', build: 'Combat BS', base: 'combat',
    // A dagger main hand and Backstab (wowsims' backstab gear).
    loadout: { ...ROGUE_LOADOUT, items: ROGUE_GEAR.backstab, consumables: ROGUE_DEADLY_MH, talentsString: '005303002-3203030202012321351-005' },
    apl: ROGUE_BS_APL,
    bars: ROGUE_BARS(['backstab', 'sliceAndDice', 'eviscerate', 'shank', 'rupture', 'garrote', 'ambush', 'sinisterStrike', 'bladeFlurry', 'adrenalineRush']),
  },
  combatVenom: {
    classId: 'rogue', name: 'Combat', build: 'Combat Venom', base: 'combat',
    // Venom off Shank with the Combat tree, Sinister Strike on the sinister gear.
    loadout: { ...ROGUE_LOADOUT, items: ROGUE_GEAR.sinister, talentsString: '00530320241001-320013220201232115' },
    apl: ROGUE_SPEC_APL,
    bars: ROGUE_BARS(['sinisterStrike', 'sliceAndDice', 'eviscerate', 'shank', 'rupture', 'garrote', 'ambush', 'backstab', 'bladeFlurry']),
  },
  hemoSf: {
    classId: 'rogue', name: 'Subtlety', build: 'Hemo Seal Fate', base: 'subtlety',
    // wowsims 7121fc7: Hemorrhage and Ghostly Strike from the Subtlety tree with Seal Fate, Cold Blood and Venom from
    // Assassination (no Death Mark, Boot Knife or Preparation), on the hemo gear.
    loadout: { ...ROGUE_LOADOUT, items: ROGUE_GEAR.hemo, talentsString: '0053031121135102-02-0052030313210001' },
    apl: ROGUE_SPEC_APL,
    bars: ROGUE_BARS(['hemorrhage', 'sliceAndDice', 'eviscerate', 'shank', 'rupture', 'ghostlyStrike', 'garrote', 'ambush', 'sinisterStrike', 'backstab']),
  },
  arcaneFire: {
    classId: 'mage', name: 'Arcane', build: 'Arcane Fire', base: 'arcane',
    // Arcane with Fire's talents and the wowsims Arcane Fire APL.
    loadout: { ...MAGE_LOADOUT, talentsString: '050205203100311531-525000012001-003' },
    apl: ARCANE_FIRE_APL,
    bars: SPECS.arcane.bars,
  },
  ffb: {
    classId: 'mage', name: 'Fire', build: 'FFB', base: 'fire',
    // Frostfire Bolt with Fire's and Frost's talents: Scorch's five stacks, Pyroblast on three Heating Up, Fire Blast
    // while Fingers of Frost has fewer than two charges, else Frostfire Bolt (the wowsims FFB APL). The Fire gear
    // since wowsims 0b2b8a8 (Raid Fire since f098315), with Fire's Scroll of Imbue Greater Flame since cba3250.
    loadout: { ...MAGE_LOADOUT, items: MAGE.RAID_FIRE_GEAR, consumables: MAGE.FIRE_CONSUMABLES, talentsString: '-5550000123011303-2035010311013002' },
    apl: FFB_APL,
    bars: { ...SPECS.fire.bars, main: ['frostfireBolt', 'scorch', 'fireBlast', 'pyroblast', 'fireball', 'arcaneBlast', 'arcaneMissiles', 'iceLance'] },
  },
  smite: {
    classId: 'priest', name: 'Smite', build: 'Smite',
    // Discipline and Holy: Power Infusion at the pull, Holy Fire and Shadow Word: Pain kept up, Penance when ready, else
    // Smite; the lower ranks below 20% mana (the wowsims smite_testing build, Undead).
    // Wizard Oil since wowsims 4e7b2e4 (Brilliant Wizard Oil left the sim; ui/specs/priest/dps/defaults.siml).
    loadout: { ...exportLoadout(PRIEST_LOADOUT, SMITE), consumables: { ...SMITE.player.consumables, mhImbueId: 20750 } },
    apl: SMITE_APL,
    bars: { main: ['smite', 'holyFire', 'penance', 'shadowWordPain', 'smiteR5', 'holyFireR5', 'holyNova'], stances: [], cds: ['powerInfusion', 'innerFocus', 'darkSacrifice', 'touchOfWeakness', 'racial', 'trinket1', 'trinket2', 'potion', 'offensivePotion', 'defensivePotion', 'conjured'] },
  },
  demoShadowBrand: {
    classId: 'warlock', name: 'Demonology', build: 'Demo (Shadow Brand)', base: 'demonology',
    // The Succubus out and the Imp given up (Demonic Sacrifice), Shadow Bolt and Demonic Brand's Shadow.
    loadout: exportLoadout(WARLOCK_LOADOUT, DEMO_SHADOW_BRAND, { summon: 'succubus', sacrificedDemon: 'imp' }),
    apl: DEMO_SHADOW_BRAND_APL,
    bars: SPECS.demonology.bars,
  },
  // The feral Hybrid talents (cat and bear in one tree) on the cat's Hybrid gear set (wowsims #1256), and the Bear's
  // Offensive talents on its Phase 1 set (wowsims 22a18fb, #1906, which dropped the Bear's Hybrid talents and gear; the
  // key stays bearHybrid for saved characters).
  catHybrid: { ...SPECS.feralCat, build: 'Hybrid', base: 'feralCat', loadout: { ...SPECS.feralCat.loadout, items: FERAL.GEAR.catHybrid, talentsString: FERAL.HYBRID_TALENTS } },
  bearHybrid: { ...SPECS.feralBear, build: 'Offensive', base: 'feralBear', loadout: { ...SPECS.feralBear.loadout, items: FERAL.GEAR.bearPhase1, talentsString: FERAL.BEAR_OFFENSIVE_TALENTS } },
  // The hunter's weave build (the wowsims Melee Weave APL: shots from range, a walk in for a melee swing after each
  // Auto Shot) and the melee build (two one-handers, Aspect of the Beast, in melee all fight). wowsims 5e115e6 dropped
  // MM Weave (SV Weave's talents under another name) and BM Weave (below the BM build).
  svWeave: {
    classId: 'hunter', name: 'Survival', build: 'SV Weave', base: 'survival',
    loadout: { ...HUNTER_LOADOUT, talentsString: '-00530501114-500230230050221051' }, // sv_weave.siml (wowsims d70543f: Survivalist 3/5 for Deflection 3/5; 3118b3f: Survivalist's Discipline 1 for Strider Kick)
    apl: WEAVE_APL,
    bars: HUNTER_BARS(['multiShot', 'aimedShot', 'arcaneShot', 'serpentSting', 'huntersMark']), // Aimed Shot since wowsims d786007
  },
  svMelee: {
    classId: 'hunter', name: 'Survival', build: 'SV Melee', base: 'survival',
    loadout: {
      // sv_melee.siml (wowsims dc5234c): Careful Aim 5 from Lacerating Strikes and Lethal Attacks, the BiS melee set;
      // Dense Sharpening Stones on both hands (the main hand's since wowsims 3b33428). wowsims db62027: Survivalist 3 (the guide's) for Deflection 3.
      ...HUNTER_LOADOUT, talentsString: '53200005001-005005-5002302300500221', classOptions: { pet: 'raptor' },
      items: HUNTER.MELEE_GEAR,
      // Flask of Natural Precision for Aggression since wowsims #1505 (e27a7c4).
      consumables: { ...HUNTER.CONSUMABLES, flaskId: 274275, ohImbueId: 12404 },
    },
    apl: MELEE_APL,
    bars: { ...HUNTER_BARS([]), main: ['raptorStrike', 'mongooseBite', 'striderKick', 'wingClip', 'huntersMark', 'serpentSting', 'arcaneShot', 'multiShot', 'summonHawk'] },
  },
});

// Healers (js/classes/healer.js, js/engine/raid.js): the class's own spells with its heals, keeping a raid alive. wowsims
// has no healing sim or APL, so these have none: the rotation helper stays quiet and the score is your healing. Each
// starts on its class's caster gear and talents (change them in the Character and Talents tabs).
const NO_APL = { prepullActions: [], priorityList: [] };
const HEALER_CDS = ['racial', 'trinket1', 'trinket2', 'potion', 'conjured'];
Object.assign(SPECS, {
  holyPriest: {
    classId: 'priest', name: 'Holy', build: 'Holy', healer: true,
    // The caster gear, on wowsims' Holy talents (ui/specs/priest/healer/presets.ts).
    // Lesser Mana Oil since wowsims 4e7b2e4 (Brilliant Mana Oil left the sim).
    loadout: { ...exportLoadout(PRIEST_LOADOUT, SMITE), variant: 'healer', talentsString: '00500502103-33505003030121531', consumables: { ...SMITE.player.consumables, mhImbueId: 20747 } },
    apl: NO_APL,
    bars: { main: ['greaterHeal', 'flashHeal', 'heal', 'renew', 'powerWordShield', 'prayerOfHealing', 'prayerOfMending'], stances: [], cds: ['dispelMagic', 'abolishDisease', 'powerInfusion', 'innerFocus', ...HEALER_CDS] },
  },
  holyPaladin: {
    classId: 'paladin', name: 'Holy', build: 'Holy', healer: true,
    // The Holy standard of wowsims PR 772: Illumination, Divine Favor, Oath of Light, Holy Shock, Boundless Light, Holy
    // Power, Light's Vigil.
    loadout: { ...PALADIN_LOADOUT, variant: 'healer', items: PALADIN.GEAR.holyShockPreRaid, talentsString: '55320015022101251-503020005001', consumables: PALADIN.CONSUMABLES.holy },
    apl: NO_APL,
    bars: { main: ['holyLight', 'flashOfLight', 'holyShockHeal', 'oathOfLight', 'lightsVigil', 'cleanse'], stances: [], cds: ['divineFavor', 'sealOfRighteousness', 'judgement', ...HEALER_CDS], auras: [...PALADIN.PALADIN_AURAS] },
  },
  restoShaman: {
    classId: 'shaman', name: 'Restoration', build: 'Restoration', healer: true,
    loadout: { ...SHAMAN_LOADOUT, variant: 'healer', talentsString: SHAMAN.RESTO_TALENTS },
    apl: NO_APL,
    bars: { main: ['healingWave', 'lesserHealingWave', 'chainHeal', 'riptide', 'curePoison', 'cureDisease'], stances: [], cds: ['manaSpringTotem', 'manaTideTotem', 'strengthOfEarthTotem', 'windfuryTotem', 'waterShield', 'callOfTheElements', 'totemicRecall', 'totemicCall', ...HEALER_CDS] },
  },
  restoDruid: {
    classId: 'druid', name: 'Restoration', build: 'Restoration', healer: true,
    loadout: { ...DRUID_LOADOUT, variant: 'healer', talentsString: DRUID.DEFAULT_TALENTS },
    apl: NO_APL,
    bars: { main: ['healingTouch', 'rejuvenation', 'regrowth', 'swiftmend', 'removeCurse', 'abolishPoison'], stances: [], cds: ['innervate', ...HEALER_CDS] },
  },
});

// ---- the default gear: wowsims' Pre-BiS sets ------------------------------------------------------------------
// Every spec starts in wowsims' pre-raid set (js/data/wowsims-presets.js, so a regenerated file brings a changed set
// along); its BiS sets are on the Character tab's wowsims presets. [sim, the set's group, its name]. The Hunter turret and
// the Rogue Sinister Strike sets serve several builds. wowsims has no set of their own for these: Restoration Shaman and
// Druid wear the caster set of their class; Holy Paladin its placeholder of level 60 dungeon, quest and crafted gear
// (Protection Paladin too until its Balanced Pre-BiS set, wowsims 957acba/ed2b78a). Smite (no wowsims sim) and the
// Feral sets (wowsims has the one, dungeon gear) stay as they are above.
const PRE_BIS_SETS = {
  fury: ['warrior/dps', 'Fury', 'Pre-BiS'], fury2h: ['warrior/dps', 'Fury 2H', 'Pre-BiS'], arms: ['warrior/dps', 'Arms', 'Pre-BiS'],
  prot: ['warrior/protection', 'Balanced', 'Pre-BiS'],
  assassination: ['rogue/dps', 'Mutilate', 'Pre-raid'], combat: ['rogue/dps', 'Sinister Strike', 'Pre-raid'], combatVenom: ['rogue/dps', 'Sinister Strike', 'Pre-raid'],
  combatBs: ['rogue/dps', 'Backstab', 'Pre-raid'], subtlety: ['rogue/dps', 'Hemorrhage', 'Pre-raid'], hemoSf: ['rogue/dps', 'Hemorrhage', 'Pre-raid'],
  arcane: ['mage/dps', 'Arcane', 'Preraid'], arcaneFire: ['mage/dps', 'Arcane', 'Preraid'], fire: ['mage/dps', 'Fire', 'Preraid'], ffb: ['mage/dps', 'Fire', 'Preraid'], frost: ['mage/dps', 'Frost', 'Preraid'],
  retribution: ['paladin/retribution', 'Unsealed Wrath', 'Pre-BiS'], holyShock: ['paladin/retribution', 'Holy Shock', 'Pre-BiS'],
  protPaladin: ['paladin/protection', 'Balanced', 'Pre-BiS'], holyPaladin: ['paladin/holy', undefined, 'Default'],
  shadow: ['priest/dps', undefined, 'Pre-Raid BiS'], holyPriest: ['priest/healer', undefined, 'Pre-raid'],
  elemental: ['shaman/elemental', undefined, 'Pre-Raid BiS'], restoShaman: ['shaman/elemental', undefined, 'Pre-Raid BiS'], enhancement: ['shaman/enhancement', undefined, 'Pre-Raid BiS'],
  marksmanship: ['hunter/dps', 'Turret', 'Pre-BiS'], survival: ['hunter/dps', 'Turret', 'Pre-BiS'], beastMastery: ['hunter/dps', 'Turret', 'Pre-BiS'],
  svWeave: ['hunter/dps', 'Weave', 'Pre-BiS'], svMelee: ['hunter/dps', 'Melee', 'Pre-BiS'],
  affliction: ['warlock/dps', 'Aff (Wrack)', 'Pre-raid'], demonology: ['warlock/dps', 'Demo (Fire Brand)', 'Pre-raid'],
  demoShadowBrand: ['warlock/dps', 'Demo (Shadow Brand)', 'Pre-raid'], destruction: ['warlock/dps', 'Destro', 'Pre-raid'],
  balance: ['druid/balance', undefined, 'Pre-Raid BiS'], restoDruid: ['druid/balance', undefined, 'Pre-Raid BiS'],
};
// The gear each of them wore until 22 December 2026 (its BiS set): a saved character still in exactly that moves along
// (main.js preBisGear1).
export const BIS_DEFAULT_ITEMS = {};
// The Pre-BiS sets wowsims no longer offers among its presets: Fury 2H since wowsims ce11849.
const PRE_BIS_KEPT = { fury2h: PRE_BIS_FURY_2H_GEAR };
for (const [spec, [sim, group, name]] of Object.entries(PRE_BIS_SETS)) {
  const set = WOWSIMS_PRESETS[sim].gear.find((g) => g.group === group && g.name === name);
  BIS_DEFAULT_ITEMS[spec] = SPECS[spec].loadout.items;
  // A set wowsims renamed or dropped leaves the spec on the gear above, or on its Pre-BiS set kept here.
  const items = set ? set.items : PRE_BIS_KEPT[spec];
  if (items) SPECS[spec].loadout = { ...SPECS[spec].loadout, items: items.map((it) => (it.id ? { ...it } : {})) };
}

// ---- enchants for the presets wowsims leaves bare -----------------------------------------------------------
// The wowsims gear sets for these specs carry no enchants (resto on its P1 set, Protection Paladin's placeholder, the priest's; the
// Feral sets are enchanted since wowsims #1256): they get the usual ones for the role, by slot (head, neck, shoulders,
// back, chest, wrist, hands, waist, legs, feet, rings, trinkets, main hand, off hand, ranged). Casters as wowsims'
// Balance pre-raid set has them (Balance itself plays that set with its own enchants, wowsims a6b8a65; the cloak bare since
// 32815b6, as phase 1 holds no Subtlety), with the gloves of the school the build casts most; healers healing power; Protection Paladin as Protection Warrior,
// with spell power for its holy threat. Only empty slots of items worn are filled.
const CASTER = (hands, mh) => ({ 0: 2544, 1: 8218, 4: 8492, 5: 7665, 6: hands, 8: 2544, 9: 8492, 14: mh });
const HEALER = (mh) => ({ 0: 1509, 1: 8219, 4: 1891, 5: 2566, 6: 2617, 8: 1509, 9: 8492, 14: mh });
const SHADOW_POWER = 2614;
const HOLY_POWER = 7646;
const SPELL_POWER = 2504;      // a one-hander
const SPELLBLASTING = 7662;    // a two-hander
export const PRESET_ENCHANTS = {
  smite: CASTER(HOLY_POWER, SPELLBLASTING),
  holyPriest: HEALER(8212), // Mighty Healing Power on the staff
  holyPaladin: HEALER(2505), // Healing Power on the one-hander
  restoDruid: HEALER(2505), // Healing Power on the one-hander
  protPaladin: { 0: 2543, 1: 8218, 3: 7667, 4: 1891, 5: 8214, 6: HOLY_POWER, 8: 2543, 9: 1887, 14: SPELL_POWER, 15: 1886 },
};
// A gear list with those enchants in its empty slots.
export const withPresetEnchants = (items, spec) => {
  const add = PRESET_ENCHANTS[spec];
  return add ? items.map((it, slot) => (it.id && !it.enchant && add[slot] ? { ...it, enchant: add[slot] } : it)) : items;
};
for (const spec of Object.keys(PRESET_ENCHANTS)) if (BIS_DEFAULT_ITEMS[spec]) BIS_DEFAULT_ITEMS[spec] = withPresetEnchants(BIS_DEFAULT_ITEMS[spec], spec);
for (const spec of Object.keys(PRESET_ENCHANTS)) if (SPECS[spec]) SPECS[spec].loadout = { ...SPECS[spec].loadout, items: withPresetEnchants(SPECS[spec].loadout.items, spec) };

// ---- the main bars -----------------------------------------------------------------------------------------------
// Each spec's main bar (one centred row): its core rotational abilities in the middle, the most used at the centre,
// the situational ones at the edges. An ability that comes onto it (a hunter's traps, a warlock's Life Tap) leaves the
// bar it was on; each build gets bars of its own.
const MAIN_BARS = {
  affliction: ['hellfire', 'drainSoul', 'curseOfElements', 'immolate', 'siphonLife', 'corruption', 'shadowBolt', 'baneOfAgony', 'wrack', 'lifeTap', 'drainLife', 'rainOfFire'],
  arcane: ['arcaneExplosion', 'scorch', 'fireBlast', 'arcaneMissiles', 'arcaneBlast', 'arcaneWrath', 'frostbolt', 'coneOfCold'],
  arcaneFire: ['arcaneExplosion', 'pyroblast', 'fireBlast', 'arcaneWrath', 'arcaneBlast', 'scorch', 'arcaneMissiles', 'frostbolt', 'coneOfCold'],
  arms: ['heroicStrike', 'whirlwind', 'sunderArmor', 'rend', 'overpower', 'mortalStrike', 'slam', 'execute', 'spearingStrike', 'cleave', 'hamstring'],
  assassination: ['backstab', 'ambush', 'shank', 'sliceAndDice', 'mutilate', 'eviscerate', 'garrote', 'rupture', 'sinisterStrike'],
  balance: ['insectSwarm', 'starfire', 'wrath', 'moonfire', 'hurricane'],
  bearHybrid: ['demoralizingRoar', 'maul', 'lacerate', 'primalBite', 'swipe', 'faerieFire'],
  beastMastery: ['striderKick', 'wingClip', 'scorpidSting', 'explosiveTrap', 'multiShot', 'aimedShot', 'arcaneShot', 'summonHawk', 'serpentSting', 'huntersMark', 'immolationTrap', 'volley', 'raptorStrike', 'mongooseBite', 'counterattack'],
  catHybrid: ['ravage', 'claw', 'ferociousBite', 'rip', 'shred', 'rake', 'shiftingPower', 'faerieFire', 'pounce'],
  combat: ['ambush', 'garrote', 'bladeFlurry', 'shank', 'sliceAndDice', 'sinisterStrike', 'eviscerate', 'adrenalineRush', 'rupture', 'backstab'],
  combatBs: ['ambush', 'garrote', 'bladeFlurry', 'shank', 'sliceAndDice', 'backstab', 'eviscerate', 'adrenalineRush', 'rupture', 'sinisterStrike'],
  combatVenom: ['ambush', 'garrote', 'bladeFlurry', 'shank', 'sliceAndDice', 'sinisterStrike', 'eviscerate', 'rupture', 'backstab'],
  demoShadowBrand: ['hellfire', 'drainLife', 'curseOfElements', 'baneOfAgony', 'corruption', 'searingPain', 'shadowBolt', 'baneOfDoom', 'immolate', 'lifeTap', 'soulFire', 'drainSoul', 'rainOfFire'],
  demonology: ['hellfire', 'drainSoul', 'curseOfElements', 'baneOfAgony', 'immolate', 'baneOfDoom', 'searingPain', 'soulFire', 'corruption', 'lifeTap', 'drainLife', 'rainOfFire'],
  destruction: ['hellfire', 'drainLife', 'curseOfElements', 'baneOfDoom', 'corruption', 'immolate', 'incinerate', 'conflagrate', 'shadowburn', 'baneOfAgony', 'lifeTap', 'drainSoul', 'rainOfFire'],
  elemental: ['lightningBoltR8', 'searingTotem', 'flameShock', 'lightningBolt', 'earthShock', 'chainLightning', 'fireNova', 'magmaTotem'],
  enhancement: ['fireNova', 'magmaTotem', 'flameShock', 'stormstrike', 'lightningBolt', 'earthShock', 'chainLightning'],
  feralBear: ['demoralizingRoar', 'maul', 'lacerate', 'primalBite', 'swipe', 'faerieFire'],
  feralCat: ['ravage', 'claw', 'ferociousBite', 'rip', 'shred', 'rake', 'shiftingPower', 'faerieFire', 'pounce'],
  ffb: ['arcaneBlast', 'arcaneMissiles', 'pyroblast', 'scorch', 'frostfireBolt', 'fireBlast', 'fireball', 'iceLance'],
  fire: ['flamestrike', 'frostbolt', 'pyroblast', 'scorch', 'fireball', 'fireBlast', 'arcaneBlast', 'arcaneMissiles', 'blastWave'],
  frost: ['scorch', 'blizzard', 'arcaneBlast', 'iceLance', 'frostbolt', 'coneOfCold', 'arcaneMissiles', 'fireBlast'],
  fury: ['rend', 'overpower', 'sunderArmor', 'whirlwind', 'bloodthirst', 'heroicStrike', 'execute', 'cleave', 'hamstring'],
  fury2h: ['rend', 'overpower', 'sunderArmor', 'whirlwind', 'bloodthirst', 'heroicStrike', 'execute', 'cleave', 'hamstring'],
  hemoSf: ['backstab', 'ghostlyStrike', 'sliceAndDice', 'shank', 'hemorrhage', 'eviscerate', 'garrote', 'ambush', 'rupture', 'sinisterStrike'],
  holyPaladin: ['oathOfLight', 'holyShockHeal', 'flashOfLight', 'holyLight', 'lightsVigil', 'cleanse'],
  holyPriest: ['prayerOfMending', 'prayerOfHealing', 'renew', 'flashHeal', 'heal', 'greaterHeal', 'powerWordShield'],
  holyShock: ['hammerOfWrath', 'sealOfRighteousness', 'sealOfCommand', 'holyStrike', 'judgement', 'consecration', 'holyShock', 'exorcism'],
  marksmanship: ['striderKick', 'wingClip', 'scorpidSting', 'volley', 'immolationTrap', 'huntersMark', 'arcaneShot', 'aimedShot', 'serpentSting', 'multiShot', 'explosiveTrap', 'sniperShot', 'aimedShotRank1', 'serpentStingRank4', 'raptorStrike', 'mongooseBite', 'counterattack'],
  prot: ['execute', 'cleave', 'thunderClap', 'shieldBlock', 'shieldSlam', 'revenge', 'sunderArmor', 'heroicStrike', 'demoralizingShout', 'rend'],
  protPaladin: ['holyShock', 'sealOfFury', 'consecration', 'judgement', 'holyShield', 'holyStrike', 'exorcism'],
  restoDruid: ['removeCurse', 'healingTouch', 'rejuvenation', 'regrowth', 'swiftmend', 'abolishPoison'],
  restoShaman: ['curePoison', 'lesserHealingWave', 'riptide', 'chainHeal', 'healingWave', 'cureDisease'],
  retribution: ['sealOfTheCrusader', 'hammerOfWrath', 'sealOfCommand', 'judgement', 'holyStrike', 'sealOfRighteousness', 'consecration', 'exorcism'],
  shadow: ['devouringPlague', 'shadowWordPain', 'mindBlast', 'mindFlay', 'shadowWordDeath'],
  smite: ['holyNova', 'shadowWordPain', 'holyFire', 'smite', 'penance', 'smiteR5', 'holyFireR5', 'wand'],
  subtlety: ['backstab', 'ghostlyStrike', 'sliceAndDice', 'shank', 'hemorrhage', 'deathMark', 'garrote', 'ambush', 'rupture', 'sinisterStrike'],
  survival: ['striderKick', 'wingClip', 'scorpidSting', 'volley', 'immolationTrap', 'huntersMark', 'multiShot', 'arcaneShot', 'serpentSting', 'aimedShot', 'explosiveTrap', 'sniperShot', 'aimedShotRank1', 'serpentStingRank4', 'raptorStrike', 'mongooseBite', 'counterattack'],
  svMelee: ['arcaneShot', 'huntersMark', 'summonHawk', 'immolationTrap', 'mongooseBite', 'raptorStrike', 'striderKick', 'explosiveTrap', 'wingClip', 'serpentSting', 'multiShot'],
  svWeave: ['counterattack', 'sniperShot', 'wingClip', 'explosiveTrap', 'immolationTrap', 'striderKick', 'arcaneShot', 'raptorStrike', 'multiShot', 'serpentSting', 'mongooseBite', 'huntersMark', 'volley', 'scorpidSting'],
};
for (const [spec, main] of Object.entries(MAIN_BARS)) {
  if (!SPECS[spec]) continue;
  const moved = new Set(main);
  SPECS[spec].bars = Object.fromEntries(Object.entries(SPECS[spec].bars).map(([k, ids]) => [k, k === 'main' ? [...main] : ids.filter((id) => !moved.has(id))]));
}

// A spec's base (the spec it is a build of), and the builds of a base in menu order.
export const baseSpec = (spec) => (SPECS[spec] && SPECS[spec].base) || spec;
export const buildsOf = (base) => Object.keys(SPECS).filter((k) => baseSpec(k) === base);

// ---- professions ------------------------------------------------------------------------------------------------
// The two professions (js/wowsims.js PROFESSIONS): each spec's as its wowsims preset has them (ui/specs/*/presets.ts
// OtherDefaults), by class with the specs that differ; the hunter and rogue presets take none.
const CLASS_PROFESSIONS = {
  warrior: ['Engineering', 'Blacksmithing'], mage: ['Engineering', 'Tailoring'], warlock: ['Engineering', 'Tailoring'],
  paladin: ['Engineering', 'Blacksmithing'], priest: ['Enchanting', 'Tailoring'], shaman: ['Leatherworking', 'Enchanting'],
  druid: ['Engineering', 'Enchanting'],
};
const SPEC_PROFESSIONS = {
  protPaladin: ['Engineering', 'Enchanting'], holyPaladin: ['Enchanting'], holyPriest: ['Tailoring', 'Enchanting'],
  enhancement: ['Engineering', 'Leatherworking'], balance: ['Enchanting', 'Leatherworking'], restoDruid: ['Tailoring', 'Enchanting'],
  feralBear: ['Engineering', 'Blacksmithing'], // wowsims 4779395
};
for (const [spec, def] of Object.entries(SPECS)) {
  def.loadout = { ...def.loadout, professions: SPEC_PROFESSIONS[spec] || SPEC_PROFESSIONS[baseSpec(spec)] || CLASS_PROFESSIONS[def.classId || 'warrior'] || [] };
}

export const DEFAULT_SPEC = 'fury';
