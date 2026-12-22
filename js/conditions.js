// Where, when and against what a fight takes place, as wowsims' encounter has it (its Encounter proto's zone_id,
// area_types, time_of_day, season and in_water, and a target's mob_type and creature_family): the Settings → Fight
// conditions. Everything left on automatic follows the zone of the top bar and the encounter's own creature.
// The numbers are wowsims' own; js/data/conditions-data.js (tools/build-conditions.py) holds what each one changes.
import { CREATURE_TYPES } from './data/creatures.js';
import { ZONES } from './data/zones.js';
import { FLASK_ZONES, GAME_ZONES, SPELL_AREA_BONUS, SPELL_NEEDS_AREA, SPELL_ONLY_AGAINST, SPELL_VERSUS } from './data/conditions-data.js';

// The kinds of terrain (proto AreaType 1 to 10), then the time of day, the water and the season.
export const TERRAINS = { 1: 'Forest and Grassland', 2: 'Mountainous', 3: 'Snowy', 4: 'Desert', 5: 'Swamp', 6: 'Wasteland', 7: 'Haunted', 8: 'Cavernous and Underground', 9: 'Volcanic', 10: 'Strongholds and Cities' };
export const DAY_TIMES = { 11: 'Day', 12: 'Night' };
export const IN_WATER = 13;
export const SEASONS = { 14: 'Spring', 15: 'Summer', 16: 'Autumn', 17: 'Winter' };
const AREA_PROTO = { 1: 'ForestGrassland', 2: 'Mountainous', 3: 'Snowy', 4: 'Desert', 5: 'Swamp', 6: 'Wasteland', 7: 'Haunted', 8: 'Cavernous', 9: 'Volcanic', 10: 'StrongholdsCities',
  11: 'Day', 12: 'Night', 13: 'Water', 14: 'Spring', 15: 'Summer', 16: 'Autumn', 17: 'Winter' };

// The creature types (proto MobType), by the trainer's own keys (js/data/creatures.js), and the families
// (CreatureFamily): number, name and the type a creature of that family has (wowsims sim/core/versus.go
// creatureFamilyMobTypes; Aquatic, Swine, Serpentine and Winged span several, so they give none).
export const MOB_TYPES = { beast: 1, demon: 2, dragonkin: 3, elemental: 4, giant: 5, humanoid: 6, mechanical: 7, undead: 8 };
export const FAMILIES = {
  naga: [1, 'Naga', 'humanoid'], satyr: [2, 'Satyr', 'demon'], aquatic: [3, 'Aquatic', null], earthElemental: [4, 'Earth Elemental', 'elemental'],
  fireElemental: [5, 'Fire Elemental', 'elemental'], mountainGiant: [6, 'Mountain Giant', 'giant'], swine: [7, 'Swine', null], plant: [8, 'Plant', 'elemental'],
  troll: [9, 'Troll', 'humanoid'], orc: [10, 'Orc', 'humanoid'], ogre: [11, 'Ogre', 'humanoid'], wolf: [12, 'Wolf', 'beast'], worgen: [13, 'Worgen', 'humanoid'],
  murloc: [14, 'Murloc', 'humanoid'], furbolg: [15, 'Furbolg', 'humanoid'], dwarf: [16, 'Dwarf', 'humanoid'], dinosaur: [17, 'Dinosaur', 'beast'],
  serpentine: [18, 'Serpentine', null], elf: [19, 'Elf', 'humanoid'], winged: [20, 'Winged', null],
};

// The settings' own shape. null, '' and false leave a condition on automatic (or not set, for the time, the season and
// the water, which no zone or encounter states).
export const CONDITION_DEFAULTS = { zoneId: null, areas: null, time: '', season: '', water: false, mob: '', family: '' };

const zoneById = new Map(GAME_ZONES.map(([id, name, areas]) => [id, { id, name, areas }]));
export const gameZone = (id) => zoneById.get(id) || null;

// The fight's conditions from the settings: the game zone and its areas (all of them in one list, as wowsims joins the
// terrain with the time, the season and the water), and the creature's type and family. A picked type is the creature's
// only one; a picked family gives its own type (versus.go targetMobType). boss: an encounter with a creature of its own.
export function fightConditions(settings, boss = false) {
  const c = { ...CONDITION_DEFAULTS, ...(settings.conditions || {}) };
  const arena = ZONES[settings.zone];
  const zoneId = c.zoneId != null ? c.zoneId : (arena && arena.gameId) || 0;
  const zone = gameZone(zoneId);
  const terrain = Array.isArray(c.areas) ? c.areas : zone ? zone.areas : [];
  const time = DAY_TIMES[c.time] ? Number(c.time) : 0;
  const season = SEASONS[c.season] ? Number(c.season) : 0;
  const own = boss ? CREATURE_TYPES[settings.encounter] || null : null;
  const family = FAMILIES[c.family] ? c.family : null;
  return {
    zoneId, terrain, time, season, water: !!c.water,
    areas: [...terrain, time, season, c.water ? IN_WATER : 0].filter(Boolean),
    creature: MOB_TYPES[c.mob] || c.mob === 'none' ? c.mob : family ? FAMILIES[family][2] : own,
    family,
    flaskBonus: FLASK_ZONES.has(zoneId),
  };
}

