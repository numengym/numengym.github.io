// The hunter's rotations: the wowsims Forever turret APL (ui/specs/hunter/dps/apls/turret.apl.siml, with walk_in and
// common.apl.siml it uses), which the MM and SV builds both run (SV since wowsims 45bf54d), without the walk from Pull
// range to the shooting spot (you start there). The rotation helper and the sim both play them.
const S = (id) => ({ spellId: { spellId: id } });
const cast = (id, condition) => ({ action: { castSpell: S(id), ...(condition ? { condition } : {}) } });
const not = (val) => ({ not: { val } });
const COOLDOWNS = { action: { autocastOtherCooldowns: {}, condition: { cmp: { lhs: { currentTime: {} }, op: 'OpGe', rhs: { const: { val: '5s' } } } } } };
const MARK = cast(14325, not({ auraIsActive: { auraId: { spellId: 14325 }, sourceUnit: { type: 'CurrentTarget' } } }));
const STING = cast(13555, not({ dotIsActive: S(13555) }));
// Several targets (wowsims e0c51c3): Volley at 5 or more, Multi-Shot first at 2 or more, and Serpent Sting on up to
// three targets while above 50% mana (the trainer's dots go on the main target, js/apl.js multidot).
const targets = (n) => ({ cmp: { lhs: { numberTargets: {} }, op: 'OpGe', rhs: { const: { val: String(n) } } } });
const VOLLEY = { action: { channelSpell: S(14295), condition: targets(5) } };
const MULTI = cast(2643, targets(2));
const MULTIDOT = { action: { multidot: { spellId: { spellId: 13555 }, maxDots: 3, maxOverlap: { const: { val: '0ms' } } }, condition: { cmp: { lhs: { currentManaPercent: {} }, op: 'OpGt', rhs: { const: { val: '50%' } } } } } };
// Hunter's Mark and Aspect of the Hawk before the pull (the fight starts in the aspect).
const PREPULL = [
  { action: { castSpell: S(14325) }, doAtValue: { const: { val: '-22s' } } },
  { action: { castSpell: S(14322) }, doAtValue: { const: { val: '-20s' } } },
];

// MM (wowsims 192fa29): Hunter's Mark, Serpent Sting, Arcane Shot, Aimed Shot, then Sniper Shot (the least damage per
// second of casting, so it fills the gaps); Rapid Fire and the consumables from 5 sec in. A Sniper Shot is started one
// cast before the pull, so it lands as the fight starts.
const SNIPER = 1310786;
export const MARKSMANSHIP_APL = {
  prepullActions: [...PREPULL, { action: { castSpell: S(SNIPER) }, doAtValue: { math: { op: 'OpMul', lhs: { spellCastTime: S(SNIPER) }, rhs: { const: { val: '-1' } } } } }],
  priorityList: [COOLDOWNS, MARK, VOLLEY, MULTI, STING, MULTIDOT, cast(14287), cast(20904), cast(SNIPER)],
};
// SV: the same turret (wowsims 45bf54d: Aimed Shot takes the cooldown it shares with Multi-Shot; turret_multi stays a
// preset in wowsims only). The SV build does not learn Sniper Shot, so its lines do nothing there.
export const SURVIVAL_APL = MARKSMANSHIP_APL;
// BM: turret_hawk.apl.siml since wowsims 65b3f51 (the hawks' swings after the November 10 hotfix): no Sniper Shot;
// Summon Hawk, Summon Hawk, Arcane Shot in turn on their shared cooldown, then Aimed Shot. Bestial Wrath goes out with
// the other cooldowns from 5 sec in.
const HAWK = 1293527;
export const BEAST_MASTERY_APL = {
  prepullActions: PREPULL,
  priorityList: [
    COOLDOWNS, MARK, VOLLEY, MULTI, STING, MULTIDOT,
    { action: { resetSequence: { sequenceName: 'HHA' }, condition: { sequenceIsComplete: { sequenceName: 'HHA' } } } },
    { action: { sequence: { name: 'HHA', actions: [{ castSpell: S(HAWK) }, { castSpell: S(HAWK) }, { castSpell: S(14287) }] } } },
    cast(20904),
  ],
};
