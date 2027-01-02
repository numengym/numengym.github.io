// The warrior on top of the core unit (engine/unit.js): rage, stances, the warrior's abilities and talents.
// Formulas follow wowsims/forever: rage from sim/core/rage.go, abilities and talents from sim/warrior/*.go.
import {
  ABILITIES, AURAS, DAMAGE_TAKEN, DAMAGE_TAKEN_RAGE, FOCUSED_RAGE, MELEE_ABILITIES, RAGE, RANGE, REFUND_ON_MISS, STANCES, TALENT, THREAT,
  parseTalents,
} from '../../data/warrior.js';
import { EXECUTE_PHASE, Unit } from '../../engine/unit.js';
import { LEVEL_DAMAGE_MULT } from '../../engine/target.js';

const WEAPON = { axe: 1, mace: 4, polearm: 6, staff: 8, sword: 9 }; // wowsims WeaponType
// Usable before the pull without starting the fight (the wowsims APLs' pre-pull: Berserker Rage at -4.5 s,
// Bloodrage and Battle Shout at -3 s).
const PREPULL = new Set(['bloodrage', 'berserkerRage', 'battleShout', 'recklessSwings']);
// A physical roll: the base points spread by half the row's Variance, rounded to a whole number (sim/core/spelldata/
// effect.go RollAt, wowsims ff8c769), so Revenge rank 1 rolls 20 to 24.
const physicalRoll = (ab, r) => Math.round(ab.base * (1 + ab.variance / 2 * (2 * r - 1)));
// Hits whose damage Sweeping Strikes does not copy (wowsims talents_arms.go: Whirlwind, which brings its own
// strike instead (whirlwindSweep), Thunder Clap, a magic hit, and the copies).
const NO_SWEEP = new Set(['whirlwind', 'whirlwindOh', 'sweepingStrikes', 'deepWounds', 'rend', 'touchOfTheGrave', 'thunderClap']);
// The spell hit table against a level 63 boss (sim/core/target.go spellMissChance): Thunder Clap and Demoralizing
// Shout are physical but roll as spells, and miss 17% of the time less your hit.
const SPELL_MISS = 0.17;
// Rage that makes no threat (sim/core/rage.go NoThreat): from your own swings, hits taken and refunds.
const RAGE_NO_THREAT = new Set(['Main Hand', 'Off Hand', 'damage taken', 'refund']);
// The abilities the rage is for, as the APL suggestions see it (trackShort).
const RAGE_HUNGRY = ['bloodthirst', 'mortalStrike', 'whirlwind'];

export class WarriorFight extends Unit {
  static ABILITIES = ABILITIES;
  static AURA_NAMES = Object.fromEntries(Object.entries(AURAS).map(([id, a]) => [id, a.name]));

  // opts (on top of the core's): { startRage, startStance, precastShout }
  constructor(sheet, opts, rng = Math.random, encounter = null) {
    super(sheet, opts, rng, encounter);
    this.tal = parseTalents(sheet.talents);
    this.maxRage = RAGE.max * (this.racial.maxRageMult || 1);
    this.rage = Math.min(this.maxRage, opts.startRage);
    this.stance = opts.startStance || 'berserker'; // Arms starts in Battle Stance
    this.queued = null; // Heroic Strike / Cleave waiting for the next main-hand swing
    Object.assign(this.review, { rageWasted: 0, btIdle: 0, wwIdle: 0, hsQueued: 0, overpowerMissed: 0, stanceRageLost: 0, stanceSwapsLost: 0, rageFromDamage: 0 });
    Object.assign(this.stats, { rage: [], rageGain: {}, rageWaste: {}, rageSpent: {}, short: [] }); // rage: [t, rage] samples
    this.shortNow = {}; // the main abilities short of rage right now (trackShort)
    if (opts.precastShout) this.setAura('battleShout', ABILITIES.battleShout.duration - 3);
  }

  // ---- stats (core hooks) --------------------------------------------------------------------

  shoutAp() { return this.aura('battleShout') ? ABILITIES.battleShout.ap + (this.c.bsT2 ? ABILITIES.battleShout.t2Bonus : 0) : 0; }
  stanceCrit() { return STANCES[this.stance].crit; }
  addCritBonus(crit) {
    crit += this.tal.cruelty * TALENT.cruelty.critPerRank;
    // Weaponmaster: crit with an axe or polearm.
    if (this.tal.weaponmaster && [WEAPON.axe, WEAPON.polearm].includes(this.c.mh.type)) crit += this.tal.weaponmaster * TALENT.weaponmaster.critPerRank;
    if (this.aura('recklessness')) crit += ABILITIES.recklessness.crit;
    return crit;
  }
  applyHasteBonus(h) {
    if (this.aura('flurry')) h *= 1 + this.tal.flurry * TALENT.flurry.hastePerRank;
    return h;
  }
  applyDamageBonus(m) {
    if (this.aura('deathWish')) m *= 1 + ABILITIES.deathWish.damage;
    if (this.aura('enrage')) m *= 1 + (this.enragePct ?? this.tal.enrage * TALENT.enrage.dmgPerRank);
    if (this.c.mh.twoHand) m *= 1 + this.tal.twohandedWeaponSpecialization * TALENT.twohandedWeaponSpecialization.dmgPerRank;
    if (STANCES[this.stance].damage) m *= 1 + STANCES[this.stance].damage;
    if (this.c.shield && this.tal.bastion) m *= 1 + this.tal.bastion * TALENT.bastion.dmgPerRank;
    return m;
  }
  // Weaponmaster with a mace or staff ignores part of the armor.
  applyArmorIgnore(armor) {
    if (this.tal.weaponmaster && [WEAPON.mace, WEAPON.staff].includes(this.c.mh.type)) armor *= 1 - this.tal.weaponmaster * TALENT.weaponmaster.armorIgnorePerRank;
    return armor;
  }
  addHitBonus(hand, hit) {
    if (hand === 'oh') hit += this.tal.furiousPrecision * TALENT.furiousPrecision.ohHitPerRank;
    return hit;
  }
  offhandMult() { return 1 + this.tal.dualWieldSpecialization * TALENT.dualWieldSpecialization.ohDmgPerRank; }
  critMultiplier(yellow) { return yellow ? 1 + (1 + this.tal.impale * TALENT.impale.critBonusPerRank) : 2; }

  // ---- casts (Slam) --------------------------------------------------------------------------

