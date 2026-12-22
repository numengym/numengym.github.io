// The Feral druid's rotations, from the wowsims Forever adaptive APLs (ui/specs/druid/feralcat/apls and
// feralbear/apls, as simplified in wowsims 513fc9b, PR #1087 "Simplify single-target Cat and Bear APLs", and retuned in
// wowsims PR #1256, b138f08 "Feral presets"): no pre-pull,
// Prowl opener, Faerie Fire, Feral Charge or running in, item swaps (the MCP), Thistle Tea, Demonic Rune, Healthstone or
// the hidden optional on-use items, and no Cat Form checks (the cat stays in Cat Form). The rotation helper and the sim
// both play them.
const S = (id) => ({ spellId: { spellId: id } });
const OTHER = (id) => ({ spellId: { otherId: id } });
const c = (v) => ({ const: { val: String(v) } });
const cmp = (lhs, op, rhs) => ({ cmp: { lhs, op, rhs } });
const math = (lhs, op, rhs) => ({ math: { op, lhs, rhs } });
const and = (...vals) => ({ and: { vals } });
const or = (...vals) => ({ or: { vals } });
const not = (val) => ({ not: { val } });
const cast = (id, condition) => ({ action: { castSpell: S(id), ...(condition ? { condition } : {}) } });
const castOther = (id, condition) => ({ action: { castSpell: OTHER(id), ...(condition ? { condition } : {}) } });
const cost = (id) => ({ spellCurrentCost: S(id) });
const known = (id) => ({ spellIsKnown: S(id) });
const onTarget = (id) => ({ sourceUnit: { type: 'CurrentTarget' }, auraId: { spellId: id } });
const talentRank = (id) => ({ talentRank: { talentId: { spellId: id } } });

const CP = { currentComboPoints: {} };
const LEFT = { remainingTime: {} };
const ENERGY = { currentEnergy: {} };
const MANA = { currentMana: {} };
const RAGE = { currentRage: {} };
const GCD_READY = cmp({ gcdTimeToReady: {} }, 'OpLe', c('0s'));
const CLEARCASTING = { auraIsActive: { auraId: { spellId: 16870 } } };
const RIP_MIN_LEFT = 8; // seconds of fight a Rip needs left

// wowsims' value variables (the adaptive cat's tuning).
const SHREDDING_ATTACKS = { talentIsKnown: { talentId: { spellId: 16966 } } };
const BLOOD_FRENZY = { talentIsKnown: { talentId: { spellId: 16958 } } };
const ONE_BLOOD_FRENZY = cmp(talentRank(16958), 'OpEq', c(1));
const TWO_BLOOD_FRENZY = cmp(talentRank(16958), 'OpGe', c(2));
const SHIFTING_POWER = { talentIsKnown: { talentId: { spellId: 1322605 } } };
const PREDATORY_DISCIPLINE = { talentIsKnown: { talentId: { spellId: 1328613 } } };
// Idol of Ferocity's equip aura (27851): its tunings apply only while it is worn.
const IDOL_OF_FEROCITY = and({ auraIsKnown: { auraId: { spellId: 27851 } } }, { auraIsActive: { auraId: { spellId: 27851 } } });
const USE_FEROCITY_HYBRID = and(not(BLOOD_FRENZY), not(SHREDDING_ATTACKS), PREDATORY_DISCIPLINE, SHIFTING_POWER, IDOL_OF_FEROCITY);
// "Use the short Claw Bite window": Claw builds (no Shredding Attacks) in a fight of 60 seconds or less.
const SHORT_CLAW_BITE_WINDOW = and(not(SHREDDING_ATTACKS), not(USE_FEROCITY_HYBRID), cmp(math({ currentTime: {} }, 'OpAdd', LEFT), 'OpLe', c('60s')));
// "Howling Hybrid in a longer fight" (wowsims #1256): Claw builds with no Blood Frenzy and Shifting Power on a full
// cooldown under 8 s (the Howling Idol's), outside the short Claw Bite window.
const HOWLING_HYBRID = and(not(SHREDDING_ATTACKS), not(BLOOD_FRENZY), SHIFTING_POWER,
  cmp({ spellFullCooldown: S(1322605) }, 'OpLt', c('8s')), not(SHORT_CLAW_BITE_WINDOW));
