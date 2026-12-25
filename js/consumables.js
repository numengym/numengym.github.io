// The consumable picker's rules, as wowsims' own picker has them (ui/features/settings/components/ConsumesPicker): what
// each spec is offered, in which section, and which pick a slot holds. What a spec is offered, and its order, are generated
// from wowsims (js/data/wowsims-consumables.js); main.js draws them (buildConsumables).
import { MH_SLOT, OH_SLOT, countsWithElixirs, elixirCrit, imbueFits, lookupConsumable, lookupItem, raidElixirStats } from './character.js';
import { CONSUMABLE_INFO, WOWSIMS_CONSUMABLES } from './data/wowsims-consumables.js';
import { SIM_OF } from './wowsims-presets.js';

const ELIXIR = 11; // wowsims ConsumableType
const TWO_HAND = 4; // wowsims HandType: 1 main hand, 2 one-hand, 3 off hand, 4 two-hand
// The client's weapon subclass (one-handed, two-handed) of a wowsims WeaponType, and its inventory type of a HandType:
// the bits an enchant's masks have for the weapons it goes on (wowsims ui/sim/settings/consumables.ts handTakesImbue).
const SUBCLASS = { 1: [0, 1], 2: [15, 15], 3: [13, 13], 4: [4, 5], 6: [6, 6], 8: [10, 10], 9: [7, 8] };
const INVENTORY = { 1: 21, 2: 13, 3: 22, 4: 17 };
const allows = (mask, bit) => !mask || (bit != null && (mask & (1 << bit)) !== 0);

// Whether a hand's weapon takes a stone, oil, poison or Scroll of Imbue: by the client's masks, and in the trainer.
export function handTakes(id, item) {
  if (!item) return false;
  const { weapons = 0, hands = 0 } = CONSUMABLE_INFO[id] || {};
  const subclass = (SUBCLASS[item.wt] || [])[item.ht === TWO_HAND ? 1 : 0];
  const inventory = item.wt === 7 ? 14 : item.wt === 5 ? 23 : INVENTORY[item.ht];
  return allows(weapons, subclass) && allows(hands, inventory) && imbueFits(lookupConsumable(id), item);
}

// The consumables the trainer's fight does nothing with: they stay on the character for wowsims, and the picker says so.
// Procs and uses with no button here (Dragonbreath Chili, Goblin Sapper Charge, Oil of Immolation, Faintly Glowing Skull,
// Juju Flurry, the two Deflectors), shields against one school (the Protection Potions), Caustic Smog Potion's cloud,
// Crystal Basilisk Spine's resistances and Razorlash Root's ticks.
export const NOT_IN_FIGHT = new Set([12217, 10646, 8956, 4945, 12450, 4376, 4386, 13461, 13457, 13456, 13460, 13458, 13459,
  250951, 1703, 17747]);

const list = (cons, key) => cons[key] || [];
const picked = (cons) => [...list(cons, 'elixirIds'), ...list(cons, 'extraIds')];
const without = (cons, drop) => {
  cons.elixirIds = list(cons, 'elixirIds').filter((id) => !drop(id));
  cons.extraIds = list(cons, 'extraIds').filter((id) => !drop(id));
};
// An elixir goes in the elixir list, anything else in the extras (wowsims idListOf).
const put = (cons, id) => { cons[(lookupConsumable(id) || {}).ty === ELIXIR ? 'elixirIds' : 'extraIds'].push(id); };