  gcdBonus(id) { return id === 'slam' ? this.tal.improvedSlam * TALENT.improvedSlam.gcdPerRank : 0; } // Reckless Swings' 1 s GCD is 1.5 s since hotfix 2026-12-22 (wowsims fc562e6)
  castTimeBonus(id) { return id === 'slam' ? this.tal.improvedSlam * TALENT.improvedSlam.castPerRank : 0; }
  cooldownBonus(id, cd) {
    if (id === 'intercept') cd -= this.tal.improvedIntercept * TALENT.improvedIntercept.cdPerRank;
    if (id === 'slam') cd -= this.tal.improvedSlam * TALENT.improvedSlam.cdPerRank;
    if (id === 'whirlwind') cd -= this.tal.improvedWhirlwind * TALENT.improvedWhirlwind.cdPerRank;
    if (id === 'shieldWall') cd -= this.tal.improvedShieldWall * TALENT.improvedShieldWall.cdPerRank;
    return cd;
  }
  // Slam holds your swings and restarts them; Improved Slam's Slam (1310200) does not touch the swing timer.
  castResets(id) { return !(id === 'slam' && this.tal.improvedSlam) && !ABILITIES[id].ranged; }
  completeCast(c) {
    const ab = ABILITIES[c.id];
    if (ab.ranged) { this.rangedShot(c.id); return; } // Shoot Bow, Crossbow or Gun
    // Slam's rage and cooldown are taken when it lands (wowsims core/cast.go): a Heroic Strike that took the rage fails it.
    const cost = this.cost(c.id);
    if (this.rage < cost) { this.emit({ type: 'error', reason: 'Not enough rage' }); return; }
    if (ab.cd) this.cds[c.id] = this.t + this.cooldownFor(c.id);
    this.spendRage(cost, c.id);
    this.strike(c.id, ab.name, () => this.weaponDamage('mh', false) + ab.bonus, { refund: cost });
  }
  costOnCancel() { return 0; }

  // ---- damage taken ----------------------------------------------------------------------------

  damageTakenMult() {
    let m = 1;
    if (this.stance === 'berserker') m *= 1 + DAMAGE_TAKEN.berserker;
    if (this.stance === 'defensive') m *= 1 + DAMAGE_TAKEN.defensive;
    if (this.aura('deathWish')) m *= 1 + DAMAGE_TAKEN.deathWish;
    if (this.aura('recklessness')) m *= 1 + DAMAGE_TAKEN.recklessness;
    if (this.aura('shieldWall')) m *= 1 + DAMAGE_TAKEN.shieldWall;
    return m;
  }

  // ---- tanking (core hooks) ----------------------------------------------------------------------

  bonusDefense() { return this.tal.anticipation * TALENT.anticipation.defensePerRank; }
  bonusParry() { return this.tal.deflection * TALENT.deflection.parryPerRank; }
  bonusBlock() {
    return this.tal.shieldSpecialization * TALENT.shieldSpecialization.blockPerRank + (this.aura('shieldBlock') ? ABILITIES.shieldBlock.blockPct : 0);
  }

  // A swing at you that missed, was dodged, parried or blocked: Revenge can be used for 5 s (Defensive State 5302).
  // A block gives rage with Shield Specialization and spends a Shield Block charge; a dodge or parry with a shield
  // gives rage with Master of Defense.
  onAvoid(outcome) {
    if (outcome === 'miss') return;
    this.setAura('revengeWindow', ABILITIES.revenge.window);
    if (outcome === 'block') {
      if (this.tal.shieldSpecialization && this.rng() < this.tal.shieldSpecialization * TALENT.shieldSpecialization.rageChancePerRank) {
        this.addRage(TALENT.shieldSpecialization.rage, 'Shield Specialization');
      }
      // The last charge's block keeps Shield Block up to the end of its spell batch; blocks in it spend nothing.
      const sb = this.aura('shieldBlock');
      if (sb && sb.stacks > 1) sb.stacks--;
      else if (sb && !sb.lastSpent) {
        sb.lastSpent = true;
        sb.stacks = 0;
        this.schedule(this.t + ABILITIES.shieldBlock.batch, () => { if (this.auras.shieldBlock === sb) this.dropAura('shieldBlock'); });
      }
    } else if (this.c.shield && this.tal.masterOfDefense && this.rng() < this.tal.masterOfDefense * TALENT.masterOfDefense.chancePerRank) {
      this.addRage(TALENT.masterOfDefense.rage, 'Master of Defense');
    }
  }

  // ---- threat (core hooks) -----------------------------------------------------------------------

  // Your stance's threat, and Defiance in Defensive Stance with a shield.
  threatMult() {
    let m = THREAT.stance[this.stance] || 1;
    if (this.stance === 'defensive' && this.c.shield) m *= 1 + (TALENT.defiance.threat[this.tal.defiance] || 0);
    return m;
  }
  threatOf(key, amount) {
    if (key === 'heroicStrike') return amount + THREAT.heroicStrike.flat;
    if (key === 'cleave') return amount + THREAT.cleave.flat; // APPROX: wowsims splits it over the targets hit
    if (key === 'slam') return amount + THREAT.slam.flat;
    if (key === 'shieldSlam') return amount + THREAT.shieldSlam.flat;
    if (key === 'revenge') return amount * THREAT.revenge.mult;
    if (key === 'overpower') return amount * THREAT.overpower.mult;
    if (key === 'shieldBash') return amount * THREAT.shieldBash.mult;
    if (key === 'hamstring') return amount * THREAT.hamstring.mult;
    if (key === 'execute') return amount * THREAT.execute.mult;
    return amount;
  }

  // A physical ability that rolls on the spell table (Thunder Clap, Demoralizing Shout): did it land?
  spellLands() { return this.rng() >= Math.max(0, SPELL_MISS - this.hitPct('mh') / 100); }

