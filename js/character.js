// Turns a loadout (race, gear, consumables, buffs - the same shape as a wowsims export) into the
// character sheet the fight engine uses.
import { DB } from './data/db.js';
import { rangedKind } from './data/ranged-shots.js';
import { BLOCK_VALUE_PER_STR, DEFAULT_GEAR, DEFAULT_TALENTS, RACES, RACIALS, RATING, STAT } from './data/warrior.js';
import { CLASS_STATS, MANA } from './data/class-stats.js';
import { BUFF_GROUPS, EXPOSE_ARMOR, IMBUE_EXTRAS, IMBUE_PROCS, WEAPON_IMBUE_EXTRAS, armorDebuffOf, effectLevel } from './data/buffs.js';
import { DEFAULT_ZONE, NATURAL_FLASKS, ZONES } from './data/zones.js';
import { fightConditions, gameZone, inArea, isAgainst } from './conditions.js';
import { ITEM_AREA_STATS, ITEM_MOB_STATS } from './data/conditions-data.js';
import { CONSUMABLE_ICONS } from './data/consumable-icons.js';
import { POTION_ACTIONS, POTION_CLASSES } from './data/potion-classes.js';

const itemsById = new Map(DB.items.map((i) => [i.id, i]));
const enchantsById = new Map(DB.enchants.map((e) => [e.id, e]));
const suffixesById = new Map(DB.suffixes.map((s) => [s.id, s]));
const consumablesById = new Map(DB.consumables.map((c) => [c.id, c]));
// The oils' combat spells (buffs.js IMBUE_PROCS), which the trainer's spell list does not carry: a school damage roll
// with its spell power coefficient (spc).
for (const p of Object.values(IMBUE_PROCS)) {
  DB.spells[p.spell] ||= { id: p.spell, n: p.name, sc: p.school, fx: [{ t: 'E_SCHOOL_DAMAGE', bp: (p.min + p.max) / 2, v: 2 * (p.max - p.min) / (p.min + p.max), spc: p.coef }] };
}

export const SLOT_NAMES = ['Head', 'Neck', 'Shoulder', 'Back', 'Chest', 'Wrist', 'Hands', 'Waist', 'Legs',
  'Feet', 'Finger 1', 'Finger 2', 'Trinket 1', 'Trinket 2', 'Main Hand', 'Off Hand', 'Ranged'];
// wowsims WeaponType -> WeaponSkill (sim/core/character_constants.go): 1 axe, 2 dagger, 3 fist, 4 mace, 6 polearm, 8 staff, 9 sword.
const ONE_HAND_WEAPON_SKILL = { 1: 1, 2: 9, 3: 10, 4: 3, 9: 5 };
const TWO_HAND_WEAPON_SKILL = { 1: 2, 4: 4, 6: 7, 8: 8, 9: 6 };
export const MH_SLOT = 14;
export const OH_SLOT = 15;
export const RANGED_SLOT = 16;
const RANGED_AP = 15; // the wowsims stat index of ranged attack power
const TRINKET_SLOTS = { 12: 'trinket1', 13: 'trinket2' };

// The wowsims Fury defaults (ui/specs/warrior/dps/presets.ts and shared/presets.ts). SAF-T Clever Dynamite (260814)
// as wowsims 66ad311: the warrior default explosive, which the Fury and Arms Engineering groups now throw. Since wowsims
// #1185 (8bae1a8) only Elixir of the Mongoose among the elixirs, with Juju Power, Juju Might, Bogling Root and
// R.O.I.D.S. beside it (Ferocity and Winterfall Firewater add nothing under them). Flask of Natural Aggression since
// wowsims #1505 (e27a7c4). Elemental Sharpening Stones on both hands since wowsims #1633 (c1e860c): the stone fits any
// weapon type. Not modelled: the Goblin Sapper Charge, and Dragonbreath
// Chili, which wowsims 5584c4b adds to the warrior defaults (with the spell damage consumables its breath takes, 3c4116c).
export const DEFAULT_LOADOUT = {
  race: 'RaceOrc',
  items: DEFAULT_GEAR,
  talentsString: DEFAULT_TALENTS,
  consumables: {
    flaskId: 274274, foodId: 20452, elixirIds: [13452], extraIds: [12451, 12460, 5206, 8410], mhImbueId: 18262, ohImbueId: 18262, resourcePotId: 13442, explosiveId: 260814,
  },
  buffs: { greaterBlessingOfKings: true, greaterBlessingOfMight: 1 },
  raidBuffs: { prayerOfFortitude: true, giftOfTheWild: true, strengthOfEarthTotem: 1, windfuryTotem: true, leaderOfThePack: true },
  partyBuffs: {},
  debuffs: { giftOfArthas: true, faerieFire: true, sunderArmor: true, curseOfRecklessness: true },
  trainer: { sunderHelp: true, warriors: 2 },
  adjust: {},
};

const FALLBACK_WEAPON = { name: 'Fallback 1H sword', min: 89, max: 165, speed: 2.6, norm: 2.4, flat: 0, skill: 0, twoHand: false };

const DAGGER = 2;
const SHIELD = 7; // wowsims WeaponType
const normalizedSpeed = (item) => (item.ht === 4 ? 3.3 : item.wt === DAGGER ? 1.7 : 2.4);

export const lookupItem = (id) => itemsById.get(id);
export const lookupConsumable = (id) => consumablesById.get(id);
export const spell = (id) => DB.spells[id];

function addStats(acc, sparse, scale = 1) {
  if (!sparse) return;
  for (const [k, v] of Object.entries(sparse)) acc[k] = (acc[k] || 0) + v * scale;
}

// wowsims ConsumableType (proto/common.proto): Elixir 11, Scroll 4. Bogling Root 5206, Juju Power 12451 and Juju Might
// 12460 are no elixirs in the game files but count with them (wowsims #1185 tools/database/overrides.go
// ConsumablesCountWithElixirs, db.json counts_with_elixirs).
const ELIXIR_TYPE = 11;
const SCROLL_TYPE = 4;
const COUNTS_WITH_ELIXIRS = new Set([5206, 12451, 12460]);
// Scrolls whose stats count outside the elixirs' and the raid buffs that overwrite those: Scroll of Cat Familiar 277493,
// whose Intellect stacks with Elixir of Intellect and Arcane Intellect (wowsims #1739 9617514/842c2c9, EV-0329:
// overrides.go ScrollsStackWithElixirs, db.json stacks_with_elixirs, consumable_stats.go countsWithElixirs).
const STACKS_WITH_ELIXIRS = new Set([277493]);
// Whether only the strongest source of each of its stats counts, elixirs, scrolls and the Jujus together.
export const countsWithElixirs = (c) => c.ty === ELIXIR_TYPE || (c.ty === SCROLL_TYPE && !STACKS_WITH_ELIXIRS.has(c.id)) || COUNTS_WITH_ELIXIRS.has(c.id);
// The crit percent an elixir's spell gives (it is not among its stats).
export const elixirCrit = (c) => Math.max(0, ...(c.fx || []).flatMap((fx) => ((DB.spells[fx.b] || {}).fx || []).filter((e) => e.a === 'A_MOD_CRIT_PCT').map((e) => e.bp || 0)));
// The raid buffs that overwrite the elixirs and scrolls of their stat, with what they give, where they are on.
export const raidElixirStats = (loadout) => [['arcaneBrilliance', 'int'], ['prayerOfSpirit', 'spi'], ['prayerOfFortitude', 'sta']]
  .filter(([key]) => effectLevel((loadout.raidBuffs || {})[key]))
  .map(([key, stat]) => ({ name: BUFF_GROUPS[0].buffs[key].name, stats: { [STAT[stat]]: BUFF_GROUPS[0].buffs[key].stats[0][stat] } }));

