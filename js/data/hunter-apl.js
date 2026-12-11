// The hunter's rotations: the wowsims Forever turret APL (ui/specs/hunter/dps/apls/turret.apl.siml, with walk_in and
// common.apl.siml it uses), which the MM and SV builds both run (SV since wowsims 45bf54d), without the walk from Pull
// range to the shooting spot (you start there). The rotation helper and the sim both play them.
const S = (id) => ({ spellId: { spellId: id } });
const cast = (id, condition) => ({ action: { castSpell: S(id), ...(condition ? { condition } : {}) } });
const not = (val) => ({ not: { val } });
const COOLDOWNS = { action: { autocastOtherCooldowns: {}, condition: { cmp: { lhs: { currentTime: {} }, op: 'OpGe', rhs: { const: { val: '5s' } } } } } };
const MARK = cast(14325, not({ auraIsActive: { auraId: { spellId: 14325 }, sourceUnit: { type: 'CurrentTarget' } } }));
// Several targets (wowsims e0c51c3, b68c1a5): Volley at 4 or more, Multi-Shot first at 2 or more, and Serpent Sting on
// up to three targets with no mana gate (the trainer's dots go on the main target, js/apl.js multidot).
const targets = (n) => ({ cmp: { lhs: { numberTargets: {} }, op: 'OpGe', rhs: { const: { val: String(n) } } } });
const VOLLEY = { action: { channelSpell: S(14295), condition: targets(4) } };
const MULTI = cast(2643, targets(2));
const MULTIDOT = { action: { multidot: { spellId: { spellId: 13555 }, maxDots: 3, maxOverlap: { const: { val: '0ms' } } } } };
// Hunter's Mark and Aspect of the Hawk before the pull (the fight starts in the aspect).
const PREPULL = [
  { action: { castSpell: S(14325) }, doAtValue: { const: { val: '-22s' } } },
  { action: { castSpell: S(14322) }, doAtValue: { const: { val: '-20s' } } },
];

// MM (wowsims 192fa29): Hunter's Mark, Serpent Sting, Arcane Shot, Aimed Shot, then Sniper Shot (the least damage per
// second of casting, so it fills the gaps); Rapid Fire and the consumables from 5 sec in. A Sniper Shot is started one
// cast before the pull, so it lands as the fight starts.
const SNIPER = 1310786;
// Mana short (wowsims 16a742d): the boss's health bar stands for the time left, so mana more than 20% behind it runs
// out before the boss dies: Aimed Shot drops to Rank 1 (19434, a quarter of the mana). With too little mana for
// Serpent Sting Rank 8 (the multidot row cannot cast), Rank 4 (13551, a third of the mana) goes on a target with
// neither rank. The single-target Serpent Sting row folds into the multidot row; the Multi-Shot toggle ($use_multi_shot,
// off in every preset) joins the two-target row, so that row stays MULTI here.
const MANA_BEHIND = { cmp: { lhs: { currentManaPercent: {} }, op: 'OpLt', rhs: { math: { op: 'OpSub', lhs: { remainingTimePercent: {} }, rhs: { const: { val: '20%' } } } } } };
const STUNG = { or: { vals: [{ dotIsActive: S(13555) }, { dotIsActive: S(13551) }] } };
export const MARKSMANSHIP_APL = {
  prepullActions: [...PREPULL, { action: { castSpell: S(SNIPER) }, doAtValue: { math: { op: 'OpMul', lhs: { spellCastTime: S(SNIPER) }, rhs: { const: { val: '-1' } } } } }],
  priorityList: [COOLDOWNS, MARK, VOLLEY, MULTI, MULTIDOT, cast(13551, not(STUNG)), cast(14287), cast(20904, not(MANA_BEHIND)), cast(19434), cast(SNIPER)],
};
// SV: the same turret (wowsims 45bf54d: Aimed Shot takes the cooldown it shares with Multi-Shot; turret_multi stays a
// preset in wowsims only). The SV build does not learn Sniper Shot, so its lines do nothing there.
export const SURVIVAL_APL = MARKSMANSHIP_APL;
// BM: turret_hawk.apl.siml since wowsims 65b3f51 (the hawks' swings after the November 10 hotfix), which is the turret
// with Use Summon Hawk on since wowsims d786007: Summon Hawk, Summon Hawk, Arcane Shot in turn on their shared cooldown
// in Arcane Shot's place, with the turret's Serpent Sting spread and downranks, Aimed Shot Rank 1 when mana falls
// behind and Sniper Shot (BM does not learn it, so those lines do nothing). Bestial Wrath goes out with the other
// cooldowns from 5 sec in.
const HAWK = 1293527;
export const BEAST_MASTERY_APL = {
  prepullActions: MARKSMANSHIP_APL.prepullActions,
  priorityList: [
    COOLDOWNS, MARK, VOLLEY, MULTI, MULTIDOT, cast(13551, not(STUNG)),
    { action: { resetSequence: { sequenceName: 'HHA' }, condition: { sequenceIsComplete: { sequenceName: 'HHA' } } } },
    { action: { sequence: { name: 'HHA', actions: [{ castSpell: S(HAWK) }, { castSpell: S(HAWK) }, { castSpell: S(14287) }] } } },
    cast(20904, not(MANA_BEHIND)), cast(19434), cast(SNIPER),
  ],
};