  // A hit taken gives rage and can proc Enrage and Blood Craze.
  onDamageTaken(amount, dmg, outcome, school = 'physical', periodic = false, self = false) {
    // Berserker Rage doubles it (sim/warrior/berserker_rage.go, whose amount waits on an in-game test).
    const rage = DAMAGE_TAKEN_RAGE * amount * (this.aura('berserkerRage') ? ABILITIES.berserkerRage.damageTakenRage : 1);
    this.review.rageFromDamage += rage;
    this.addRage(rage, 'damage taken');
    // Enrage: a non-physical spell hit rolls 25%, a swing or physical hit 30% (swings reach here as physical; wowsims 0c9b04b).
    // Only a hit that deals damage rolls it: a periodic tick never does, nor a miss, dodge, parry or full block, which
    // never reach here (wowsims 4300bbe, EV-0123, sim/warrior/talents_fury.go).
    // A critical strike taken always Enrages, for 5% a rank (hotfix push 115123). One Enrage is up at a time: a proc
    // for a lower percent does nothing while the running Enrage has 3 sec or more left, else it replaces it with its own
    // percent and a full duration (wowsims e395134, 7529c80, EV-0304, talents_fury.go enrageStrongerHoldsUntil).
    // Damage you deal to yourself (a Goblin Sapper Charge's hit on you) gives no Enrage, crit or not (wowsims 37d7e38,
    // EV-0345); it still gives rage.
    const crit = outcome === 'crit';
    const enrageChance = crit ? TALENT.enrage.critChance : school === 'physical' ? TALENT.enrage.chance : TALENT.enrage.spellChance;
    if (this.tal.enrage && !periodic && !self && this.rng() < enrageChance) {
      const pct = this.tal.enrage * (crit ? TALENT.enrage.critDmgPerRank : TALENT.enrage.dmgPerRank);
      const running = this.aura('enrage');
      if (!(running && pct < (this.enragePct ?? 0) && running.end - this.t >= TALENT.enrage.strongerHoldsUntil)) {
        this.enragePct = pct;
        this.setAura('enrage', TALENT.enrage.duration);
      }
    }
    if (this.tal.bloodCraze && dmg > this.maxHealth * TALENT.bloodCraze.threshold) {
      const total = this.maxHealth * TALENT.bloodCraze.healPerRank * this.tal.bloodCraze;
      this.setAura('bloodCraze', TALENT.bloodCraze.duration);
      for (let i = 1; i <= 3; i++) this.schedule(this.t + i * 2, () => this.heal(total / 3));
    }
  }

  // ---- rage ------------------------------------------------------------------------------------

  gain(amount, source) { this.addRage(amount, source); }
  spend(amount, by) { this.spendRage(amount, by); }

  // unscaled: rage whose threat skips your threat multiplier (ResourceMetrics.UnscaledThreat).
  addRage(amount, source, unscaled = THREAT.unscaledRage.has(source)) {
    const before = this.rage;
    this.rage = Math.min(this.maxRage, this.rage + amount);
    const gained = this.rage - before;
    const wasted = amount - gained;
    if (this.started && wasted > 1e-9) this.review.rageWasted += wasted;
    const s = this.stats;
    s.rageGain[source] = (s.rageGain[source] || 0) + amount;
    if (wasted > 1e-9) s.rageWaste[source] = (s.rageWaste[source] || 0) + wasted;
    // Rage gained in combat makes threat, split over the living targets, except from swings, hits taken and refunds.
    if (this.started && gained > 0 && !RAGE_NO_THREAT.has(source)) {
      const alive = this.targets.filter((t) => !t.dead);
      const scale = unscaled ? 1 / this.threatMult() : 1; // addThreat applies the multiplier
      for (const t of alive) this.addThreat('rageGain', 'Rage gained', t.i, gained * THREAT.perRage * scale / alive.length);
    }
    this.emit({ type: 'rage', amount, source, total: this.rage });
  }

  spendRage(amount, by = 'other') {
    if (amount <= 0) return;
    this.rage = Math.max(0, this.rage - amount);
    this.stats.rageSpent[by] = (this.stats.rageSpent[by] || 0) + amount;
    this.emit({ type: 'spend', id: by, amount, total: this.rage });
  }

  sampleResource() {
    const r = this.stats.rage;
    if (!r.length || this.t - r[r.length - 1][0] >= 0.25) r.push([this.t, this.rage]);
  }

  // Rage from white hits (sim/core/rage.go), and Unbridled Wrath.
  onWhiteHit(hand, outcome) {
    this.swingRage(hand, outcome);
    this.unbridledWrath();
  }
  // Windfury Totem's strike counts as a main-hand swing (SpellFlagCountsAsSwing, wowsims e99451f, EV-0136): a landed one
  // gives a main-hand swing's rage and rolls Unbridled Wrath, whose row hears melee swings.
  onWindfuryHit(outcome) {
    this.swingRage('mh', outcome);
    this.unbridledWrath();
  }
  unbridledWrath() {
    if (this.tal.unbridledWrath && this.rng() < this.tal.unbridledWrath * TALENT.unbridledWrath.chancePerRank) {
      this.addRage(TALENT.unbridledWrath.rage, 'Unbridled Wrath');
    }
  }
  // A swing's rage, Windfury Totem's strike's too (SpellFlagCountsAsSwing, wowsims 91aeeee / e99451f).
  swingRage(hand, outcome) {
    const w = this.weapon(hand);
    let factor = RAGE.hitFactor;
    let handMult = 1;
    if (hand === 'oh') {
      factor /= 2;
      handMult = 1 + this.tal.dualWieldSpecialization * TALENT.dualWieldSpecialization.ohRagePerRank;
    }
    const swingRage = factor * w.speed * handMult;
    let rage = swingRage * (w.twoHand ? RAGE.twoHandMultiplier : 1);
    if (outcome === 'crit') rage *= 1 + RAGE.critBonus; // the whole swing's rage, two-hand factor included
    this.addRage(rage, hand === 'mh' ? 'Main Hand' : 'Off Hand');
  }

  // ---- the pull, the review --------------------------------------------------------------------

  onStart() {
    if (this.tal.angerManagement) this.every(TALENT.angerManagement.every, () => this.addRage(TALENT.angerManagement.rage, 'Anger Management'));
  }

  onAuraExpired(id) {
    if (id === 'overpowerWindow') this.review.overpowerMissed++;
    if (id === 'revengeWindow') this.review.revengeMissed = (this.review.revengeMissed || 0) + 1;
    if (id === 'lastStand') {
      // The fade takes the health it gave away again, down to 1 at the lowest (sim/core/health.go UpdateMaxHealth,
      // wowsims 9b54021 PR #655, EV-0235).
      this.maxHealth -= this.lastStandHealth || 0;
      if (!this.dead) this.health = Math.max(Math.min(this.health, 1), this.health - (this.lastStandHealth || 0));
    }
  }

  // Time Bloodthirst and Whirlwind sat ready outside the execute phase.
  trackReview(newT) {
    if (newT <= this.t) return;
    const execStart = this.timed && (this.o.execute || 'last20') === 'last20' ? this.o.duration * (1 - EXECUTE_PHASE)
      : this.executePhase() ? this.t : Infinity;
    const end = Math.min(newT, execStart);
    for (const [id, key] of [['bloodthirst', 'btIdle'], ['whirlwind', 'wwIdle']]) {
      if (id === 'bloodthirst' && !this.tal.bloodthirst) continue;
      const readyFrom = Math.max(this.t, this.cds[id] || 0);
      if (readyFrom < end) this.review[key] += end - readyFrom;
    }
    for (const id of RAGE_HUNGRY) this.trackShort(id, end);
  }