// Percentage effects a consumable's spell grants that the wowsims stats list does not carry.
function spellPercentExtras(spellId, out) {
  const sp = DB.spells[spellId];
  if (!sp) return;
  for (const e of sp.fx) {
    if (e.t !== 'E_APPLY_AURA') continue;
    // The elixirs' crit bids in one wowsims category (ElixirCrit), for attacks and spells: the strongest counts (a Feral
    // cat with Elixir of Sages and Elixir of the Grizzly crits 2% more in wowsims, not 4%). Only elixirs grant crit.
    if (e.a === 'A_MOD_CRIT_PCT') out.consumableCrit = Math.max(out.consumableCrit || 0, e.bp || 0);
    if (e.a === 'A_MOD_HIT_CHANCE') out.hitPct += e.bp || 0;
    if (e.a && e.a.startsWith('A_MOD_MELEE_HASTE')) out.hastePct += e.bp || 0;
  }
}

// A Natural flask's zone bonus (wowsims sim/common/forever/consumables_natural_flasks.go): the spell's A_DUMMY
// states a percent, and the auras after it say what it is (hit, crit, expertise or attack speed). The game
// files give those auras no amount, so only this reading counts them. Only in the zones that grant it.
function naturalFlaskBonus(c, pct, inZone) {
  const sp = (c.fx || [])[0] && DB.spells[c.fx[0].b];
  if (!sp || !inZone) return;
  const at = sp.fx.findIndex((e) => e.a === 'A_DUMMY');
  if (at < 0) return;
  const value = sp.fx[at].bp || 0;
  for (const e of sp.fx.slice(at + 1)) {
    if (e.a === 'A_MOD_HIT_CHANCE') pct.hitPct += value;
    else if (e.a === 'A_MOD_CRIT_PCT') pct.critPct += value; // on top of an elixir's 2% (no ElixirCrit bid) and the raid crit
    else if (e.a === 'A_MOD_EXPERTISE') pct.expertisePct += value;
    else if (e.a === 'A_MOD_MELEE_RANGED_HASTE_2') pct.hastePct += value;
  }
}

// Extra attack procs whose row states the chance against one creature family (its ProcChance column) and, on its
// second effect, how many times likelier a hit on that family is: a hit on any other target rolls the column divided
// by that factor (wowsims items_weapons.go registerLikelierExtraAttack, 8402907 / c119e09). The family is the one
// picked in the fight's conditions: Hand of Justice 1% (15600: 3%, 3 times as likely against Dwarves; measured 0.97%
// on other targets), Ironfoe 3% (1301046: 6%, 2 times as likely against Orcs).
const LIKELIER_AGAINST = { 11815: { family: 'dwarf', factor: 3 }, 11684: { family: 'orc', factor: 2 } };

// Darkmoon Card: Heroism's proc heals twice as often in Strongholds and Cities (AreaType 10; wowsims items_trinkets.go
// newEntryRateItemEffect 19287).
const OFTENER_IN = { 19287: { area: 10, factor: 2 } };

// Stormshroud Armor's procs by set pieces, from the game data (spells_auto_gen.go): 18979, 10%: 20 Nature damage (18980);
// 23863, 3% (4% and 30 energy before the 20 November hotfix): 18 energy (23864), which only an energy user gains.
DB.spells[18980] ||= { id: 18980, n: 'Lightning', sc: 8, dt: 1, fx: [{ t: 'E_SCHOOL_DAMAGE', bp: 20, v: 0.5 }] };
DB.spells[23864] ||= { id: 23864, n: 'Revitalize', sc: 8, fx: [{ t: 'E_ENERGIZE', bp: 18, m: 3 }] };
const STORMSHROUD = [
  [2, { name: 'Lightning', source: 'Stormshroud Armor', icon: 'spell_nature_lightning', hand: 'any', ppm: 0, chance: 0.1, icd: 0, weapon: false, fx: { b: 18980 } }],
  [3, { name: 'Revitalize', source: 'Stormshroud Armor', icon: 'spell_nature_lightningoverload', hand: 'any', ppm: 0, chance: 0.03, icd: 0, weapon: false, fx: { b: 23864 } }],
];

// The Tier 1 sets' 4-piece bonus against one creature type (hotfix push 114916's other spell is flat: computeSheet):
// attack power 36 (1301095, 1301088, 1301075, 1301084, 1301090) or spell damage 21 (1301079, 1301087, 1301094,
// 1301092). The hunter's Wildstalker Armor (1301078, Beasts) is the hunter fight's own beastAp.
const SET_VERSUS = {
  'Battlegear of Glory': ['humanoid', 'ap', 36], 'Grimstitch Armor': ['humanoid', 'ap', 36], 'Grovekeeper Ferocity': ['demon', 'ap', 36],
  'Justice Battlegear': ['undead', 'ap', 36], "The Spiritcaller's Rage": ['elemental', 'ap', 36],
  'Manaflare Regalia': ['elemental', 'spellPower', 21], 'Raiments of Conviction': ['undead', 'spellPower', 21],
  'Demonheart Raiment': ['demon', 'spellPower', 21], "The Spiritcaller's Storm": ['elemental', 'spellPower', 21],
};

// Equip procs on a landed harmful spell hit, which the caster fight rolls (caster.js rollSpellHitProcs) and a melee hit
// never does: their trigger row is not in our database, so the chance is wowsims'. Draconic Infused Emblem (22268,
// wowsims items_trinkets.go): 1318931 rolls its 8% ProcChance (an override) on each enemy a harmful spell lands on, each
// Arcane Missiles missile on its own, for Draconic Infused Emblem (1318930): 35 spell damage for 10 sec (doubled against
// Dragonkin, which our targets never are).
const SPELL_HIT_PROCS = { 22268: 0.08 };

// Equip procs whose trigger states no rate in the game files, at the rate wowsims' override gives the trigger row: Heart
// of Wyrmthalak (22321): 27656 at 1.95 procs per minute on landed melee and ranged hits, on the attacking weapon's speed,
// with no cooldown, for Flame Lash (27655: 140 Fire, 3 times as much to Orcs, which our targets never are) (wowsims
// 8c0943d spell_overrides.go, 1.95 since 1380e5b, EV-0133). Highborne Research Tablet (260205): 1318159 at 2.95 procs
// per minute on landed damaging hits, a weapon hit (Auto Shot and ranged specials on the ranged weapon) on its weapon's
// speed, for Ancient Power (1265634: 69 to 81 Arcane, a magic hit and crit; doubled against Naga and Satyrs, which our
// targets never are) (wowsims items_trinkets.go, spells_auto_gen.go override). Its rolls on spell hits, priced on their
// cast time, are left out: no spec that wears it casts spells. Darkmoon Card: Maelstrom (19289): 23686 at 1 proc per
// minute on landed melee hits, for Lightning Strike (23687: 250 Nature; doubled against Aquatic enemies, which our targets
// never are) (wowsims stat_bonus_procs_auto_gen.go, spells_auto_gen.go override).
const PROC_PPM = { 19289: 1, 22321: 1.95, 260205: 2.95 };