// The sections of the picker for a spec. A section: { title, slots, toggles, add }. A slot: { label, options (ids), ids
// (picked now, at most one but for an old setup), set(id or 0) }; toggles: ids turned on and off; add: ids offered in one
// "Add a consumable" list, whose picks show as toggles.
export function consumableSections(spec, loadout, { allFood = false } = {}) {
  const offer = WOWSIMS_CONSUMABLES[SIM_OF[spec]];
  const cons = loadout.consumables || (loadout.consumables = {});
  const professions = loadout.professions || [];
  // An item that needs a profession is offered to those who have it.
  const usable = (id) => { const { prof } = CONSUMABLE_INFO[id] || {}; return lookupConsumable(id) && (!prof || professions.includes(prof[0])); };
  const shown = new Set(); // the elixirs and extras a slot or toggle below stands for
  // One field of the setup. A pick that is not offered (an old setup's, another profession's) stays in the list.
  const field = (label, name, ids) => ({
    label, ids: cons[name] ? [cons[name]] : [], options: [...new Set([...ids.filter(usable), ...(cons[name] ? [cons[name]] : [])])],
    set: (id) => { cons[name] = id; },
  });
  // One stat's elixirs and scrolls, or another exclusive group: picking one clears the others, which would add nothing.
  const group = ([label, ids, groups]) => {
    const mine = (id) => ids.includes(id) || groups.includes((CONSUMABLE_INFO[id] || {}).group);
    const now = picked(cons).filter(mine);
    now.forEach((id) => shown.add(id));
    return { label, ids: now, options: [...new Set([...ids.filter(usable), ...now])], stat: true, set: (id) => { without(cons, mine); if (id) put(cons, id); } };
  };
  const toggles = (ids) => { const out = ids.filter((id) => usable(id) || picked(cons).includes(id)); out.forEach((id) => shown.add(id)); return out; };
  const worn = (slot) => { const g = (loadout.items || [])[slot]; return g && g.id ? lookupItem(g.id) : null; };
  const hand = (slot, label, name, ids) => { const item = worn(slot); return item ? [field(label, name, ids.filter((id) => handTakes(id, item)))] : []; };

  const sections = [
    { title: 'Potions', slots: [field('Offensive potion', 'offensivePotId', offer.offensive), field('Defensive potion', 'defensivePotId', offer.defensive),
      field('Resource potion', 'resourcePotId', offer.resource), field('Conjured', 'conjuredId', offer.conjured)] },
    { title: 'Flask, elixirs and scrolls', slots: [field('Flask', 'flaskId', offer.flask), ...offer.stats.map(group)], toggles: toggles(offer.sole) },
    { title: 'Food', food: true, slots: [field('Food', 'foodId', allFood ? [...offer.food, ...offer.moreFood] : offer.food), ...offer.foodGroups.map(group)], toggles: toggles(offer.chili) },
    { title: 'Explosives', slots: [field('Explosive', 'explosiveId', offer.explosive)], toggles: toggles(offer.explosiveExtras) },
    { title: 'Stones and oils', slots: [...hand(MH_SLOT, 'Main hand', 'mhImbueId', offer.imbue), ...hand(OH_SLOT, 'Off hand', 'ohImbueId', offer.offImbue)] },
    { title: 'Weapon imbues', slots: [...hand(MH_SLOT, 'Main hand', 'mhWeaponImbueId', offer.weaponImbue), ...hand(OH_SLOT, 'Off hand', 'ohWeaponImbueId', offer.offWeaponImbue)] },
    { title: 'Holiday', slots: offer.holidayGroups.map(group), toggles: toggles(offer.holiday) },
    { title: 'Miscellaneous', slots: offer.miscGroups.map(group), add: toggles(offer.misc) },
  ];
  // What an old or imported setup holds that this spec is not offered: it stays visible, to be turned off.
  for (const id of picked(cons).filter((x) => !shown.has(x))) {
    if (countsWithElixirs(lookupConsumable(id) || {})) sections[1].toggles.push(id); else sections[sections.length - 1].add.push(id);
  }
  return sections.map((s) => ({ toggles: [], add: [], ...s, slots: s.slots.filter((x) => x.options.length) })).filter((s) => s.slots.length || s.toggles.length || s.add.length);
}

export const isPicked = (loadout, id) => picked(loadout.consumables || {}).includes(id);
export function toggleConsumable(loadout, id) {
  const cons = loadout.consumables || (loadout.consumables = {});
  const on = picked(cons).includes(id);
  without(cons, (x) => x === id);
  if (!on) put(cons, id);
}

// The stones, oils and imbues for a weapon of the swap set.
export function swapImbues(spec, item, kind) {
  const offer = WOWSIMS_CONSUMABLES[SIM_OF[spec]];
  return [...new Set([...offer[kind === 'poison' ? 'weaponImbue' : 'imbue']])].filter((id) => handTakes(id, item));
}

// What an elixir or scroll grants that only the strongest source counts of: its stats, and an elixir's crit.
const grants = (id) => {
  const c = lookupConsumable(id);
  if (!c || !countsWithElixirs(c)) return {};
  const crit = elixirCrit(c);
  return { ...Object.fromEntries(Object.entries(c.s || {}).filter(([, v]) => v > 0)), ...(crit ? { crit } : {}) };
};

// Why an elixir or scroll would add nothing: the name of a pick outside its slot, or a raid buff, that gives as much of
// everything it grants (wowsims coverOf, R-0054). Null when it adds something.
export function coveredBy(loadout, id, slotIds) {
  const own = Object.entries(grants(id));
  if (!own.length) return null;
  const rivals = [
    ...raidElixirStats(loadout),
    ...picked(loadout.consumables || {}).filter((x) => x !== id && !slotIds.includes(x)).map((x) => ({ name: lookupConsumable(x) && lookupConsumable(x).n, stats: grants(x) })),
  ];
  const by = own.map(([k, v]) => rivals.find((r) => (r.stats[k] || 0) >= v));
  return by.every(Boolean) ? [...new Set(by.map((r) => r.name))].join(' and ') : null;
}