  // The stretches a main ability sat off its cooldown without the rage for it, outside the execute phase: the APL
  // suggestions (log-analysis.js) look at what the rage went on just before. stats.short: { id, s, e, rage, cost }.
  trackShort(id, end) {
    const ab = ABILITIES[id];
    const open = this.shortNow[id];
    const usable = (!ab.talent || this.tal[ab.talent]) && (!ab.stances || ab.stances.includes(this.stance));
    const from = Math.max(this.t, this.cds[id] || 0);
    const cost = this.cost(id);
    const short = usable && from < end && this.rage < cost;
    if (short && !open) this.shortNow[id] = { id, s: from, rage: this.rage, cost };
    else if (!short && open) this.closeShort(id);
  }
  closeShort(id) {
    const open = this.shortNow[id];
    delete this.shortNow[id];
    if (this.t > open.s) this.stats.short.push({ ...open, e: this.t });
  }
  end() {
    if (!this.over) for (const id of Object.keys(this.shortNow)) this.closeShort(id);
    super.end();
  }

  // ---- melee procs -----------------------------------------------------------------------------

  beforeProcs(outcome) {
    if (outcome === 'dodge') this.setAura('overpowerWindow', ABILITIES.overpower.window);
  }

  afterProcs(outcome, target, { white = false, windfury = false, hand = 'mh', extra = false, queued = false, source = '', aoe = null, cast = null } = {}) {
    // Unbridled Wrath: its row (12322, proc flags 0x14) hears melee abilities as well as white swings, but of the
    // abilities only Heroic Strike and each target a Cleave hits roll it; Bloodthirst, Whirlwind, Shield Slam, Revenge,
    // Thunder Clap and the rest do not (wowsims 91c37d7, talents_fury.go registerUnbridledWrath ExtraCondition,
    // EV-0148). White swings and Windfury Totem's strike roll it in onWhiteHit and onWindfuryHit.
    if (queued && !white && !windfury && this.landed(outcome)) this.unbridledWrath();
    // Reckless Swings: each white swing that lands uses a charge for its rage (1329555 hears melee swings), Windfury
    // Totem's strike among them (it counts as a main-hand swing, wowsims e99451f, EV-0136). Since push 114115 the row
    // hears melee abilities too, but of those only Heroic Strike and Cleave spend a charge, once a cast on its first
    // landed hit however many targets a Cleave hits; Whirlwind and Bloodthirst spend none (wowsims 20093d4,
    // talents_fury.go registerRecklessSwings, EV-0138).
    const reckless = (white || windfury || (cast && !cast.reckless)) && this.landed(outcome) && this.aura('recklessSwings');
    if (reckless) {
      if (cast) cast.reckless = true;
      this.addRage(ABILITIES.recklessSwings.rage, ABILITIES.recklessSwings.name);
      reckless.stacks--;
      if (reckless.stacks <= 0) this.dropAura('recklessSwings');
    }
    // A Heroic Strike or Cleave uses one Flurry charge a cast whatever its outcome, on its first target's result; one
    // that crits spends it before the crit sets the charges again, so it ends with all of them (wowsims 20093d4 /
    // 913a994, talents_fury.go registerFlurry, EV-0138).
    const flurryForCast = !!cast && !cast.flurry;
    if (cast) cast.flurry = true;
    // Weaponmaster with a sword: a chance on a main-hand hit for an extra attack (talents_arms.go registerWeaponmaster,
    // 4f4cb43 / 9ae68f6 / 114a075, measured in game). The talent 1290261 states only the chance; the sword proc 12281
    // states the rest, with a 200 ms ICD from a proc (wowsims d2952d9 / 357d7bf, EV-0272): every landed Whirlwind
    // strike rolls it (EV-0054) and Execute's cast attack and its hit both do, and the ICD keeps a cast to one extra
    // attack. Cleave rolls it once a cast, on its first landed hit; Sweeping Strikes' hits never roll it (they never
    // reach here); Windfury Totem's strike rolls it as a white swing does (wowsims 0e8c4a7: 8 of 198 clean strikes,
    // 4.0%); the swing it grants itself does not, while swings other procs grant (Hand of Justice) do. The extra
    // attack is lost if its target died before it swings.
    if (hand === 'mh' && this.landed(outcome) && this.tal.weaponmaster && this.c.mh.type === WEAPON.sword &&
      source !== 'Weaponmaster' && !(queued && extra) && !(aoe && aoe.rolled) && (this.wmReady || 0) <= this.t) {
      if (aoe) aoe.rolled = true;
      if (this.rng() < this.tal.weaponmaster * TALENT.weaponmaster.extraAttackPerRank) {
        this.wmReady = this.t + TALENT.weaponmaster.icd;
        const by = this.cause;
        this.schedule(this.t, () => this.because(by, () => {
          if (!target.dead) this.mainHandAttack({ extra: true, source: 'Weaponmaster' });
        }));
      }
    }
    if (outcome === 'crit') {
      // Whirlwind's off-hand strike starts Flurry on a crit like any melee hit, and uses no charge (wowsims
      // talents_fury.go registerFlurry, 9f7a8ce, measured in game).
      if (this.tal.flurry) this.setAura('flurry', TALENT.flurry.duration, TALENT.flurry.charges);
      if (this.tal.deepWounds) this.applyDeepWounds(target, hand);
      return;
    }
    // Every white swing uses a Flurry charge whatever its outcome; Windfury Totem's strike uses none, though its crit
    // starts or refreshes Flurry (wowsims 20093d4, EV-0138); a Heroic Strike or Cleave one a cast, above.
    const fl = this.aura('flurry');
    if (fl && (white || flurryForCast)) {
      fl.stacks--;
      if (fl.stacks <= 0) this.dropAura('flurry');
    }
  }

  // Bloodthrill: main-hand swings (white or Heroic Strike / Cleave) open the Overpower window while your Rend bleeds.
  onSwing(outcome, target) {
    const own = this.own(target);
    if (!this.tal.bloodthrill || !this.landed(outcome) || !(own.rend && own.rendEnd > this.t)) return;
    if (this.rng() < this.tal.bloodthrill * TALENT.bloodthrill.chancePerRank) this.setAura('overpowerWindow', ABILITIES.overpower.window);
  }