// Enchants whose speed the wowsims stats list carries as pseudo stats (db.json unitStats.pseudoStats 20/21/22: melee,
// ranged and spell haste percent), which our enchant entries leave out. Arcanum of Rapidity (2543, 22841): 1% attack
// speed and, since the 2026-12-22 evening hotfix, 1% casting speed (A_MOD_MELEE_RANGED_HASTE_2 and
// A_MOD_CASTING_SPEED_NOT_STACK; wowsims 6ac17e1). Each enchanted item multiplies on its own: on head and legs it is
// 1.01 * 1.01 (wowsims sim/core/enchant_speed_test.go TestEquipSpeedAppliesPerItem).
const ENCHANT_SPEED = { 2543: 0.01 };

// Weapon procs whose trigger is not what the wearer gains: Malown's Slam (13393): its chance on hit 17500 (2 procs per
// minute, wowsims' override weapon_procs.go since 1380e5b, EV-0150) is the stun alone, which we leave out as wowsims does, and each
// proc puts Surge of Strength (17499: 53 Strength for 20 sec) on the wearer, a spell no effect of 17500 casts (wowsims
// 1db374c items_weapons.go, NewSpellDataAuraProc TriggerSpellID 17500 BuffSpellID 17499).
const PROC_BUFF = { 13393: { name: 'Surge of Strength', fx: { b: 17499, d: 20000, s: { 0: 53 } } } };

// A proc from an item or enchant, or null if the trigger rate cannot be worked out.
function makeProc(fx, name, icon, hand, kind = 'item') {
  const sp = DB.spells[fx.b];
  let ppm = fx.proc.ppm || 0;
  let chance = fx.proc.pc || 0;
  let icd = (fx.proc.icd || 0) / 1000;
  let buff = fx.b;
  // A buff that is itself a proc aura (Hand of Justice style): its trigger is what happens.
  if (sp && !ppm && !chance) {
    const trigger = sp.fx.find((e) => e.a === 'A_PROC_TRIGGER_SPELL' && e.tr);
    if (sp.ppm) ppm = sp.ppm;
    else if (sp.pc && sp.pc < 100) chance = sp.pc / 100;
    if (trigger) buff = trigger.tr;
    if (sp.icd) icd = sp.icd / 1000;
  }
  if (!ppm && !chance) return null;
  // A weapon proc: a weapon enchant's, or a weapon's chance on hit, whose rate the entry states. An equip aura (a
  // proc rate on its spell) is none, even on a weapon, nor is a shield's (wowsims core/aura_helpers.go IsWeaponProc).
  const weapon = kind === 'enchant' || (kind === 'weapon' && !!(fx.proc.ppm || fx.proc.pc));
  // A weapon proc whose row has melee DefenseType is a strike, a special hit (wowsims R-0040, b2c544e): one that deals
  // no damage rolls its own hit and lands its debuff only where that does (Lacerations 10370, Puncture Armor 17315;
  // wowsims dd2ddf5 attachDebuffStrike), and one a main-hand white swing cast rolls the weapon procs once more (35b669d,
  // unit.js rollProcs). A strike's row cooldown is the proc's internal cooldown where it has none (Toofbreak 1320269,
  // 100 ms; wowsims 0367842 applySpellDataDamageProc).
  const row = DB.spells[buff];
  // Ravager's Bladestorm (a periodic trigger) and extra attacks are no strike.
  const strike = weapon && !!row && row.dt === 2
    && !row.fx.some((e) => e.a === 'A_PERIODIC_TRIGGER_SPELL' || e.t === 'E_TRIGGER_SPELL' || e.t === 'E_ADD_EXTRA_ATTACKS');
  if (strike && !icd && row.cd) icd = row.cd / 1000;
  const debuffStrike = strike && !row.fx.some((e) => e.t === 'E_SCHOOL_DAMAGE');
  return { name: (row && row.n) || name, source: name, icon, hand, ppm, chance, icd, weapon, strike, debuffStrike, fx: { ...fx, b: buff } };
}

