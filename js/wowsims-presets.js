// The presets wowsims saves with its sims, for the spec you play: whole builds, gear sets, talents, rotations, settings
// (race, professions, consumables, buffs) and encounters. The data is generated (js/data/wowsims-presets.js, the
// priority lists in wowsims-rotations.js); here it is matched to the trainer's specs and put onto a character.
import { WOWSIMS_PRESETS } from './data/wowsims-presets.js';
import { SPECS } from './data/specs.js';
import { ZONES } from './data/zones.js';
import { conditionsOfExport } from './conditions.js';
import { parseWowsimsExport } from './wowsims.js';

// Each trainer spec's sim (wowsims' ui/specs folder).
export const SIM_OF = {
  fury: 'warrior/dps', fury2h: 'warrior/dps', arms: 'warrior/dps', prot: 'warrior/protection',
  assassination: 'rogue/dps', combat: 'rogue/dps', subtlety: 'rogue/dps', combatBs: 'rogue/dps', combatVenom: 'rogue/dps', hemoSf: 'rogue/dps',
  arcane: 'mage/dps', fire: 'mage/dps', frost: 'mage/dps', arcaneFire: 'mage/dps', ffb: 'mage/dps',
  retribution: 'paladin/retribution', holyShock: 'paladin/retribution', protPaladin: 'paladin/protection', holyPaladin: 'paladin/holy',
  shadow: 'priest/dps', smite: 'priest/dps', holyPriest: 'priest/healer',
  elemental: 'shaman/elemental', enhancement: 'shaman/enhancement', restoShaman: 'shaman/restoration',
  marksmanship: 'hunter/dps', survival: 'hunter/dps', beastMastery: 'hunter/dps', svWeave: 'hunter/dps', svMelee: 'hunter/dps',
  affliction: 'warlock/dps', demonology: 'warlock/dps', demoShadowBrand: 'warlock/dps', destruction: 'warlock/dps',
  balance: 'druid/balance', feralCat: 'druid/feralcat', catHybrid: 'druid/feralcat', feralBear: 'druid/feralbear', bearHybrid: 'druid/feralbear', restoDruid: 'druid/restoration',
};

export const PRESET_KINDS = { builds: 'Build', gear: 'Gear', talents: 'Talents', rotations: 'Rotation', settings: 'Consumables and buffs', encounters: 'Encounter' };

// The fight settings of a wowsims encounter: against the training dummy, or the trainer's own boss where it has it.
const DUMMY = { encounter: 'dummies', targets: 1, endMode: 'time', moveEvery: 0, moveFor: 0, hitEvery: 0 };
function fightOf(e, extra = {}) {
  const conditions = conditionsOfExport(e);
  // A raid the arena has is shown there, and its zone then follows the top bar.
  const zone = Object.keys(ZONES).find((k) => conditions && ZONES[k].gameId && ZONES[k].gameId === conditions.zoneId);
  if (zone) conditions.zoneId = null;
  return { ...DUMMY, duration: Math.round(e.duration || 180), ...(zone ? { zone } : {}), conditions, ...extra };
}
// wowsims' encounter list (assets/database/db.json encounters). Its Custom Boss and Dynamic Adds need stats of your own
// and adds that come and go, which the training dummies do not do; Umbrinoth's Fel Imps are not modelled either.
const RAID_TARGET = { duration: 180, zoneId: 16597, areaTypes: ['AreaTypeForestGrassland', 'AreaTypeMountainous'], targets: [{}] };
const ENCOUNTER_PRESETS = [
  { label: 'Raid Target', fight: fightOf(RAID_TARGET) },
  { label: 'Movement', fight: fightOf(RAID_TARGET, { moveEvery: 10, moveFor: 1 }), note: 'You move 5 yards every 10 seconds (one second here).' },
  { label: 'Onyxia', fight: fightOf({ duration: 145, zoneId: 2159, areaTypes: ['AreaTypeCavernous', 'AreaTypeVolcanic'], targets: [{ mobType: 'MobTypeDragonkin' }] }, { encounter: 'onyxia' }) },
  { label: 'Umbrinoth', fight: fightOf({ duration: 493, zoneId: 16871, areaTypes: ['AreaTypeHaunted', 'AreaTypeCavernous'], targets: [{ mobType: 'MobTypeDemon' }] }), note: 'His time, place and type on a training dummy; his Fel Imps and abilities are not in the Gym.' },
];