  // Sweeping Strikes: a melee hit also hits another nearby enemy for the same damage before armor, using a
  // charge; an Execute brings a normalized main-hand hit instead when the second target is above 20% health, and the
  // copy when it is at or below 20%: the second target's health decides (talents_arms.go, EV-0213, wowsims 552d990).
  // The copied hit (12723) has no DefenseType, so no weapon proc (a weapon's chance on hit, an enchant's, an oil's)
  // hears it, while equip procs do; the normalized hit (26654) is a main-hand weapon hit, which the main hand's
  // procs hear (wowsims f0fb975 / 52f8552). The copy takes the hit's damage with your damage bonuses already in it,
  // and they apply to it again, except Two-Handed Weapon Specialization, which needs a weapon the copy lacks and so
  // counts once (talents_arms.go registerSweepingStrikes, EV-0182, wowsims 83185ed / 1cbe25b). The copy keeps the share
  // of the first target's level (LEVEL_DAMAGE_MULT, wowsims 79d14a5); the normalized hit does not. The second target's
  // percent damage taken applies to the copy and its flat physical damage taken adds nothing (SpellFlagIgnoreTarget-
  // FlatPhysical): no target here carries a percent of its own, so only the level factor moves a number.
  afterDeal(key, preArmor, from) {
    const a = this.aura('sweepingStrikes');
    if (!a || NO_SWEEP.has(key) || key.startsWith('proc')) return;
    const other = this.targets.find((t) => t.i !== from.i && !t.dead && this.geo.dist[t.i] <= RANGE.whirlwind);
    if (!other) return;
    a.stacks--;
    if (a.stacks <= 0) this.dropAura('sweepingStrikes');
    const normalized = key === 'execute' && !this.executePhase(0, other.i);
    const twoHandSpec = this.c.mh.twoHand ? 1 + this.tal.twohandedWeaponSpecialization * TALENT.twohandedWeaponSpecialization.dmgPerRank : 1;
    const raw = normalized ? this.weaponDamage('mh', true) * this.damageMult() : preArmor * this.damageMult() / twoHandSpec;
    if (normalized) this.normalizedSweep(raw, other);
    else this.record('sweepingStrikes', 'Sweeping Strikes', raw * LEVEL_DAMAGE_MULT * this.armorMult(other), 'hit', other.i);
    this.rollProcs('mh', false, other, !normalized);
    // The copied hit 12723 has no defense type, so it is no melee attack and never rolls Windfury Totem (0 of 490 in
    // logs); the normalized hit 26654 rolls it (wowsims 0e8c4a7 / 6f86c3c, core/buffs/drivers.go).
    if (normalized) this.maybeWindfury();
  }

  // Whirlwind's own Sweeping Strikes strike: one a cast, for one charge, on its first landed main-hand hit, a
  // normalized main-hand hit on another target, against two targets or more. Thunder Clap, a magic hit, brings
  // none (sim/warrior/warrior.go CastNormalizedSweepingStrikesAttack, wowsims a36361c).
  whirlwindSweep(from) {
    const a = this.aura('sweepingStrikes');
    if (!a) return;
    const other = this.targets.find((t) => t.i !== from.i && !t.dead && this.geo.dist[t.i] <= RANGE.whirlwind);
    if (!other) return;
    a.stacks--;
    if (a.stacks <= 0) this.dropAura('sweepingStrikes');
    this.normalizedSweep(this.weaponDamage('mh', true) * this.damageMult(), other);
    this.rollProcs('mh', false, other); // 26654, a main-hand weapon hit
    this.maybeWindfury(); // Not a Proc: it rolls Windfury Totem (wowsims 8f415b4; 63 of 119 Whirlwinds in logs, 0e8c4a7)
  }

  // The normalized strike 26654 (Whirlwind's, and an Execute's on a second target above 20%) is never missed, dodged or parried and rolls
  // a crit of its own, whatever the hit that brought it rolled (wowsims 9aa88bd, EV-0213; OutcomeMeleeSpecialCritOnly).
  // Its class mask is not Impale's, so a crit deals double. The crit starts Deep Wounds (main hand) but never Flurry
  // (wowsims 8e11d14, talents_fury.go registerFlurry, an owner ruling: no log shows it).
  normalizedSweep(raw, other) {
    const crit = this.rng() < Math.max(0, this.critPctOn(other) / 100 - this.tables.mh.critSuppression);
    this.record('sweepingStrikes', 'Sweeping Strikes', raw * this.armorMult(other) * (crit ? this.critMultiplier(false) : 1), crit ? 'crit' : 'hit', other.i);
    if (crit && this.tal.deepWounds) this.applyDeepWounds(other, 'mh');
  }

  // Deep Wounds as wowsims Forever has it (talents_arms.go registerDeepWounds): every physical crit adds a share
  // of the critting hand's average weapon damage, without attack power, to the bleed: an off-hand crit (an off-hand
  // swing, Whirlwind's off-hand strike) takes the off hand's average without the off-hand penalty, every other crit
  // the main hand's; your damage bonuses (Death Wish, Enrage) never scale it (wowsims 8315887 / 3af55b0, EV-0139: a
  // log's ticks run 17 and 15 against the two weapons' averages of 17.2 and 15.7). A crit on the magic hit table
  // (Thunder Clap) starts none (79411cf); ours never crits. While it is up, the damage still to tick is added in and
  // the sum is spread over a full set of ticks; the ticks keep the first application's timer.
  applyDeepWounds(target, hand = 'mh') {
    const w = hand === 'oh' && this.c.oh ? this.c.oh : this.c.mh;
    const avg = (w.min + w.max) / 2;
    const { duration, tick } = TALENT.deepWounds;
    const ticks = duration / tick;
    const added = avg * this.tal.deepWounds * TALENT.deepWounds.sharePerRank;
    const own = this.own(target); // your bleed; another warrior's Deep Wounds on the target is theirs
    const dw = own.dw;
    if (dw && dw.ticksLeft > 0) {
      dw.perTick = (dw.perTick * dw.ticksLeft + added) / ticks;
      dw.ticksLeft = ticks;
      return;
    }
    const bleed = { perTick: added / ticks, ticksLeft: ticks };
    own.dw = bleed;
    const tickOnce = () => {
      if (own.dw !== bleed || bleed.ticksLeft <= 0) return;
      bleed.ticksLeft--;
      this.record('deepWounds', 'Deep Wounds', bleed.perTick, 'hit', target.i);
      if (bleed.ticksLeft > 0) this.schedule(this.t + tick, tickOnce);
    };
    this.schedule(this.t + tick, tickOnce);
  }

  // Rend as wowsims Forever has it (rend.go, checked against its combat log): each tick is 21 + 2% of your attack
  // power at that tick, with Improved Rend and your damage bonuses; a tick takes no flat physical damage taken
  // (Gift of Arthas) or done (wowsims 5d26e39 spell_result.go, EV-0154).
  // Ticks can crit like abilities (x2.2 with Impale); a crit tick does not trigger Deep Wounds (its log shows none).
  applyRend(target) {
    const ab = ABILITIES.rend;
    const bonus = 1 + (TALENT.improvedRend.bonus[this.tal.improvedRend] || 0);
    const id = Symbol('rend');
    const own = this.own(target); // your Rend; each warrior's Rend on a target is their own
    own.rend = id;
    own.rendEnd = this.t + ab.duration;
    for (let i = 1; i <= ab.duration / ab.tick; i++) {
      this.schedule(this.t + i * ab.tick, () => {
        if (own.rend !== id) return;
        let dmg = (ab.tickBase + ab.tickApCoef * this.ap()) * bonus * this.damageMult();
        const crit = this.rng() < Math.max(0, this.critPctOn(target) / 100 - this.tables.mh.critSuppression);
        if (crit) dmg *= this.critMultiplier(true);
        this.record('rend', 'Rend', dmg, crit ? 'crit' : 'hit', target.i);
      });
    }
  }