// Builds the sheet from a wowsims-shaped loadout. Returns { sheet, notes, gear }.
// opts.zone: a ZONES key. opts.conditions: where and against what the fight is (js/conditions.js fightConditions); left
// out, the zone's own. They decide the Natural flasks' zone bonus and what the gear adds in an area or against a creature.
export function computeSheet(loadout, opts = {}) {
  const notes = [];
  const race = RACES[loadout.race] || RACES.RaceOrc;
  if (!RACES[loadout.race]) notes.push(`Unknown race "${loadout.race}", using Orc.`);
  const cond = opts.conditions || fightConditions({ zone: ZONES[opts.zone] ? opts.zone : DEFAULT_ZONE });
  const zoneName = (gameZone(cond.zoneId) || ZONES.trainingGrounds).name;

  const s = {}; // sparse stat totals from gear, enchants and consumables
  const pct = { critPct: 0, hitPct: 0, hastePct: 0, expertisePct: 0, consumableCrit: 0, imbueCrit: 0, mhImbueCrit: 0, spellCrit: 0, castSpeed: 0 };
  const gear = [];
  const procs = [];
  const uses = {};
  let mh = null;
  let oh = null;
  let ranged = null;
  let shield = false;
  let bsT2Pieces = 0;
  let enchantSpeedMult = 1; // melee, ranged and casting speed from enchants (ENCHANT_SPEED)
  const sets = {}; // set name -> pieces worn
  const against = {}; // stats that count against this fight's creature type alone (stat numbers, as s)
  const itemSkill = {}; // wowsims WeaponSkill -> weapon skill the worn items add (every copy counts)

  (loadout.items || []).forEach((spec, slot) => {
    if (!spec || !spec.id) return;
    const item = itemsById.get(spec.id);
    if (!item) {
      // wowsims moved its database to the official Forever game data on 28 Oct 2026, dropping beta-only items.
      notes.push(`${SLOT_NAMES[slot] || 'Slot ' + slot}: item ${spec.id} is not in the item database (wowsims dropped beta-only items on 28 Oct 2026); the slot is left empty, so pick a replacement or re-import from wowsims.`);
      return;
    }
    addStats(s, item.s);
    for (const [k, v] of Object.entries(item.ws || {})) itemSkill[k] = (itemSkill[k] || 0) + v;
    // What it adds in the fight's areas, and against its target's creature type (every copy counts; wowsims database.go
    // areaStats, attack_table_helpers.go addItemMobTypeStats). A p number is a crit percent (PseudoStat 14 melee, 15 spell).
    for (const [area, stats] of ITEM_AREA_STATS[item.id] || []) {
      if (!cond.areas.includes(area)) continue;
      const { p14 = 0, p15 = 0, p25, ...plain } = stats;
      addStats(s, plain);
      pct.critPct += p14;
      pct.spellCrit += p15;
    }
    for (const [mobs, stats] of ITEM_MOB_STATS[item.id] || []) if (isAgainst(cond, mobs)) addStats(against, stats);
    let suffixName = '';
    if (spec.randomSuffix) {
      const suf = suffixesById.get(spec.randomSuffix);
      if (suf && item.rp) {
        for (const [k, v] of Object.entries(suf.s)) s[k] = (s[k] || 0) + Math.round((item.rp * v) / 10000);
        suffixName = ' ' + suf.n;
      }
    }
    const hand = slot === MH_SLOT ? 'mh' : slot === OH_SLOT ? 'oh' : 'any';
    let enchantName = '';
    let flat = 0;
    if (spec.enchant) {
      const ench = enchantsById.get(spec.enchant);
      if (ench) {
        addStats(s, ench.s);
        enchantSpeedMult *= 1 + (ENCHANT_SPEED[ench.id] || 0);
        flat += ench.wd || 0;
        enchantName = ench.n;
        for (const fx of ench.fx || []) {
          if (!fx.proc) continue;
          const p = makeProc(fx, ench.n.replace(/^Enchant (Weapon|2H Weapon) - /, ''), 'spell_holy_blessingofstrength', hand, 'enchant');
          if (p) procs.push(p);
        }
      } else {
        notes.push(`${SLOT_NAMES[slot]}: enchant ${spec.enchant} is not in the database.`);
      }
    }
    for (const fx of item.fx || []) {
      if (fx.proc && SPELL_HIT_PROCS[item.id]) {
        procs.push({ name: (DB.spells[fx.b] && DB.spells[fx.b].n) || item.n, source: item.n, icon: item.ic, hand: 'any', ppm: 0, chance: SPELL_HIT_PROCS[item.id], icd: 0, weapon: false, spellHit: true, fx });
      } else if (fx.proc) {
        const p = makeProc(PROC_PPM[item.id] ? { ...fx, proc: { ...fx.proc, ppm: PROC_PPM[item.id] } } : fx, item.n, item.ic, hand, hand !== 'any' && item.sp ? 'weapon' : 'item');
        if (p && LIKELIER_AGAINST[item.id] && cond.family !== LIKELIER_AGAINST[item.id].family) p.chance /= LIKELIER_AGAINST[item.id].factor;
        if (p && OFTENER_IN[item.id] && inArea(cond, OFTENER_IN[item.id].area)) p.ppm *= OFTENER_IN[item.id].factor;
        if (p && PROC_BUFF[item.id]) Object.assign(p, { name: PROC_BUFF[item.id].name, fx: { ...p.fx, ...PROC_BUFF[item.id].fx } });
        if (p) procs.push(p); else notes.push(`${item.n}: its proc is not modelled.`);
      } else if (fx.use && (TRINKET_SLOTS[slot] || slot === MH_SLOT)) {
        // A trinket, or a weapon you can use (Manual Crowd Pummeler).
        uses[TRINKET_SLOTS[slot] || 'weapon'] = { id: item.id, name: item.n, icon: item.ic, fx, cd: (fx.use.cd || 0) / 1000, cat: fx.use.cat, ccd: (fx.use.ccd || 0) / 1000 };
      }
    }
    if (item.set === 'Battlegear of Wrath') bsT2Pieces++;
    if (item.set) sets[item.set] = (sets[item.set] || 0) + 1;
    if (slot === OH_SLOT && item.wt === SHIELD) shield = true;
    gear.push({ slot, id: item.id, name: item.n + suffixName, icon: item.ic, quality: item.q, enchant: enchantName, enchantId: enchantName ? spec.enchant : null, wt: item.wt, ht: item.ht, set: item.set });

    if (item.sp && (slot === MH_SLOT || slot === OH_SLOT)) {
      const w = {
        id: item.id, name: item.n, min: item.mn, max: item.mx, speed: item.sp, norm: normalizedSpeed(item), flat,
        skill: race.skill[item.wt] || 0, twoHand: item.ht === 4, icon: item.ic,
        type: item.wt, // wowsims WeaponType: 1 axe, 2 dagger, 3 fist, 4 mace, 6 polearm, 8 staff, 9 sword (Weaponmaster)
      };
      if (slot === MH_SLOT) mh = w; else oh = w;
    }
    // A bow, gun or crossbow (a hunter's Auto Shot): normalized at 2.8 as every ranged weapon. A scope's weapon damage
    // (Sniper Scope 664: 7) adds to each shot as a weapon enchant's does (wowsims db.json enchant weaponDamage).
    if (item.sp && slot === RANGED_SLOT && item.t === 14) {
      ranged = { name: item.n, min: item.mn, max: item.mx, speed: item.sp, norm: 2.8, flat, icon: item.ic, scope: spec.enchant || 0, kind: rangedKind(item.ic, item.n) };
    }
  });
  // Item weapon skill (Edgemaster's Handguards, Death's Sting): wowsims #974 sim/core/weapon_skill.go addItemWeaponSkills
  // adds it to the weapon skill of the weapons it names (sim/core/character_constants.go one-/twoHandWeaponSkills).
  for (const w of [mh, oh]) if (w) w.skill += itemSkill[(w.twoHand ? TWO_HAND_WEAPON_SKILL : ONE_HAND_WEAPON_SKILL)[w.type]] || 0;

  // Consumables (wowsims ConsumesSpec). Weapon imbues that are not poisons give their stats (Scroll of Imbue Precision).
  for (const key of ['mhWeaponImbueId', 'ohWeaponImbueId']) {
    const c = (loadout.consumables || {})[key] && consumablesById.get(loadout.consumables[key]);
    if (!c) continue;
    const weapon = key === 'mhWeaponImbueId' ? mh : oh;
    if (!scrollFits(c, weapon)) { notes.push(`${c.n} cannot be applied to ${weapon ? weapon.name : 'no weapon'}.`); continue; }
    addStats(s, c.s);
    const extra = WEAPON_IMBUE_EXTRAS[c.id];
    if (extra) { pct.spellCrit += extra.spellCritPct || 0; pct.castSpeed += extra.castSpeedPct || 0; }
  }
  const cons = loadout.consumables || {};
  const consIds = [cons.flaskId, cons.foodId, cons.conjuredId, ...(cons.elixirIds || []), ...(cons.extraIds || [])].filter(Boolean);
  // Each stat the elixirs and scrolls grant counts only the strongest one's amount (wowsims #1185/#1192, R-0054:
  // consumable_stats.go consumableAura, ExclusivePerStat(ElixirStatCategory) for elixirs, scrolls and
  // CountsWithElixirs), the Jujus and Bogling Root with them: beside Juju Power, Scroll of Strength IV adds nothing.
  // Added once the raid buffs are known, below.
  const elixirBest = {};
  const bestOf = (acc, sparse) => { for (const [k, v] of Object.entries(sparse || {})) acc[k] = Math.max(acc[k] || 0, v); };
  for (const id of consIds) {
    const c = consumablesById.get(id);
    if (!c) { notes.push(`Consumable ${id} is not in the database.`); continue; }
    if (countsWithElixirs(c)) bestOf(elixirBest, c.s);
    else addStats(s, c.s);
    if (NATURAL_FLASKS.has(id)) {
      naturalFlaskBonus(c, pct, cond.flaskBonus);
      if (!cond.flaskBonus) notes.push(`${c.n} gives its bonus only in Mount Hyjal, Hyjal Summit and the Barrow Deeps; in ${zoneName} it gives Stamina only.`);
      continue;
    }
    for (const fx of c.fx || []) spellPercentExtras(fx.b, pct);
  }
  for (const [key, weapon] of [['mhImbueId', mh], ['ohImbueId', oh]]) {
    const c = cons[key] && consumablesById.get(cons[key]);
    // Weightstones go on blunt weapons (maces, staves, fist weapons), sharpening stones on edged ones.
    if (c && weapon && !stoneFits(c, weapon)) { notes.push(`${c.n} cannot be applied to ${weapon.name}.`); continue; }
    if (c && weapon) {
      weapon.flat += c.wd || 0;
      addStats(s, c.s);
      const extra = IMBUE_EXTRAS[c.id];
      if (extra) {
        pct.critPct += extra.critPct || 0; pct.imbueCrit += extra.critPct || 0; pct.spellCrit += extra.spellCritPct || 0;
        if (key === 'mhImbueId') pct.mhImbueCrit += extra.critPct || 0;
      }
      // An oil's spell on the weapon's hits (Shadow Oil, Frost Oil).
      const oil = IMBUE_PROCS[c.id];
      if (oil) procs.push({ name: oil.name, source: c.n, icon: oil.icon, hand: key === 'mhImbueId' ? 'mh' : 'oh', ppm: 0, chance: oil.chance, icd: oil.icd, weapon: true, fx: { b: oil.spell } });
    }
  }
  // wowsims' three potion picks (ConsumesSpec resource_pot_id, offensive_pot_id, defensive_pot_id), each its own
  // button, one timer between them (category 4) and one potion a fight; conjured: Thistle Tea, Demonic Rune, a mana
  // gem. Each shows the item's own icon.
  for (const [action, field] of [['potion', 'resourcePotId'], ['offensivePotion', 'offensivePotId'], ['defensivePotion', 'defensivePotId'],
    ['explosive', 'explosiveId'], ['conjured', 'conjuredId']]) {
    const c = cons[field] && consumablesById.get(cons[field]);
    const fx = c && (c.fx || []).find((f) => f.use);
    if (!fx) continue;
    uses[action] = { id: c.id, name: c.n, icon: consumableIcon(c), fx, cd: (fx.use.cd || 0) / 1000, cat: fx.use.cat, ccd: (fx.use.ccd || 0) / 1000,
      oncePerFight: POTION_ACTIONS.includes(action), consumable: true };
  }

  // Raid buffs, blessings and boss debuffs.
  // armor / minorArmor: taken off the boss; playerArmor: yours (Gift of the Wild).
  const b = { str: 0, agi: 0, sta: 0, int: 0, spi: 0, spiMult: 0, spellPower: 0, spellCritPct: 0, mp5: 0, energizeMp5: 0, spellDmgTaken: 0, holyTaken: 0, jow: 0, ap: 0, critPct: 0, raidCritPct: 0, statMult: 0, windfuryAp: 0, externalShout: 0, armor: 0, minorArmor: 0, raidShatter: 0, raidPuncture: 0, physDmgTaken: 0, playerArmor: 0 };
  // Values that do not stack (a wowsims category, or one of a kind): the strongest counts.
  const strongest = new Set(['windfuryAp', 'externalShout', 'minorArmor', 'raidCritPct']);
  const raidDebuffs = [];
  // Buffs in one wowsims category bid stat by stat (ExclusivePerStat): per category and stat the strongest counts
  // (the camp structures against the raid buffs and blessings, wowsims 1f64274, #1609).
  const catBest = {};
  for (const group of BUFF_GROUPS) {
    const settings = loadout[group.source] || {};
    for (const [key, def] of Object.entries(group.buffs)) {
      const lvl = Math.min(effectLevel(settings[key]), def.levels);
      if (!lvl) continue;
      if (group.source === 'debuffs') raidDebuffs.push({ name: def.name, icon: def.icon, key });
      for (const [k, v] of Object.entries(def.stats[lvl - 1])) {
        if (def.cat) catBest[`${def.cat}:${k}`] = Math.max(catBest[`${def.cat}:${k}`] ?? -Infinity, v);
        else if (strongest.has(k)) b[k] = Math.max(b[k], v);
        else b[k] += v;
      }
    }
  }
  for (const [id, v] of Object.entries(catBest)) {
    const k = id.slice(id.indexOf(':') + 1);
    if (strongest.has(k)) b[k] = Math.max(b[k], v);
    else b[k] += v;
  }
  b.armor += b.minorArmor;
  // Arcane Intellect, Prayer of Spirit and Power Word: Fortitude overwrite the elixirs and scrolls of their stat (wowsims
  // #1185/#1192 buffs_auto_gen.go ElixirCategory "ElixirStat", spelldata.Overwrites): an elixir's or scroll's Intellect,
  // Spirit or Stamina counts only above the raid buff's (none grants as much, so under it they add nothing).
  const raidStat = Object.assign({}, ...raidElixirStats(loadout).map((r) => r.stats));
  for (const [k, v] of Object.entries(elixirBest)) if (v > (raidStat[k] || 0)) s[k] = (s[k] || 0) + v;
  // An elixir's 2% crit stacks with Moonkin Aura and Leader of the Pack (wowsims 490b3bc, #1192: the druid rows lose
  // their ElixirCategory); only one elixir's crit counts (ElixirCrit).

  // Sunder Armor / Expose Armor: one of them (they do not stack).
  const armorDebuff = armorDebuffOf(loadout);
  const exposeLevel = armorDebuff === 'expose' ? 1 : 0;
  const sunder = {
    mode: armorDebuff === 'sunder' ? 'full' : armorDebuff === 'sunderHelp' ? 'help' : 'off',
    warriors: (loadout.trainer && loadout.trainer.warriors) || 2,
  };
  if (exposeLevel) raidDebuffs.unshift({ name: 'Expose Armor', icon: 'ability_warrior_riposte', key: 'exposeArmor' });
  const debuffs = loadout.debuffs || {};
  if (debuffs.sunderArmor && effectLevel(debuffs.exposeArmor)) {
    notes.push('Sunder Armor and Expose Armor are both on in the export; they do not stack, so only the stronger one applies.');
  }

  // Set bonuses wowsims applies as stats (sim/common/forever/items_sets.go): Dungeon Set 1 (Magister's Regalia,
  // Dreadmist Raiment, The Elements) 3 pieces +18 spell damage, 6 pieces 8 mana per 5 sec (Magister's 5-piece mana
  // proc is the mage fight's, The Elements' 5-piece The Furious Storm the shaman fight's).
  for (const set of ["Magister's Regalia", 'Dreadmist Raiment', 'The Elements']) {
    if ((sets[set] || 0) >= 3) b.spellPower += 18;
    if ((sets[set] || 0) >= 6) b.mp5 += 8;
  }
  // Sorcerer's Regalia, the Season of Discovery reissue of Dungeon Set 2 (ItemSetSorcerersRegaliaReissue): 3 pieces 8 mana
  // per 5 sec (18378), 6 pieces +23 spell damage and healing (14047); its 4-piece Sudden Insight is the mage fight's, its
  // 2-piece resistances and 5-piece freeze on being struck are not modelled.
  if ((sets["Sorcerer's Regalia"] || 0) >= 3) b.mp5 += 8;
  if ((sets["Sorcerer's Regalia"] || 0) >= 6) b.spellPower += 23;
  // The Five Thunders, the Season of Discovery reissue of Dungeon Set 2 (ItemSetTheFiveThundersReissue): 3 pieces 8 mana
  // per 5 sec (18378), 6 pieces +23 spell damage and healing (14047); its 4-piece The Furious Storm is the shaman fight's
  // (wowsims 9f85eb3), its 2-piece resistances and 5-piece disarm on being struck are not modelled.
  if ((sets['The Five Thunders'] || 0) >= 3) b.mp5 += 8;
  if ((sets['The Five Thunders'] || 0) >= 6) b.spellPower += 23;
  // Stormshroud Armor (item set 142, item_sets_auto_gen.go): procs on a landed melee attack from 2 and 3 pieces, 4 pieces
  // +14 attack power (9142).
  for (const [pieces, proc] of STORMSHROUD) if ((sets['Stormshroud Armor'] || 0) >= pieces) procs.push({ ...proc });
  if ((sets['Stormshroud Armor'] || 0) >= 4) b.ap += 14;
  // Beaststalker Armor: 3 pieces +30 attack power and ranged attack power, 6 pieces 8 mana per 5 sec (its 5-piece mana
  // proc is the hunter fight's).
  // Devilsaur Armor (item set 143, sim/common/forever/item_sets_auto_gen.go): 2 pieces Increased Hit Chance 02 (460230),
  // +2% melee and ranged hit and +2% spell hit; now in the wowsims Fury Pre-BiS set (wowsims 03b1393).
  let setSpellHit = 0;
  if ((sets['Devilsaur Armor'] || 0) >= 2) { pct.hitPct += 2; setSpellHit += 2; }
  let setRap = 0;
  if ((sets['Beaststalker Armor'] || 0) >= 3) { b.ap += 30; setRap += 30; }
  if ((sets['Beaststalker Armor'] || 0) >= 6) b.mp5 += 8;
  // The Tier 1 sets' second 4-piece spell, beside the bonus against a creature type (hotfix push 114916, wowsims 9aa8ca9
  // and 4d24cbd): Attack Power 24 (1335843: +24 attack power and ranged attack power) or Increase Spell Dam 14 (1335846:
  // +14 spell damage and healing). The bonuses against a creature type stay the class fights' (the hunter's beastAp).
  for (const set of ['Battlegear of Glory', 'Wildstalker Armor', 'Grimstitch Armor', 'Grovekeeper Ferocity', 'Justice Battlegear', "The Spiritcaller's Rage"]) {
    if ((sets[set] || 0) >= 4) { b.ap += 24; setRap += 24; }
  }
  for (const set of ['Manaflare Regalia', 'Raiments of Conviction', 'Demonheart Raiment', 'Grovekeeper Eclipse', "The Spiritcaller's Storm"]) {
    if ((sets[set] || 0) >= 4) b.spellPower += 14;
  }
  // The Tier 1 sets' other 4-piece spell, and Scale of the Gods' 2 pieces (1308237: 53 spell damage to Dragonkin).
  let versusAp = against[STAT.ap] || 0;
  let versusSpell = against[STAT.spellDmg] || 0;
  for (const [set, [creature, stat, amount]] of Object.entries(SET_VERSUS)) {
    if ((sets[set] || 0) < 4 || cond.creature !== creature) continue;
    if (stat === 'ap') versusAp += amount; else versusSpell += amount;
  }
  if ((sets['Scale of the Gods'] || 0) >= 2 && cond.creature === 'dragonkin') versusSpell += 53;
  const classId = opts.classId || loadout.classId || 'warrior';
  const cs = CLASS_STATS[classId] || CLASS_STATS.warrior;
  const base = cs.base;
  const mult = 1 + b.statMult;
  const str = (base.str + race.str + (s[STAT.str] || 0) + b.str) * mult;
  const agi = (base.agi + race.agi + (s[STAT.agi] || 0) + b.agi) * mult;
  const sta = (base.sta + race.sta + (s[STAT.sta] || 0) + b.sta) * mult;
  const int = (base.int + (race.int || 0) + (s[STAT.int] || 0) + b.int) * mult;
  const spi = (base.spi + (race.spi || 0) + (s[STAT.spi] || 0) + b.spi) * mult * (1 + b.spiMult) * (1 + ((RACIALS[loadout.race] || {}).spiMult || 0));
  const adj = loadout.adjust || {};
  const racial = RACIALS[loadout.race] || {};

  if (!mh) notes.push('No main-hand weapon found, using a fallback weapon.');

  const sheet = {
    race: RACES[loadout.race] ? loadout.race : 'RaceOrc',
    classId, // which class module plays it (js/classes)
    variant: loadout.variant || null, // a class played another way (the Feral druid: classes/index.js)
    form: loadout.form || null, // the form a Feral druid fights in: cat or bear
    classOptions: loadout.classOptions || null, // a class's own settings wowsims has (the warlock's demon)
    // The party buffs ticked, by key: a party item's own use adds nothing beside its party buff (unit.js applyEffect).
    partyBuffs: Object.keys(loadout.partyBuffs || {}).filter((k) => effectLevel(loadout.partyBuffs[k])),
    talents: loadout.talentsString ?? DEFAULT_TALENTS, // '' is a build with no talents (Reset in the Talents tab)
    str: Math.round(str),
    agi: Math.round(agi),
    int: Math.round(int),
    spi: Math.round(spi),
    statMult: mult,
    ap: Math.round(base.ap + str * cs.apPerStr + agi * cs.apPerAgi + (s[STAT.ap] || 0) + b.ap + versusAp + (adj.ap || 0)),
    // A hunter's ranged attack power: 2 per Agility, the ranged attack power on gear; and the bow, gun or crossbow.
    imbueCritPct: pct.imbueCrit, // a stone's crit, on the weapon it sharpens (not a hunter's shots)
    mhImbueCritPct: pct.mhImbueCrit, // the main-hand stone's share of it (a rogue's Death Mark cap)
    rap: Math.round((base.rap || 0) + agi * (cs.rangedApPerAgi || 0) + (s[RANGED_AP] || 0) + setRap + (against[RANGED_AP] || 0)),
    ranged,
    critPct: round2(cs.physCrit + agi * cs.critPerAgi + (s[STAT.crit] || 0) / RATING.crit + b.critPct + b.raidCritPct + pct.critPct + pct.consumableCrit + (racial.critPct || 0) + (adj.critPct || 0)),
    hitPct: round2((s[STAT.hit] || 0) / RATING.hit + pct.hitPct + (racial.hitPct || 0) + (adj.hitPct || 0)),
    // Casters: spell power (all schools, and each school's own), spell crit from Intellect and crit rating, spell hit
    // from hit rating, mana (the first 20 Intellect give 1 each, the rest 15) and mana per 5 seconds.
    spellPower: Math.round((s[STAT.spellDmg] || 0) + b.spellPower + versusSpell + (adj.spellPower || 0)),
    // Healers: +healing gear on top of spell damage (which heals too).
    healingPower: Math.round((s[STAT.healing] || 0) + (s[STAT.spellDmg] || 0) + b.spellPower + (adj.spellPower || 0)),
    schoolPower: { arcane: s[STAT.arcaneDmg] || 0, fire: s[STAT.fireDmg] || 0, frost: s[STAT.frostDmg] || 0, holy: s[STAT.holyDmg] || 0, nature: s[STAT.natureDmg] || 0, shadow: s[STAT.shadowDmg] || 0 },
    // Raid crit buffs (A_MOD_CRIT_PCT: Leader of the Pack, Moonkin Aura) reach spells too. A Firestone's
    // spell crit comes with the imbue.
    spellCritPct: round2(cs.spellCrit + int * cs.critPerInt + (s[STAT.crit] || 0) / RATING.crit + b.spellCritPct + b.critPct + b.raidCritPct + pct.consumableCrit
      + pct.spellCrit + (racial.critPct || 0) + (adj.critPct || 0)),
    castSpeedPct: pct.castSpeed,
    spellPen: s[STAT.spellPen] || 0, // Spell Piercing: the target's resistance to your spells lower
    spellHitPct: round2((s[STAT.hit] || 0) / RATING.hit + setSpellHit + (racial.hitPct || 0) + (adj.hitPct || 0)),
    mana: base.mana ? Math.round(base.mana + 20 + Math.max(0, int - 20) * MANA.perInt + (s[STAT.mana] || 0)) : 0,
    mp5: (s[STAT.mp5] || 0) + b.mp5,
    // The share of it periodic energize auras tick (Mana Spring, Blessing of Wisdom), which Innervate leaves unscaled
    // (wowsims 64aea07, sim/core/spelldata/buff.go A_PERIODIC_ENERGIZE: PseudoStats.EnergizeMP5).
    energizeMp5: b.energizeMp5,
    raidSpellDmgTaken: b.spellDmgTaken, // Curse of the Elements
    raidHolyTaken: b.holyTaken, // Judgement of the Crusader: Holy damage taken, at a spell's coefficient
    jow: b.jow, // Judgement of Wisdom: mana from melee hits
    // Rogue poisons on the weapons (wowsims ConsumesSpec mh/ohWeaponImbueId).
    poisons: { mh: cons.mhWeaponImbueId || 0, oh: cons.ohWeaponImbueId || 0 },
    sets,
    itemIds: gear.map((g) => g.id), // for items whose effect a class module models (a libram)
    // The first 20 Stamina give 1 health each, the rest 15 since the 2026-12-01 hotfix (HealthPerStamina,
    // sim/core/character.go, wowsims f56d0f2).
    health: Math.round(base.health + 20 + Math.max(0, sta - 20) * 15 + (s[STAT.health] || 0)),
    hp5: s[STAT.hp5] || 0, // health regenerated every 5 s in combat (StatHP5, wowsims 9b54021 PR #655)
    // What a cost in base health is a share of (Reckless Swings): the class base health alone, with no Stamina's
    // health in it (Character.BaseHealth, sim/core/health.go, wowsims 81d0e8c, EV-0245).
    baseHealth: base.health,
    sta: Math.round(sta), // for talents that raise Stamina (Sacred Duty)
    // Armor from gear, Agility, elixirs ("armor no mods") and Gift of the Wild. APPROX: the wowsims boss's hits on the
    // Protection preset imply about 20% more than this sum.
    armor: Math.round((s[STAT.armor] || 0) + (s[STAT.bonusArmor] || 0) + (s[STAT.armorNoMods] || 0) + b.playerArmor + agi * 2),
    itemArmor: (s[STAT.armor] || 0) + (s[STAT.bonusArmor] || 0), // the items' armor, which Dire Bear Form scales
    // Melee and casting speed (unit.js hasteMult, which casters' spells take too): the racial's and the enchants'.
    attackSpeedMult: (racial.attackSpeedMult || 1) * enchantSpeedMult,
    // Damage to the target's creature type: Beast Slaying (Troll) and Big Game Hunter (Dwarf) against Beasts, Elemental
    // Insight (both Skyborne) against Elementals, 5% (wowsims sim/core/racials.go applyDamageVersus). unit.js damageMult.
    versusDamageMult: racial.versus && racial.versus.creature === cond.creature ? racial.versus.damageMult : 1,
    enchantSpeedMult, // the enchants' alone, for a hunter's ranged haste
    hastePct: round2((s[STAT.haste] || 0) / RATING.haste + pct.hastePct + (adj.hastePct || 0)),
    hasteRating: s[STAT.haste] || 0, // the items' haste rating alone, which a warlock's demon takes (warlock fight.js)
    expertisePct: round2((s[STAT.expertise] || 0) / RATING.expertise + pct.expertisePct + (adj.expertisePct || 0)),
    mh: mh || { ...FALLBACK_WEAPON },
    oh: mh && mh.twoHand ? null : oh,
    windfuryAp: b.windfuryAp,
    externalShout: b.externalShout,
    armorReduction: b.armor + (s[STAT.arpen] || 0), // shown on the sheet: raid debuffs + your armor penetration
    exposeArmor: EXPOSE_ARMOR[exposeLevel],
    sunder,
    raidDebuffs,
    raidShatter: b.raidShatter, // the raid's wielders of Annihilator / a Puncture Armor weapon (engine/target.js)
    raidPuncture: b.raidPuncture,
    physDmgTaken: b.physDmgTaken + (s[STAT.physDmg] || 0),
    // The same split by owner: the raid's debuffs go to the shared encounter (engine/target.js), the rest is yours.
    raidArmorReduction: b.armor, // Faerie Fire, Curse of Recklessness
    raidMinorArmor: b.minorArmor, // of it, the Faerie Fire kind (a druid's own does not stack with it)
    raidPhysDmgTaken: b.physDmgTaken, // Gift of Arthas
    arpen: s[STAT.arpen] || 0,
    physDmgBonus: s[STAT.physDmg] || 0,
    bsT2: bsT2Pieces >= 3,
    // Tanking (sim/core/unit.go): defense skill above 300 from gear, and the dodge, parry and block from rating and
    // Agility before defense and talents. Block and block value only with a shield.
    shield,
    defense: Math.floor((s[STAT.defense] || 0) / RATING.defense),
    dodgePct: round2(cs.dodge + agi * cs.dodgePerAgi + (s[STAT.dodge] || 0) / RATING.dodge),
    parryPct: round2((s[STAT.parry] || 0) / RATING.parry),
    blockPct: shield ? round2((s[STAT.block] || 0) / RATING.block) : 0,
    // A block takes off a whole number: floor(shield + max(0, Strength x 0.05 - 1)) (sim/core/unit.go, wowsims ff8c769).
    blockValue: shield ? Math.floor(Math.max(0, str * BLOCK_VALUE_PER_STR - 1) + (s[STAT.blockValue] || 0)) : 0,
    procs,
    uses,
  };
  // The swap set's sheet, for the fight to change to (engine/unit.js swapWeapons). A proc both sets have is one proc,
  // with one internal cooldown: the set's proc keeps the number it has here.
  const swap = swapGear(loadout);
  if (swap) {
    const other = computeSheet({ ...loadout, ...swap, enableItemSwap: false }, opts);
    other.sheet.procs.forEach((p, i) => {
      const same = procs.findIndex((q) => q.source === p.source && q.fx.b === p.fx.b && q.hand === p.hand);
      p.key = same >= 0 ? same : `s${i}`;
    });
    sheet.swap = { sheet: other.sheet, gear: other.gear };
    for (const n of other.notes) if (!notes.includes(n)) notes.push(`Swap set: ${n}`);
  }
  return { sheet, notes, gear };
}