const RIP_LEFT = (s) => cmp({ dotRemainingTime: S(9896) }, 'OpGe', c(`${s}s`));

// "One more builder funds next-global Rip": Shred (Claw without Shredding Attacks) leaves the energy for a Rip.
const ONE_MORE_BUILDER_FUNDS_RIP = and(
  cmp(LEFT, 'OpGe', c(`${RIP_MIN_LEFT + 1}s`)),
  or(
    and(SHREDDING_ATTACKS, { spellCanCast: S(9830) }, cmp(math(ENERGY, 'OpAdd', c(10)), 'OpGe', math(cost(9830), 'OpAdd', cost(9896)))),
    and(not(SHREDDING_ATTACKS), { spellCanCast: S(9850) }, cmp(math(ENERGY, 'OpAdd', c(10)), 'OpGe', math(cost(9850), 'OpAdd', cost(9896)))),
  ),
);
// "Rip due": at 4 combo points with two Blood Frenzy points and no Shifting Power, else at 5 ("Preferred Rip CP",
// wowsims #1256), unless one more builder would leave Rip unfunded.
const RIP_DUE = and(
  cmp(CP, 'OpGe', c(4)),
  or(and(TWO_BLOOD_FRENZY, not(SHIFTING_POWER)), cmp(CP, 'OpGe', c(5)), not(ONE_MORE_BUILDER_FUNDS_RIP)),
  { auraIsInactive: { ...onTarget(9896), includeReactionTime: true } },
  cmp(LEFT, 'OpGe', c(`${RIP_MIN_LEFT}s`)),
);
const RAKE_DUE = and({ auraIsInactive: { ...onTarget(9904), includeReactionTime: true } }, cmp(LEFT, 'OpGt', c('3s'))); // "Rake minimum fight left" 3 s (#1256; was 6)

// Ferocious Bite with Predatory Discipline. "Bite combo points and Rip window": 4 combo points with Blood Frenzy, 5
// without it, while Rip has 4 more seconds (2 in a short Claw fight). "Bite energy is funded": 45 energy with
// Clearcasting, else 75 (85 with one Blood Frenzy point, 65 with two), or 60 at 5 combo points (or with two Blood
// Frenzy points and Claw builds). As wowsims #1256.
const BITE_WINDOW = and(
  PREDATORY_DISCIPLINE,
  or(and(BLOOD_FRENZY, cmp(CP, 'OpGe', c(4))), and(not(BLOOD_FRENZY), cmp(CP, 'OpGe', c(5)))),
  or(
    and(BLOOD_FRENZY, RIP_LEFT(4)),
    and(not(BLOOD_FRENZY), or(and(SHORT_CLAW_BITE_WINDOW, RIP_LEFT(2)), and(not(SHORT_CLAW_BITE_WINDOW), RIP_LEFT(4)))),
  ),
);
const BITE_FUNDED = or(
  and(CLEARCASTING, cmp(ENERGY, 'OpGe', c(45))),
  and(not(CLEARCASTING), or(
    and(not(BLOOD_FRENZY), cmp(ENERGY, 'OpGe', c(75))),
    and(ONE_BLOOD_FRENZY, cmp(ENERGY, 'OpGe', c(85))),
    and(TWO_BLOOD_FRENZY, cmp(ENERGY, 'OpGe', c(65))),
    and(or(cmp(CP, 'OpGe', c(5)), and(TWO_BLOOD_FRENZY, not(SHREDDING_ATTACKS))), cmp(ENERGY, 'OpGe', c(60))),
  )),
);
const POOL_FOR_BITE = and(BITE_WINDOW, not(BITE_FUNDED));
// "Paid builder fits the energy pool" (wowsims #1256): not while pooling for Bite; below 4 combo points, else from 60
// energy (65 with the Ferocity Hybrid tuning, 70 for the Howling Hybrid in a longer fight).
const PAID_BUILDER_FITS = and(not(POOL_FOR_BITE), or(
  cmp(CP, 'OpLt', c(4)),
  and(cmp(ENERGY, 'OpGe', c(60)), not(USE_FEROCITY_HYBRID), not(HOWLING_HYBRID)),
  and(cmp(ENERGY, 'OpGe', c(65)), USE_FEROCITY_HYBRID),
  and(cmp(ENERGY, 'OpGe', c(70)), HOWLING_HYBRID),
));
// The mana potion once you miss 2250 mana, below 1400 mana with 15 seconds of fight left.
const MANA_POTION_NEEDED = and(
  { spellIsKnown: OTHER('OtherActionResourcePotion') },
  GCD_READY,
  cmp({ spellTimeToReady: OTHER('OtherActionResourcePotion') }, 'OpLe', c('0s')),
  cmp(math({ maxMana: {} }, 'OpSub', MANA), 'OpGe', c(2250)),
  cmp(MANA, 'OpLt', c(1400)),
  cmp(LEFT, 'OpGe', c('15s')),
);
const RACIAL = 1259799;