  // ---- abilities: rules ------------------------------------------------------------------------

  cost(id) {
    const ab = ABILITIES[id];
    let cost = ab.cost;
    if (id === 'heroicStrike') cost -= this.tal.improvedHeroicStrike * TALENT.improvedHeroicStrike.costPerRank;
    if (id === 'execute') cost -= TALENT.improvedExecute.costReduction[this.tal.improvedExecute] || 0;
    if (id === 'thunderClap') cost -= this.tal.improvedThunderClap * TALENT.improvedThunderClap.costPerRank;
    if (id === 'sunderArmor') cost -= this.tal.improvedSunderArmor * TALENT.improvedSunderArmor.costPerRank;
    if (FOCUSED_RAGE.has(id)) cost -= this.tal.focusedRage * TALENT.focusedRage.costPerRank;
    if (ab.shout) cost *= 1 - this.tal.boomingVoice * TALENT.boomingVoice.shoutCostPerRank;
    const r = this.racialActive();
    if (r && r.costPct && r.abilities.includes(id)) cost *= 1 + r.costPct / 100;
    return Math.max(0, cost);
  }

  // Why the ability cannot be used right now, or null if it can.
  blocker(id) {
    const ab = ABILITIES[id];
    if (!ab) return 'Unknown ability';
    if (this.over) return 'The fight is over';
    if (ab.talent && !this.tal[ab.talent]) return `${ab.name} is not talented`;
    if (id === 'recklessSwings' && this.health <= this.c.baseHealth * ab.healthCost) return 'Not enough health';
    if (ab.item) {
      const use = this.c.uses[ab.item];
      if (!use) return `No ${ab.name.toLowerCase()} with a use effect`;
      if (use.oncePerFight && this.used[id]) return 'Only one potion per fight';
    }
    if (ab.racial && !this.racial.active) return 'Your race has no offensive racial';
    if (ab.ranged) { const why = this.rangedBlocker(id); if (why) return why; }
    if (ab.shield && !this.c.shield) return 'Requires a shield';
    if (ab.stance && this.stance === ab.stance) return `Already in ${STANCES[ab.stance].name}`;
    if (ab.stances && !ab.stances.includes(this.stance)) return `Must be in ${ab.stances.map((s) => STANCES[s].name).join(' or ')}`;
    if (id === 'charge' || id === 'intercept') {
      if (id === 'charge' && this.started) return "Can't do that while in combat";
      const d = this.geo.dist[this.primary];
      if (d < ab.minRange) return 'Target is too close';
      if (d > ab.maxRange) return 'Out of range';
    }
    if (MELEE_ABILITIES.has(id)) {
      if (!this.inMelee()) return 'Out of range';
      if (!this.geo.facing) return 'You are facing the wrong way!';
    }
    if (id === 'execute' && !this.executePhase()) return "Target's health is above 20%";
    if (id === 'overpower' && !this.aura('overpowerWindow')) return 'Overpower needs a dodge first';
    if (id === 'revenge' && !this.aura('revengeWindow')) return 'Revenge needs a block, dodge or parry first';
    if (this.casting) return 'Ability is not ready yet'; // nothing else while a cast runs (it can be queued)
    if (this.cdLeft(id) > 0) return 'Ability is not ready yet';
    if (ab.gcd && this.gcdLeft() > 0) return 'Ability is not ready yet';
    if (this.rage < this.cost(id)) return 'Not enough rage';
    return null;
  }

  // Why the ability would fail even after switching to a stance it can be used in (what a
  // stance-dance macro checks before it swaps), or null. A wait inside the spell queue window is fine.
  wouldFail(id) {
    const ab = ABILITIES[id];
    if (!ab) return null;
    const stance = this.stance;
    if (ab.stances && !ab.stances.includes(stance)) this.stance = ab.stances[0];
    let reason = this.blocker(id);
    this.stance = stance;
    if (reason === 'Ability is not ready yet' && this.readyIn(id) <= this.o.queueWindow) reason = null;
    return reason;
  }

  // ---- input -----------------------------------------------------------------------------------

  // Called when the player presses an ability. Out of combat a stance change keeps you out of combat,
  // Charge and any other ability that can be used start the fight. Returns { ok, reason, queued }.
  press(id) {
    const ab = ABILITIES[id];
    if (!ab) return { ok: false, reason: 'Unknown ability' };

    if (!this.started) {
      if (this.over) return { ok: false, reason: 'The fight is over' };
      const reason = ab.queue ? (this.canMelee() ? null : this.inMelee() ? 'You are facing the wrong way!' : 'Out of range') : this.blocker(id);
      if (reason) return { ok: false, reason };
      if (ab.stance) { this.changeStance(ab.stance); return { ok: true }; }
      // Pre-pull: Bloodrage, Berserker Rage, Battle Shout and Reckless Swings before the pull, as the wowsims APLs do.
      if (PREPULL.has(id)) { this.cast(id); return { ok: true }; }
      this.start();
      if (id === 'charge') { this.cast(id); return { ok: true }; } // Charge is what pulls
    }

    if (ab.queue) {
      if (this.over) return { ok: false, reason: 'The fight is over' };
      if (this.rage < this.cost(id)) return { ok: false, reason: 'Not enough rage' };
      this.queued = id;
      this.emit({ type: 'queue', id });
      return { ok: true };
    }

    const reason = this.blocker(id);
    if (!reason) { this.cast(id); return { ok: true }; }

    // Spell queue window: a press shortly before the GCD, cooldown or cast ends fires when it ends.
    const wait = this.readyIn(id);
    if (reason === 'Ability is not ready yet' && wait <= this.o.queueWindow) {
      this.pending = { id, at: this.t + wait };
      return { ok: true, queued: true };
    }
    return { ok: false, reason };
  }

  cancelQueue() {
    if (this.queued) { this.queued = null; this.emit({ type: 'queue', id: null }); }
  }

  // A queued Heroic Strike / Cleave takes the main-hand swing when there is rage for it.
  replaceSwing(extra) {
    if (!this.queued) return false;
    const id = this.queued;
    this.queued = null;
    const cost = this.cost(id);
    this.emit({ type: 'queue', id: null });
    if (this.rage < cost) return false;
    this.review.hsQueued++;
    this.because(id, () => this.queuedAttack(id, cost, extra));
    return true;
  }