// The weapons a class can hold (wowsims ui/sim/player/classes/capabilities_auto_gen.ts CLASS_WEAPON_TYPES): each
// WeaponType, true when two-handed ones count too. 5 is a held off hand, 7 a shield.
const CLASS_WEAPONS = {
  warrior: { 1: true, 2: false, 3: false, 4: true, 5: false, 6: true, 7: false, 8: true, 9: true },
  paladin: { 1: true, 4: true, 5: false, 6: true, 7: false, 9: true },
  hunter: { 1: true, 2: false, 3: false, 6: true, 8: true, 9: true },
  rogue: { 1: false, 2: false, 3: false, 4: false, 5: false, 9: false },
  priest: { 2: false, 4: false, 5: false, 8: true },
  shaman: { 1: true, 2: false, 3: false, 4: true, 5: false, 7: false, 8: true },
  mage: { 2: false, 5: false, 8: true, 9: false },
  warlock: { 2: false, 5: false, 8: true, 9: false },
  druid: { 2: false, 3: false, 4: true, 5: false, 6: true, 8: true },
};
const DUAL_WIELDERS = new Set(['warrior', 'rogue', 'hunter']);
const TWO_HAND = 4; // wowsims HandType: 1 main hand, 2 one hand, 3 off hand, 4 two hand
const MELEE_ITEM = 13; // wowsims ItemType: 13 a weapon, 14 ranged