// Cat: Ferocious Bite in the last second, the cooldowns, the mana potion and the racial, the funded Bite (above),
// Shifting Power at 53 energy or less (48 for the Howling Hybrid in a longer fight), the offensive potion, Bite at the fight's end, Clearcasting on Shred, Rip and
// Rake kept up, then Shred (Claw without Shredding Attacks) while it fits the pool, Claw when Shred cannot land, and
// Innervate when mana runs short. The trainer plays it on any target count, as wowsims does.
export const CAT_APL = {
  priorityList: [
    cast(22829, and(cmp(LEFT, 'OpLe', c('1s')), cmp(CP, 'OpGe', c(2)))),
    { action: { autocastOtherCooldowns: {} } },
    castOther('OtherActionResourcePotion', MANA_POTION_NEEDED),
    cast(RACIAL, known(RACIAL)),
    cast(22829, and(BITE_WINDOW, BITE_FUNDED)),
    cast(1322605, and({ spellCanCast: S(1322605) },
      or(and(cmp(ENERGY, 'OpLe', c(48)), HOWLING_HYBRID), and(cmp(ENERGY, 'OpLe', c(53)), not(HOWLING_HYBRID))))),
    castOther('OtherActionOffensivePotion', { spellIsKnown: OTHER('OtherActionOffensivePotion') }),
    cast(22829, and(cmp(CP, 'OpGe', c(5)), or(PREDATORY_DISCIPLINE, cmp(ENERGY, 'OpLe', c(55))), cmp(LEFT, 'OpLt', c(`${RIP_MIN_LEFT}s`)))),
    cast(9830, CLEARCASTING),
    cast(9896, RIP_DUE),
    cast(9904, RAKE_DUE),
    cast(9830, and(SHREDDING_ATTACKS, cmp(ENERGY, 'OpGe', cost(9830)), PAID_BUILDER_FITS)),
    cast(9850, and(not(SHREDDING_ATTACKS), cmp(ENERGY, 'OpGe', cost(9850)), PAID_BUILDER_FITS)),
    cast(9850, and(not({ spellCanCast: S(9830) }), cmp(ENERGY, 'OpGe', cost(9830)), or(CLEARCASTING, not(POOL_FOR_BITE)), cmp(ENERGY, 'OpGe', cost(9850)))),
    cast(29166, and(
      { spellIsReady: S(29166) },
      not(and({ auraIsKnown: { auraId: { spellId: 1270842 } } }, { auraIsActive: { auraId: { spellId: 1270842 } } })),
      cmp(MANA, 'OpLt', c(1400)),
      GCD_READY,
      cmp(ENERGY, 'OpLe', c(30)),
      not(CLEARCASTING),
      cmp(LEFT, 'OpGe', c('15s')),
    )),
  ],
};

