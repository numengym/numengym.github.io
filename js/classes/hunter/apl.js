// The hunter's side of the rotation helper (js/apl.js): which wowsims spell, aura and talent ids are which of the
// trainer's actions, your Hunter's Mark and Serpent Sting on the target, and what the look-ahead copies (mana; it is
// not predicted).
import { ABILITIES, MISSED_WEAVES } from '../../data/hunter.js';
import { RACIALS } from '../../data/warrior.js';

const SPELLS = {};
for (const [id, ab] of Object.entries(ABILITIES)) if (ab.spellId) SPELLS[ab.spellId] = id;
// The book ranks (Serpent Sting IX, Aspect of the Hawk VII) a wowsims rotation can still name: the trainer's rank you
// have (wowsims 7535c88 casts the trainer's top rank; its book rank toggles are off by default).
SPELLS[25295] = 'serpentSting';
SPELLS[25296] = 'aspectOfTheHawk';
for (const r of Object.values(RACIALS)) if (r.active && r.active.spellId) SPELLS[r.active.spellId] = 'racial';

const AURAS = { 3045: 'rapidFire', 6150: 'quickShots', 1242512: 'rapidRecuperation', 19574: 'bestialWrath', 19615: 'frenzy', 1317257: 'striderKick' };
for (const r of Object.values(RACIALS)) if (r.active && r.active.spellId) AURAS[r.active.spellId] = 'racial';
const TALENTS = { 1299346: 'trueshotAura', 415370: 'loneWolf', 19552: 'deadlyAspects' };

export const HUNTER_APL_HOOKS = {
  strictTiming: true,
  spells: SPELLS,
  auras: AURAS,
  talents: TALENTS,
  other: { OtherActionResourcePotion: 'potion', OtherActionOffensivePotion: 'offensivePotion', OtherActionDefensivePotion: 'defensivePotion' },
  items: { 12662: 'conjured' },

  state: (f) => ({ mana: f.mana }),
  withState(f, st, dt, fn) {
    const keep = f.mana;
    f.manaNow = st.mana;
    try { return fn(); } finally { f.manaNow = keep; }
  },
  afford: (f, st, dt, id) => st.mana >= f.cost(id),
  castGcd(f, st, id) { st.mana -= f.cost(id); },
  apply(f, st, id) { st.mana -= f.cost(id); return false; },
  // Mana from the look-ahead's copy; the weave's values: where you stand, how fast you run, and the two auto attacks'
  // timers (RangedAuto: Auto Shot, MainHandAuto: the melee weapon), each its own.
  value(ev, kind, a = {}) {
    const f = ev.f;
    const t = f.t + ev.dt;
    const ranged = a.autoType === 'RangedAuto' || a.autoType === 'Ranged';
    switch (kind) {
      case 'currentManaPercent': return f.maxMana ? ev.st.mana / f.maxMana : 0;
      case 'currentMana': return ev.st.mana;
      case 'unitDistance': return f.geo.dist[f.primary];
      case 'unitMovementSpeed': return 7 * (f.moveSpeedMult ? f.moveSpeedMult() : 1);
      case 'autoTimeSinceLast': return Math.max(0, t - (ranged ? f.lastRanged : f.lastMelee));
      case 'autoTimeToNext': return Math.max(0, (ranged ? f.mhNext : f.meleeAt.mh) - t);
      case 'autoSwingTime': return ranged ? f.c.mh.speed / f.hasteMult() : f.meleeSpeed('mh');
      // wowsims 8376c5e hunter_active_hawks: your hawks up, 0 to 2, from the moment the dive lands.
      case 'hunterActiveHawks': return (f.hawks || []).filter((h) => h && h.end > t).length;
      // wowsims f4f2be0 hunter_weave_window (sim/hunter/hunter.go weaveWindowTaken): whether you take the weave window
      // your last Auto Shot opened, rolled at the first ask after each Auto Shot against MISSED_WEAVES and held until the
      // next one, so a window let go by stays let go by.
      case 'hunterWeaveWindow': {
        if (!(MISSED_WEAVES > 0)) return 1;
        if (f.weaveRolledAt !== f.lastRanged) { f.weaveRolledAt = f.lastRanged; f.weaveTaken = !(f.rng() < MISSED_WEAVES); }
        return f.weaveTaken ? 1 : 0;
      }
      case 'spellInRange': {
        const ab = ABILITIES[ev.resolve(a.spellId)];
        if (!ab) return 0;
        if (ab.shot) return f.inRange() ? 1 : 0;
        if (ab.melee) return f.geo.dist[f.primary] <= 5 ? 1 : 0;
        return 1;
      }
      default: return undefined;
    }
  },
  dot(ev, sid) {
    // Each rank's own dot (wowsims: dot(serpent_sting) is Rank 8's, dot(serpent_sting_rank4) Rank 4's, 16a742d).
    const rank = sid === 13555 || sid === 25295 ? 'serpentSting' : sid === 13551 ? 'serpentStingRank4' : null;
    if (rank) { const own = ev.f.own(ev.f.target); return own.serpentSting && (own.serpentStingId || 'serpentSting') === rank ? own.serpentStingEnd || 0 : 0; }
    return null;
  },
  // Your Hunter's Mark on the target.
  targetAura(ev, sid) {
    if (sid === 14325) return ev.f.own(ev.f.target).hmEnd || 0;
    return null;
  },
  beforePull(f, apl, ev) {
    if (!(f.own(f.target).hmEnd > f.t) && !f.blocker('huntersMark')) return { next: null, now: ['huntersMark'] };
    // A shot the APL starts before the pull (MM's Sniper Shot): cast it so it lands as the fight starts.
    for (const id of ev.prepullIds()) if (f.A[id] && f.A[id].castTime && !f.blocker(id)) return { next: id, now: [] };
    return null;
  },
  // wowsims' hunter major cooldowns: Rapid Fire, Bestial Wrath, the racial and the explosive when ready, a mana potion
  // or Demonic Rune when it fits under your maximum mana.
  autocast(ev) {
    const out = ['rapidFire', 'bestialWrath', 'racial', 'explosive'];
    if (ev.st.mana + 2250 <= ev.f.maxMana) out.push('potion');
    if (ev.st.mana + 1500 <= ev.f.maxMana) out.push('conjured');
    return out;
  },
  names: { currentManaPercent: 'mana (%)', currentMana: 'mana', hunterActiveHawks: 'your hawks up', hunterWeaveWindow: 'you take this weave window' },
};