// The items a class can pick for a weapon slot, by name.
export function weaponOptions(slot, classId) {
  const can = CLASS_WEAPONS[classId] || CLASS_WEAPONS.warrior;
  const fits = (i) => {
    if (slot === RANGED_SLOT) return i.t === 14 && i.sp && ['bow', 'crossbow', 'gun'].includes(rangedKind(i.ic, i.n));
    if (i.t !== MELEE_ITEM || !(i.wt in can)) return false;
    if (slot === OH_SLOT) return i.ht === 3 || (i.ht === 2 && DUAL_WIELDERS.has(classId));
    return i.ht === 1 || i.ht === 2 || (i.ht === TWO_HAND && can[i.wt]);
  };
  return DB.items.filter(fits).sort((a, b) => a.n.localeCompare(b.n));
}

// Whether a stone or scroll goes on this item.
export function imbueFits(c, item) {
  if (!c || !item) return false;
  const weapon = { type: item.wt, twoHand: item.ht === TWO_HAND };
  return stoneFits(c, weapon) && scrollFits(c, weapon);
}

// The loadout's gear and consumables with the swap set on, or null when it swaps nothing (wowsims sim/core/item_swaps.go
// enableItemSwap). Only the weapon slots swap in a fight: a slot the set leaves empty keeps what you wear, with its
// stone, and a two-handed main hand takes the off hand with it. A swapped weapon has the set's own stone or poison.
export function swapGear(loadout) {
  const set = loadout.enableItemSwap && loadout.itemSwap && loadout.itemSwap.items;
  if (!set) return null;
  const items = [...(loadout.items || [])];
  const consumables = { ...(loadout.consumables || {}) };
  const same = (a, b) => ((a && a.id) || 0) === ((b && b.id) || 0) && ((a && a.enchant) || 0) === ((b && b.enchant) || 0) && ((a && a.randomSuffix) || 0) === ((b && b.randomSuffix) || 0);
  for (const [slot, imbue, poison, swapImbue, swapPoison] of [[MH_SLOT, 'mhImbueId', 'mhWeaponImbueId', 'swapMhImbueId', 'swapMhWeaponImbueId'],
    [OH_SLOT, 'ohImbueId', 'ohWeaponImbueId', 'swapOhImbueId', 'swapOhWeaponImbueId'], [RANGED_SLOT]]) {
    const spec = set[slot];
    if (!spec || !spec.id || !itemsById.has(spec.id)) continue;
    items[slot] = spec;
    if (imbue) {
      consumables[imbue] = consumables[swapImbue] || 0;
      consumables[poison] = consumables[swapPoison] || 0;
    }
  }
  const mh = items[MH_SLOT] && itemsById.get(items[MH_SLOT].id);
  if (mh && mh.ht === TWO_HAND) items[OH_SLOT] = {};
  const worn = loadout.items || [];
  if ([MH_SLOT, OH_SLOT, RANGED_SLOT].every((slot) => same(items[slot], worn[slot]))) return null;
  return { items, consumables };
}