const PRIMAL_BITE = 1238070;
// "Maul leaves rage for a nearby Primal Bite": it leaves the rage for a Primal Bite due within 1.5 seconds.
const MAUL_LEAVES_PRIMAL_BITE = or(
  not(known(PRIMAL_BITE)),
  cmp({ spellTimeToReady: S(PRIMAL_BITE) }, 'OpGt', c('1.5s')),
  cmp(math(RAGE, 'OpSub', cost(9881)), 'OpGe', cost(PRIMAL_BITE)),
);
// "Attack-power reduction is covered": Demoralizing Roar up, or a raid's Vindication on the target.
const AP_REDUCTION_COVERED = or(
  not({ auraShouldRefresh: { auraId: { spellId: 9898 }, maxOverlap: c('0s') } }),
  and({ auraIsKnown: { sourceUnit: { type: 'CurrentTarget' }, auraId: { spellId: 440667, tag: -1 } } },
    { auraIsActive: { sourceUnit: { type: 'CurrentTarget' }, auraId: { spellId: 440667, tag: -1 } } }),
);

// Bear (one list for every target count since wowsims 513fc9b; retuned in #1256): Barkskin at 60% health or less, the
// reactive defensive trinkets, the racial, the Goblin Sapper Charge, the defensive potion when ready (with none, the
// offensive one below 20 rage), Frenzied Regeneration at 28% health or less, Demoralizing Roar kept up, Primal Bite on
// cooldown, on two or more targets five Lacerates kept on the main target and on three or more Swipe (wowsims #1773),
// Lacerate as the filler (Swipe without it), and Maul while it leaves enough for a coming Primal Bite. No Enrage row
// since #1256.
const HEALTH_LE = (pct) => cmp({ currentHealthPercent: {} }, 'OpLe', c(`${pct}%`));
const ITEM = (itemId) => ({ spellId: { itemId } });
const BARKSKIN_UP = { auraIsActive: { auraId: { spellId: 22812 } } };
// wowsims' "Reactive defensive trinkets": Vigilance Charm at 40% health, Defiler's and Arathor's Talismans at 50%, not
// over Barkskin above 30%; Adaptive Combat Assistant at 20%.
const REACTIVE_TRINKET = (itemId, pct, barkskin) => ({ action: { castSpell: ITEM(itemId), condition: and(
  { spellIsKnown: ITEM(itemId) }, HEALTH_LE(pct), ...(barkskin ? [or(not(BARKSKIN_UP), HEALTH_LE(30))] : [])) } });
export const BEAR_APL = {
  priorityList: [
    cast(22812, HEALTH_LE(60)),
    REACTIVE_TRINKET(18370, 40, true),
    REACTIVE_TRINKET(20072, 50, true),
    REACTIVE_TRINKET(20071, 50, true),
    REACTIVE_TRINKET(272437, 20, false),
    cast(RACIAL, known(RACIAL)),
    { action: { condition: { spellIsKnown: { spellId: { itemId: 10646 } } }, castSpell: { spellId: { itemId: 10646 } } } },
    castOther('OtherActionDefensivePotion', { spellIsKnown: OTHER('OtherActionDefensivePotion') }),
    castOther('OtherActionOffensivePotion', and(
      { spellIsKnown: OTHER('OtherActionOffensivePotion') },
      not({ spellIsKnown: OTHER('OtherActionDefensivePotion') }),
      cmp(RAGE, 'OpLt', c(20)),
    )),
    cast(22842, HEALTH_LE(28)),
    cast(9898, not(AP_REDUCTION_COVERED)),
    cast(PRIMAL_BITE, known(PRIMAL_BITE)),
    // On two or more targets, five Lacerates kept on the main target (refreshed under 7 s) before Swipe (wowsims
    // 87a2622/c36977f, #1773). wowsims' next row, Lacerate kept the same way on the second target when there are
    // exactly two, casts on next_target, which the trainer's helper cannot do yet (SPEC_NOTES); its bleed-immune
    // checks are left out, as the trainer's targets all bleed.
    cast(1235827, and(
      cmp({ numberTargets: {} }, 'OpGe', c(2)),
      known(1235827),
      or(cmp({ auraNumStacks: onTarget(1235827) }, 'OpLt', c(5)), cmp({ auraRemainingTime: onTarget(1235827) }, 'OpLt', c('7s'))),
    )),
    // Swipe as the filler on three or more targets (wowsims 87a2622).
    cast(9908, cmp({ numberTargets: {} }, 'OpGe', c(3))),
    cast(1235827, known(1235827)),
    cast(9908, not(known(1235827))),
    cast(9881, MAUL_LEAVES_PRIMAL_BITE),
  ],
};