// The same for wowsims: its encounter's fields, and those of each target.
export function simConditions(cond) {
  const area = (n) => `AreaType${AREA_PROTO[n]}`;
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  return {
    encounter: {
      zoneId: cond.zoneId,
      ...(cond.terrain.length ? { areaTypes: cond.terrain.map(area) } : {}),
      ...(cond.time ? { timeOfDay: area(cond.time) } : {}),
      ...(cond.season ? { season: area(cond.season) } : {}),
      ...(cond.water ? { inWater: true } : {}),
    },
    target: {
      ...(MOB_TYPES[cond.creature] ? { mobType: `MobType${cap(cond.creature)}` } : {}),
      ...(cond.family ? { creatureFamily: `CreatureFamily${cap(cond.family)}` } : {}),
    },
  };
}

const areaNumber = (v) => (typeof v === 'number' ? v : Number(Object.keys(AREA_PROTO).find((n) => `AreaType${AREA_PROTO[n]}` === v)) || 0);

// An exported wowsims encounter's conditions as our settings have them (proto JSON writes an enum by name, and takes its
// number too). null when the export states none, so an older one leaves yours alone.
export function conditionsOfExport(encounter) {
  if (!encounter) return null;
  const target = (encounter.targets || [])[0] || {};
  const named = (v, prefix, k) => String(v).toLowerCase() === (prefix + k).toLowerCase();
  const mob = Object.keys(MOB_TYPES).find((k) => MOB_TYPES[k] === target.mobType || named(target.mobType, 'MobType', k));
  const family = Object.keys(FAMILIES).find((k) => FAMILIES[k][0] === target.creatureFamily || named(target.creatureFamily, 'CreatureFamily', k));
  const areas = (encounter.areaTypes || []).map(areaNumber).filter((n) => TERRAINS[n]);
  if (!encounter.zoneId && !areas.length && !encounter.timeOfDay && !encounter.season && !encounter.inWater && !mob && !family) return null;
  const zone = gameZone(encounter.zoneId);
  const same = zone && zone.areas.length === areas.length && zone.areas.every((a) => areas.includes(a));
  return {
    zoneId: encounter.zoneId || 0, areas: same ? null : areas,
    time: DAY_TIMES[areaNumber(encounter.timeOfDay)] ? String(areaNumber(encounter.timeOfDay)) : '',
    season: SEASONS[areaNumber(encounter.season)] ? String(areaNumber(encounter.season)) : '',
    water: !!encounter.inWater, mob: mob || '', family: family || '',
  };
}

// ---- what they change ----

const inAny = (cond, areas) => !!cond && areas.some((a) => (cond.areas || []).includes(a));
// Whether the target is one of the creature types (numbers) or families (numbers).
export const isAgainst = (cond, mobs = [], families = []) => !!cond && (mobs.includes(MOB_TYPES[cond.creature]) || (!!cond.family && families.includes(FAMILIES[cond.family][0])));

// Spells a proc casts whose factor wowsims states on the trigger, which our database leaves out (spell_overrides.go
// VersusBonuses): Flame Lash 27655 (Heart of Wyrmthalak, 27656: 3 times to Orcs), Lightning Strike 23687 (Darkmoon Card:
// Maelstrom, 23686: twice to Aquatic) and Ancient Power 1265634 (Highborne Research Tablet, 1318159: twice to Naga and Satyrs).
const CAST_VERSUS = { 27655: { mult: 3, mobs: [], families: [10] }, 23687: { mult: 2, mobs: [], families: [3] }, 1265634: { mult: 2, mobs: [], families: [1, 2] } };

// How many times as much a spell does to this fight's target: once, however many of its types the target is.
export function versusMult(cond, spellId) {
  const v = SPELL_VERSUS[spellId] || CAST_VERSUS[spellId];
  return v && isAgainst(cond, v.mobs, v.families) ? v.mult : 1;
}
// How many times as much a spell's effect is in this fight's areas, and as long.
export function areaMult(cond, spellId) {
  const a = SPELL_AREA_BONUS[spellId];
  return a && inAny(cond, a.areas) ? { amount: a.mult, duration: a.duration } : { amount: 1, duration: 1 };
}
// Whether a spell works here at all: some need an area, some a creature type (Demonslaying's Smite Demon: demons).
export const worksHere = (cond, spellId) => !SPELL_NEEDS_AREA[spellId] || inAny(cond, [SPELL_NEEDS_AREA[spellId]]);
export const worksOnTarget = (cond, spellId) => !SPELL_ONLY_AGAINST[spellId] || isAgainst(cond, SPELL_ONLY_AGAINST[spellId]);
// The creature type mask of an effect (its misc value) as the game files write it: Beast 1, Dragonkin 2, Demon 4,
// Elemental 8, Giant 16, Undead 32, Humanoid 64, Mechanical 256 (wowsims sim/core/spelldata/mob_types.go).
const MASK = { beast: 1, dragonkin: 2, demon: 4, elemental: 8, giant: 16, undead: 32, humanoid: 64, mechanical: 256 };
export const maskMatches = (cond, mask) => !!(cond && MASK[cond.creature] & mask);
// In any of these areas (numbers).
export const inArea = (cond, ...areas) => inAny(cond, areas);
// The same by wowsims' name or number (an APL's encounter_in_area).
export const inAreaNamed = (cond, name) => inAny(cond, [typeof name === 'number' ? name : areaNumber(name)]);