// Consumables of a type that matter for a Fury warrior, for the raid setup pickers.
// A consumable's icon (CONSUMABLE_ICONS), else one for its wowsims ConsumableType.
const CONSUMABLE_TYPE_ICONS = { 1: 'inv_potion_41', 2: 'inv_potion_97', 3: 'inv_misc_food_14', 5: 'spell_fire_selfdestruct', 6: 'inv_stone_sharpening_04', 11: 'inv_potion_32' };
export function consumableIcon(c, type = c && c.ty) {
  return (c && CONSUMABLE_ICONS[c.id]) || CONSUMABLE_TYPE_ICONS[type] || 'inv_misc_questionmark';
}

// The potions wowsims offers under a potion class (1 resource, 2 defensive, 3 offensive), by name.
export function potionOptions(potionClass) {
  return DB.consumables.filter((c) => c.ty === 1 && (POTION_CLASSES[c.id] || []).includes(potionClass)).sort((a, b) => a.n.localeCompare(b.n));
}

export function consumableOptions(type) {
  const relevant = (c) => {
    if (c.wd || IMBUE_EXTRAS[c.id] || IMBUE_PROCS[c.id]) return true;
    if (Object.keys(c.s || {}).some((k) => [STAT.str, STAT.agi, STAT.ap, STAT.hit, STAT.crit, STAT.haste].includes(Number(k)))) return true;
    return (c.fx || []).some((fx) => {
      const sp = DB.spells[fx.b];
      return sp && sp.fx.some((e) => (e.t === 'E_ENERGIZE' && e.m === 1) || (type === 5 && e.t === 'E_SCHOOL_DAMAGE') ||
        ['A_MOD_CRIT_PCT', 'A_MOD_ATTACK_POWER', 'A_MOD_HIT_CHANCE', 'A_MOD_MELEE_HASTE_3', 'A_MOD_EXPERTISE', 'A_MOD_MELEE_RANGED_HASTE_2'].includes(e.a));
    });
  };
  return DB.consumables.filter((c) => c.ty === type && relevant(c)).sort((a, b) => a.n.localeCompare(b.n));
}

