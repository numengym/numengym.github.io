// The priest's side of the rotation helper (js/apl.js): which wowsims spell, aura and talent ids are which of the
// trainer's actions, and what the look-ahead copies (mana; it is not predicted).
import { ABILITIES } from '../../data/priest.js';
import { RACIALS } from '../../data/warrior.js';

const SPELLS = {};
for (const [id, ab] of Object.entries(ABILITIES)) if (ab.spellId) SPELLS[ab.spellId] = id;
for (const r of Object.values(RACIALS)) if (r.active && r.active.spellId) SPELLS[r.active.spellId] = 'racial';
// The priests' racial spells the APL names: Elune's Light, Eureka! for priests.
Object.assign(SPELLS, { 1259799: 'racial', 1259823: 'racial' });

const AURAS = { 1284536: 'holyPurpose', 15473: 'shadowform', 14751: 'innerFocus', 1326168: 'darkInspiration', 10060: 'powerInfusion', 19312: 'shadowguard', 19266: 'touchOfWeakness', 2651: 'elunesGrace' };
for (const r of Object.values(RACIALS)) if (r.active && r.active.spellId) AURAS[r.active.spellId] = 'racial';
const TALENTS = { 15407: 'mindFlay', 15473: 'shadowform', 14751: 'innerFocus', 15286: 'vampiricEmbrace', 10060: 'powerInfusion' };

export const PRIEST_APL_HOOKS = {
  strictTiming: true,
  spells: SPELLS,
  auras: AURAS,
  talents: TALENTS,
  other: { OtherActionResourcePotion: 'potion', OtherActionOffensivePotion: 'offensivePotion', OtherActionDefensivePotion: 'defensivePotion' },
  // The potions the Shadow APL drinks by name (wowsims 73b7c4c): the Major Mana Potion and the Major Spellblasting Potion.
  items: { 12662: 'conjured', 13444: 'potion', 250937: 'offensivePotion' },

  state: (f) => ({ mana: f.mana }),
  withState(f, st, dt, fn) {
    const keep = f.mana;
    f.manaNow = st.mana;
    f.planning = true; // the rotation waits for Shoot's shot (PriestFight.besideAim)
    try { return fn(); } finally { f.manaNow = keep; f.planning = false; }
  },
  afford: (f, st, dt, id) => st.mana >= f.cost(id),
  castGcd(f, st, id) { st.mana -= f.cost(id); },
  // Shoot holds you until its shot: nothing else is picked after it.
  apply(f, st, id) { if (id === 'wand') st.aiming = true; st.mana -= f.cost(id); return false; },
  canCast: (f, st, id) => !st.aiming,
  value(ev, kind) {
    if (kind === 'currentManaPercent') return ev.f.maxMana ? ev.st.mana / ev.f.maxMana : 0;
    if (kind === 'currentMana') return ev.st.mana;
    return undefined;
  },
  // Your Shadow Weaving on the target, with its stacks.
  targetAura(ev, sid) {
    const own = ev.f.own(ev.f.target);
    if (sid === 15258) return { end: own.swEnd || 0, stacks: own.sw || 0 };
    if (sid === 15286) return own.veEnd || 0;
    return null;
  },
  dot(ev, sid) {
    const own = ev.f.own(ev.f.target);
    if (sid === 10894) return own.shadowWordPainEnd || 0;
    if (sid === 19280) return own.devouringPlagueEnd || 0;
    if (sid === 15261) return own.holyFireEnd || 0;
    if (sid === 15265) return own.holyFireR5End || 0;
    return null;
  },
  beforePull(f, apl, ev) {
    for (const id of ev.prepullIds()) {
      if (f.aura(id)) continue;
      if (!f.blocker(id)) return f.A[id].spell ? { next: id, now: [] } : { next: null, now: [id] };
    }
    return null;
  },
  // wowsims' priest major cooldowns: the racial, Power Infusion and the offensive potion (spell power) when ready, a
  // Demonic Rune or mana potion when it fits under your maximum mana.
  autocast(ev) {
    const f = ev.f;
    const out = ['racial', 'powerInfusion'];
    if (ev.st.mana + 1500 <= f.maxMana) out.push('conjured');
    if (f.c.uses.potion && ev.st.mana + 2250 <= f.maxMana) out.push('potion');
    out.push('offensivePotion');
    return out;
  },
  names: { currentManaPercent: 'mana (%)', currentMana: 'mana' },
};