// The lists of a spec, each entry { label, group, note, and what withPreset puts on: items, talents, rotation, settings,
// fight }.
export function presetsOf(spec) {
  const sim = SIM_OF[spec];
  const data = WOWSIMS_PRESETS[sim] || {};
  const own = SPECS[spec].loadout.talentsString;
  // A sim's builds are several specs here (Fury and Arms, the hunter's three): yours are those on your talents. Builds on
  // talents no spec here starts with (Protection's Offensive, Frost's Med) go by the group they share with yours.
  const all = data.builds || [];
  const siblings = Object.keys(SPECS).filter((s) => SIM_OF[s] === sim).map((s) => SPECS[s].loadout.talentsString);
  const mine = all.filter((b) => b.talents === own);
  const loose = all.filter((b) => !siblings.includes(b.talents) && (!mine.length || !mine[0].group || sim === 'warrior/protection' || mine.some((m) => m.group === b.group)));
  const healer = !!SPECS[spec].healer;
  return {
    builds: all.filter((b) => mine.includes(b) || loose.includes(b)).map((b) => ({ label: b.name, group: b.group, sim, items: b.items, talents: b.talents, rotation: b.rotation || null, settings: b.settings })),
    gear: (data.gear || []).filter((g) => g.items).map((g) => ({ label: g.placeholder ? `${g.name} (wowsims placeholder)` : g.name, group: g.group, items: g.items })),
    talents: (data.talents || []).map((t) => ({ label: t.name, talents: t.talents })),
    // The spec's own list first; a healer has no rotation helper to follow one.
    rotations: healer ? [] : [{ label: 'The spec’s own', rotation: null }, ...(data.rotations || []).map((name) => ({ label: name, rotation: name, sim }))],
    settings: (data.settings || []).map((s) => ({ label: s.name, settings: s })),
    encounters: healer ? [] : ENCOUNTER_PRESETS,
  };
}

// The character with a preset on: { loadout, apl }. What the preset does not state stays as it is; apl is undefined when
// it says nothing about the rotation, null for the spec's own list.
export async function withPreset(loadout, preset) {
  const next = structuredClone(loadout);
  // An imported export keeps its own rotation (main.js baseApl) and rides along to the next export: a preset part replaces
  // that part of the character, not the import.
  if (preset.items) next.items = preset.items.map((it) => (it.id ? { id: it.id, enchant: it.enchant || 0, randomSuffix: it.randomSuffix || 0 } : {}));
  if (preset.talents) next.talentsString = preset.talents;
  const s = preset.settings;
  if (s) {
    // Read as an export is (field names, races and professions by number), taking only what the preset states.
    const read = parseWowsimsExport(JSON.stringify({ player: { equipment: { items: [] }, class: 'preset', race: s.race, profession1: s.profession1, profession2: s.profession2, buffs: s.buffs, consumables: s.consumables, talentsString: next.talentsString, enableItemSwap: s.enableItemSwap, itemSwap: s.itemSwap }, raidBuffs: s.raidBuffs, partyBuffs: s.partyBuffs, debuffs: s.debuffs }));
    if (s.race) next.race = read.race;
    if (read.professions.length) next.professions = read.professions;
    for (const k of ['consumables', 'buffs', 'raidBuffs', 'partyBuffs', 'debuffs']) if (s[k]) next[k] = read[k];
    if (read.itemSwap) { next.itemSwap = read.itemSwap; next.enableItemSwap = read.enableItemSwap; }
  }
  let apl;
  if (preset.rotation === null) apl = null;
  else if (preset.rotation) apl = (await import('./data/wowsims-rotations.js')).WOWSIMS_ROTATIONS[preset.sim][preset.rotation];
  return { loadout: next, apl };
}