const round2 = (v) => Math.round(v * 100) / 100;

const BLUNT = new Set([3, 4, 8]); // wowsims WeaponType: fist, mace, staff
function stoneFits(c, weapon) {
  if (c.id === 18262) return true; // the Elemental Sharpening Stone fits every melee weapon (its weaponSubclassMask, wowsims db.json)
  if (/weightstone/i.test(c.n)) return BLUNT.has(weapon.type);
  if (/sharpening stone/i.test(c.n)) return !BLUNT.has(weapon.type);
  return true;
}

// The Scrolls of Imbue each fit one kind of weapon (their spell's EquipSubclass): a staff, a dagger, or a one-handed
// sword (Imbue Spark); wowsims applies nothing to any other.
const STAFF = 8, SWORD = 9;
const SCROLL_WEAPON = {
  1296225: DAGGER, 1302284: DAGGER, 1302308: DAGGER, 1302227: SWORD,
  ...Object.fromEntries([1295720, 1302217, 1302219, 1302283, 1302304, 1302305, 1302306, 1302307, 1302310, 1302311, 1302312].map((id) => [id, STAFF])),
};
function scrollFits(c, weapon) {
  const want = (c.fx || []).map((fx) => SCROLL_WEAPON[fx.b]).find(Boolean);
  if (!want) return true;
  return !!weapon && weapon.type === want && !(want === SWORD && weapon.twoHand);
}