  // Heroic Strike / Cleave replacing a main-hand swing.
  queuedAttack(id, cost, extra) {
    const ab = ABILITIES[id];
    this.spendRage(cost, id);
    this.stats.casts.push({ t: this.t, id });
    const targets = [this.target, ...(id === 'cleave' ? this.others(this.meleeReach()).slice(0, ab.maxTargets - 1) : [])];
    let firstLanded = false;
    const aoe = id === 'cleave' ? { rolled: false } : null; // Weaponmaster rolls once a Cleave
    const cast = { flurry: false, reckless: false }; // Flurry and Reckless Swings charges, one each a cast
    targets.forEach((target, i) => {
      const outcome = this.rollYellow('mh', target);
      if (i === 0) firstLanded = this.landed(outcome);
      const raw = this.landed(outcome) ? this.weaponDamage('mh', false) + ab.bonus : 0;
      this.deal(id, ab.name, raw, outcome, target, { yellow: true });
      this.afterMelee(outcome, target, { extra, queued: true, aoe, cast });
      if (i === 0) this.onSwing(outcome, target);
      // Each target's landed hit rolls Windfury Totem (one roll a result, wowsims 8f415b4), in place of an extra attack
      // too (another proc's): the 100 ms cooldown stops only the Windfury strike's own.
      if (this.landed(outcome)) this.maybeWindfury();
    });
    if (!firstLanded) this.addRage(cost * REFUND_ON_MISS, 'refund');
  }

  // ---- abilities: what they do -------------------------------------------------------------------

  cast(id) {
    const ab = ABILITIES[id];
    const cost = this.cost(id);
    if (ab.gcd && this.started) this.gcdEnd = this.t + this.gcdFor(id); // a pre-pull GCD is over by the pull
    if (ab.cd && !ab.castTime) this.cds[id] = this.t + this.cooldownFor(id);
    if (!ab.castTime) this.spendRage(cost, id);
    this.stats.casts.push({ t: this.t, id });
    this.emit({ type: 'cast', id });
    const target = this.target;

    if (ab.item) { this.useItem(id); return; }
    if (ab.stance) { this.changeStance(ab.stance); return; }
    if (ab.ranged) this.startRangedTimer();
    if (ab.castTime) { this.beginCast(id); return; } // Slam and the shots land when their cast ends (completeCast)
    if (ab.ranged) { this.rangedShot(id); return; } // Throw

    switch (id) {
      case 'mortalStrike': {
        this.strike(id, ab.name, () => (this.weaponDamage('mh', true) + ab.bonus) * ab.weaponPct, { refund: cost });
        break;
      }
      case 'spearingStrike': {
        // Its 15 rage comes with the cast, before the strike rolls: a miss or dodge still gives it (wowsims 9043860, EV-0305).
        this.addRage(ab.rage, ab.name);
        const more = ['giant', 'dragonkin'].includes(this.o.creature) ? ab.giantDragonkinMult : 1;
        this.strike(id, ab.name, () => ab.weaponShare * this.weaponDamage('mh', true) * more);
        break;
      }
      case 'sweepingStrikes': {
        this.setAura('sweepingStrikes', ab.duration, ab.charges);
        break;
      }
      case 'bloodthirst': {
        this.strike(id, ab.name, () => this.ap() * ab.apCoef + ab.base, { refund: cost });
        break;
      }
      case 'whirlwind': {
        // Hits everything within 8 yards, facing does not matter.
        const inReach = this.targets.filter((t) => !t.dead && this.geo.dist[t.i] <= RANGE.whirlwind).slice(0, ab.maxTargets);
        const closest = inReach.reduce((a, t) => (!a || this.geo.dist[t.i] < this.geo.dist[a.i] ? t : a), null);
        let mhLanded = false;
        for (const t of inReach) {
          const more = t === closest ? 1 + this.tal.improvedWhirlwind * TALENT.improvedWhirlwind.closestPerRank : 1;
          const outcome = this.rollYellow('mh', t);
          this.deal(id, ab.name, this.landed(outcome) ? this.weaponDamage('mh', true) * more : 0, outcome, t, { yellow: true });
          this.afterMelee(outcome, t, {}); // each strike rolls Weaponmaster; its ICD allows one extra attack
          if (this.landed(outcome)) this.maybeWindfury(); // each main-hand hit rolls Windfury Totem (wowsims 8f415b4)
          if (!mhLanded && this.landed(outcome)) this.whirlwindSweep(t);
          mhLanded = mhLanded || this.landed(outcome);
          if (this.dual) { // both weapons, with no talent (1680, sim/warrior/whirlwind.go)
            const oh = this.rollYellow('oh', t);
            this.deal('whirlwindOh', 'Whirlwind (Off Hand)', this.landed(oh) ? this.weaponDamage('oh', true) * more : 0, oh, t, { yellow: true, hand: 'oh' });
            this.afterMelee(oh, t, { hand: 'oh' });
          }
        }
        break;
      }
      case 'execute': {
        // A miss, dodge or parry costs the base rage alone: the extra rage stays and none of the base cost comes
        // back; a landed one spends all of it (sim/warrior/execute.go, wowsims 7025f28). The cast first makes an attack
        // of its own that always lands and deals nothing: it rolls Windfury Totem and Weaponmaster (Sword) on every
        // Execute, never opens Overpower, and its row suppresses weapon procs, so no item proc or Sweeping Strikes
        // hears it (wowsims e75d397, EV-0272 / EV-0002). The damage then rolls the table again, and a landed one rolls
        // the totem and Weaponmaster as well. The strike's rage comes before the extra rage is counted.
        this.maybeWindfury();
        this.afterProcs('hit', target, {});
        const extra = Math.min(this.rage, this.maxRage - cost);
        this.strike(id, ab.name, () => { this.spendRage(extra, id); return ab.base + ab.perRage * extra; });
        break;
      }
      case 'hamstring': {
        this.strike(id, ab.name, () => ab.base, { refund: cost });
        break;
      }
      case 'overpower': {
        this.dropAura('overpowerWindow');
        this.strike(id, ab.name, () => this.weaponDamage('mh', true) + ab.bonus,
          { bonusCrit: this.tal.improvedOverpower * TALENT.improvedOverpower.critPerRank, refund: cost });
        break;
      }
      case 'rend': {
        const outcome = this.rollYellow('mh', target);
        if (this.landed(outcome)) { this.applyRend(target); this.maybeWindfury(); } // the application rolls Windfury Totem (wowsims 10df551)
        else { this.record(id, ab.name, 0, outcome, target.i); this.addRage(cost * REFUND_ON_MISS, 'refund'); }
        if (outcome === 'dodge') this.setAura('overpowerWindow', ABILITIES.overpower.window);
        break;
      }
      case 'sunderArmor': {
        const outcome = this.rollYellow('mh', target);
        if (this.landed(outcome)) {
          // On the shared target: everyone's armor goes down. Under Expose Armor no stack lands, but the cast still
          // takes its rage and causes its threat (wowsims 9f56a4d sunder_armor.go, R-0062).
          this.enc.addSunder(target, this.t);
          this.addThreat(id, ab.name, target.i, THREAT.sunderArmor.flat + THREAT.sunderArmor.apCoef * this.ap());
          this.maybeWindfury(); // a landed Sunder rolls Windfury Totem (wowsims 10df551)
        } else {
          this.record(id, ab.name, 0, outcome, target.i);
          this.addRage(cost * REFUND_ON_MISS, 'refund');
        }
        if (outcome === 'dodge') this.setAura('overpowerWindow', ABILITIES.overpower.window);
        this.emit({ type: 'sunder', outcome, stacks: target.sunder });
        break;
      }
      case 'charge': {
        this.addRage(ab.rage + ab.ragePerTalentRank * this.tal.improvedCharge, ab.name);
        this.emit({ type: 'charge', target: this.primary });
        break;
      }
      case 'intercept': {
        // Intercept Stun: a little physical damage that cannot be dodged. Raid bosses are immune to the stun.
        this.deal(id, ab.name, ab.damage, 'hit', target);
        this.emit({ type: 'charge', target: this.primary });
        break;
      }
      case 'bloodrage': {
        const more = 1 + this.tal.improvedBloodrage * TALENT.improvedBloodrage.ragePerRank;
        // The instant rage's threat skips the stance, its ticks take it (sim/warrior/bloodrage.go, wowsims 1210a1a).
        this.addRage(ab.instantRage * more, ab.name, true);
        this.setAura('bloodrage', ab.duration);
        for (let i = 1; i <= ab.ticks; i++) this.schedule(this.t + i, () => this.addRage(ab.tickRage * more, ab.name));
        break;
      }
      // Protection.
      case 'shieldSlam': {
        // Its row requires the shield: no weapon proc hears it (wowsims 87a3086), nor Windfury Totem (wowsims 36c70c7).
        this.strike(id, ab.name, () => physicalRoll(ab, this.rng()) + 2 * this.blockValue(), { refund: cost, noWeaponProcs: true, withShield: true });
        break;
      }
      case 'revenge': {
        this.dropAura('revengeWindow');
        const more = 1 + this.tal.improvedRevenge * TALENT.improvedRevenge.dmgPerRank;
        this.strike(id, ab.name, () => (physicalRoll(ab, this.rng()) + ab.apCoef * this.ap()) * more, { refund: cost });
        break;
      }
      case 'shieldBlock': {
        this.setAura('shieldBlock', ab.duration, ab.charges);
        break;
      }
      case 'thunderClap': {
        // Up to 4 enemies within 8 yards; it cannot be dodged, parried or blocked, and warriors have no spell crit.
        const inReach = this.targets.filter((t) => !t.dead && this.geo.dist[t.i] <= RANGE.whirlwind).slice(0, ab.maxTargets);
        for (const t of inReach) {
          if (!this.spellLands()) { this.record(id, ab.name, 0, 'miss', t.i); continue; }
          this.enc.addThunderClap(t, this.t, ab.duration, ab.slow);
          this.emit({ type: 'thunderClap', target: t.i, duration: ab.duration, slow: ab.slow });
          this.deal(id, ab.name, ab.base + ab.apCoef * this.ap(), 'hit', t);
        }
        break;
      }
      case 'demoralizingShout': {
        for (const t of this.targets) {
          if (t.dead || this.geo.dist[t.i] > 10) continue;
          if (!this.spellLands()) { this.record(id, ab.name, 0, 'miss', t.i); continue; }
          this.enc.addDemoShout(t, this.t, ab.duration, ab.apReduction);
          this.emit({ type: 'demoShout', target: t.i, duration: ab.duration, amount: ab.apReduction });
          this.addThreat(id, ab.name, t.i, THREAT.demoralizingShout.flat);
        }
        break;
      }
      case 'lastStand': {
        this.lastStandHealth = this.maxHealth * TALENT.lastStand.healthPct;
        this.maxHealth += this.lastStandHealth;
        this.health += this.lastStandHealth;
        this.setAura('lastStand', ab.duration);
        break;
      }
      case 'shieldWall': {
        this.setAura('shieldWall', ab.duration);
        break;
      }
      case 'taunt': {
        this.taunt(this.primary);
        this.setAura('taunt', ab.duration);
        this.emit({ type: 'taunt', target: this.primary });
        break;
      }
      case 'concussionBlow': {
        // Raid bosses are immune to the stun: it only has to land.
        const outcome = this.rollYellow('mh', target);
        this.record(id, ab.name, 0, outcome, target.i);
        if (!this.landed(outcome)) this.addRage(cost * REFUND_ON_MISS, 'refund');
        else this.maybeWindfury();
        break;
      }
      case 'shieldBash': {
        this.strike(id, ab.name, () => ab.damage, { refund: cost, noWeaponProcs: true, withShield: true }); // as Shield Slam (wowsims 87a3086, 36c70c7)
        break;
      }
      case 'berserkerRage': {
        this.setAura('berserkerRage', ab.duration);
        const rage = this.tal.improvedBerserkerRage * TALENT.improvedBerserkerRage.ragePerRank;
        if (rage) this.addRage(rage, ab.name);
        break;
      }
      case 'racial': {
        const r = this.racial.active;
        this.cds.racial = this.t + r.cd;
        this.setAura('racial', r.duration, 0, { name: r.name, icon: r.icon });
        break;
      }
      case 'recklessSwings': {
        this.health -= this.c.baseHealth * ab.healthCost;
        this.setAura(id, ab.duration, ab.charges);
        break;
      }
      case 'deathWish':
      case 'recklessness':
      case 'battleShout':
        this.setAura(id, ab.duration);
        break;
    }
  }

  // Stance change: off the global cooldown, shared 1 s cooldown, rage above Tactical Mastery is lost.
  changeStance(stance) {
    const tm = TALENT.tacticalMastery;
    const keep = tm.base + tm.perRank * this.tal.improvedTacticalMastery;
    if (this.rage > keep) {
      // Rage lost in the fight (the results' Rage wasted table); a swap before the pull costs nothing that counts.
      if (this.started) {
        this.review.stanceRageLost += this.rage - keep;
        this.review.stanceSwapsLost++;
      }
      this.rage = keep;
    }
    this.cds.stance = this.t + ABILITIES[stance + 'Stance'].stanceCd;
    this.stance = stance;
    this.emit({ type: 'stance', stance });
  }
}
