// The rogue on top of the core unit (engine/unit.js): energy, combo points, stealth, poisons, the rogue's abilities
// and talents. Formulas follow wowsims/forever sim/rogue/*.go and sim/core/energy.go.
import {
  ABILITIES, AGGRESSION, AURAS, BUILDERS, COLD_BLOODED, DEADLY_TICKS, ENERGY, EUREKA_ABILITIES, FINISHERS, GRIMSTITCH, INSTANT_BASE, LETHALITY,
  MAX_COMBO_POINTS, OPPORTUNITY, POISED, POISON_ITEMS, POISONS, REFUND_ON_MISS, ROGUE_GCD, TALENT, THREAT_MULT, VENOM, parseTalents,
} from '../../data/rogue.js';
import { RANGE } from '../../data/warrior.js';
import { Unit } from '../../engine/unit.js';
import { LEVEL_DAMAGE_MULT } from '../../engine/target.js';
import { DB } from '../../data/db.js';

const WEAPON = { axe: 1, dagger: 2, fist: 3, mace: 4, sword: 9 }; // wowsims WeaponType
// Usable before the pull without starting the fight (the wowsims APL's pre-pull: Blade Flurry and Premeditation at
// -2 s, Stealth at -1 s).
const PREPULL = new Set(['stealth', 'premeditation', 'bladeFlurry', 'coldBlood']);
const SPELL_MISS = 0.17; // poisons against a level 63 boss (sim/core/target.go spellMissChance)
const SPELL_CRIT_MULT = 1.5;

export class RogueFight extends Unit {
  static ABILITIES = ABILITIES;
  static AURA_NAMES = Object.fromEntries(Object.entries(AURAS).map(([id, a]) => [id, a.name]));
  // Cooldown On Event (wowsims 7f061eb, EV-0346): Cold Blood 14177 and Stealth 1787 (sim/rogue/talents_assassination.go,
  // stealth.go) start their cooldown when the buff ends.
  // Vanish's Stealth too, as wowsims' Vanish activates the Stealth aura.
  static COOLDOWN_ON_EVENT = { coldBlood: 'coldBlood', stealth: 'stealth' };

  constructor(sheet, opts, rng = Math.random, encounter = null) {
    super(sheet, opts, rng, encounter);
    this.tal = parseTalents(sheet.talents);
    // Gnome Eureka! reaches the rogue's own abilities.
    const r = this.racial.active;
    if (r && r.abilities) this.racial = { ...this.racial, active: { ...r, spellId: 1259812, abilities: EUREKA_ABILITIES } };
    this.grimstitch5 = ((sheet.sets || {})[GRIMSTITCH.set] || 0) >= GRIMSTITCH.pieces; // Tier 1 5 pieces (1301708)
    this.maxEnergy = ENERGY.max + (TALENT.vigor.energy[this.tal.vigor] || 0);
    this.energyNow = this.maxEnergy; // energy at energyAt: it regenerates continuously (energy.go ticks every 100 ms)
    this.energyAt = 0;
    this.cp = 0;
    this.queued = null;
    this.icd = {};
    this.applyPoisons(sheet.poisons);
    this.setAura('poised', Infinity); // Poised: full energy out of combat at the pull (poised.go)
    Object.assign(this.review, { energyWasted: 0, cpWasted: 0, sndDown: 0 });
    Object.assign(this.stats, { rage: [], rageGain: {}, rageWaste: {}, rageSpent: {} }); // the resource (energy) for the results
  }

  // Which poison each hand carries, and their ranks.
  applyPoisons(p) {
    p = p || {};
    this.poison = { mh: POISON_ITEMS[p.mh] || null, oh: POISON_ITEMS[p.oh] || null };
    const deadlyItem = [p.mh, p.oh].find((id) => POISON_ITEMS[id] === 'deadly');
    const instantItem = [p.mh, p.oh].find((id) => POISON_ITEMS[id] === 'instant');
    this.deadlyTick = DEADLY_TICKS[deadlyItem] || POISONS.deadly.tick;
    this.instantBase = INSTANT_BASE[instantItem] || POISONS.instant.base;
  }
  onItemSwap(delta, to) { this.applyPoisons(to.poisons); }

  // The results and HUD read the class's resource through these.
  get resourceName() { return 'Energy'; }
  get power() { return this.energy; }
  get maxPower() { return this.maxEnergy; }
  get rage() { return this.energy; }   // the generic views (APL helper, results) read "rage" as the resource
  set rage(v) { this.energy = v; }
  get maxRage() { return this.maxEnergy; }

  // ---- energy -----------------------------------------------------------------------------------

  regenRate() { return ENERGY.regen * (this.aura('adrenalineRush') ? 2 : 1); }

  // Brings the energy up to now; energy past the cap is lost (counted from the pull).
  syncEnergy() {
    const dt = this.t - this.energyAt;
    if (dt <= 0) return;
    const gained = this.regenRate() * dt;
    const room = this.maxEnergy - this.energyNow;
    if (gained > room) {
      if (this.started) {
        this.review.energyWasted += gained - room;
        this.stats.rageWaste.Regeneration = (this.stats.rageWaste.Regeneration || 0) + gained - room;
      }
      this.energyNow = this.maxEnergy;
    } else this.energyNow += gained;
    if (this.started) this.stats.rageGain.Regeneration = (this.stats.rageGain.Regeneration || 0) + gained;
    this.energyAt = this.t;
  }

  get energy() { this.syncEnergy(); return this.energyNow; }
  set energy(v) { this.syncEnergy(); this.energyNow = Math.max(0, Math.min(this.maxEnergy, v)); }

  // Seconds until the energy reaches `need` at the current regeneration.
  energyIn(need) { return Math.max(0, (need - this.energy) / this.regenRate()); }

  gain(amount, source) { this.addEnergy(amount, source); }
  spend(amount, by) { this.spendEnergy(amount, by); }
  energize(misc, amount, source) { if (misc === 3) this.addEnergy(amount, source); }

  addEnergy(amount, source) {
    const before = this.energy;
    this.energy = before + amount;
    const wasted = amount - (this.energyNow - before);
    const s = this.stats;
    s.rageGain[source] = (s.rageGain[source] || 0) + amount;
    if (wasted > 1e-9) {
      s.rageWaste[source] = (s.rageWaste[source] || 0) + wasted;
      if (this.started) this.review.energyWasted += wasted;
    }
    this.emit({ type: 'rage', resource: 'energy', amount, source, total: this.energyNow });
  }

  spendEnergy(amount, by = 'other') {
    if (amount <= 0) return;
    this.energy -= amount;
    this.stats.rageSpent[by] = (this.stats.rageSpent[by] || 0) + amount;
    this.emit({ type: 'spend', resource: 'energy', id: by, amount, total: this.energyNow });
  }

  sampleResource() {
    const r = this.stats.rage;
    if (!r.length || this.t - r[r.length - 1][0] >= 0.25) r.push([this.t, this.energy]);
  }

  // Adrenaline Rush changes the regeneration: the energy up to its start or end is counted at the old rate.
  setAura(id, ...args) { if (id === 'adrenalineRush') this.syncEnergy(); super.setAura(id, ...args); }
  expire(id, end) { if (id === 'adrenalineRush') this.syncEnergy(); super.expire(id, end); }

  // ---- combo points -------------------------------------------------------------------------------

  addCombo(n, source) {
    const room = MAX_COMBO_POINTS - this.cp;
    if (n > room && this.started) this.review.cpWasted += n - room;
    this.cp = Math.min(MAX_COMBO_POINTS, this.cp + n);
    this.emit({ type: 'combo', amount: n, source, total: this.cp });
  }

  // A finisher spent its points: Relentless Strikes and Ruthlessness (rogue.go ApplyFinisher).
  applyFinisher(points) {
    this.cp = 0;
    if (this.tal.relentlessStrikes && this.rng() < TALENT.relentlessStrikes.chancePerPoint[this.tal.relentlessStrikes] * points) {
      this.addEnergy(TALENT.relentlessStrikes.energy, 'Relentless Strikes');
    }
    if (this.tal.ruthlessness && this.rng() < TALENT.ruthlessness.chance[this.tal.ruthlessness]) this.addCombo(1, 'Ruthlessness');
    this.emit({ type: 'combo', amount: -points, source: 'finisher', total: this.cp });
  }

  // ---- stats (core hooks) --------------------------------------------------------------------------

  gcdFor() { return ROGUE_GCD; }
  addCritBonus(crit) { return crit + (TALENT.malice.crit[this.tal.malice] || 0); }
  addHitBonus(hand, hit) { return hit + (TALENT.precision.hit[this.tal.precision] || 0); }
  dodgeChance(hand, target) {
    return Math.max(0, super.dodgeChance(hand, target) - (TALENT.weaponExpertise.expertise[this.tal.weaponExpertise] || 0) / 100);
  }
  applyHasteBonus(h) {
    if (this.aura('sliceAndDice')) h *= 1 + ABILITIES.sliceAndDice.haste;
    if (this.aura('bladeFlurry')) h *= 1 + ABILITIES.bladeFlurry.haste;
    return h;
  }
  offhandMult() { return 1 + (TALENT.dualWieldSpecialization.ohDamage[this.tal.dualWieldSpecialization] || 0); }
  // Serrated Blades, and Hack and Slash with a mace, ignore part of the armor.
  applyArmorIgnore(armor) {
    let ignore = TALENT.serratedBlades.armorIgnore[this.tal.serratedBlades] || 0;
    if (this.tal.hackAndSlash && (this.c.mh.type === WEAPON.mace || (this.c.oh && this.c.oh.type === WEAPON.mace))) {
      ignore += TALENT.hackAndSlash.armorIgnore[this.tal.hackAndSlash];
    }
    return armor * (1 - Math.min(1, ignore));
  }
  threatMult() { return THREAT_MULT; }
  bonusDodge() { return (this.aura('evasion') ? ABILITIES.evasion.dodge : 0) + (this.aura('ghostlyDodge') ? ABILITIES.ghostlyStrike.dodge : 0); }

  // Hack and Slash with a fist weapon or dagger: crit with that hand.
  handCrit(hand) {
    const w = this.weapon(hand);
    return this.tal.hackAndSlash && w && (w.type === WEAPON.fist || w.type === WEAPON.dagger) ? TALENT.hackAndSlash.crit[this.tal.hackAndSlash] : 0;
  }
  rollWhite(hand, target) {
    const bonus = this.handCrit(hand);
    if (!bonus) return super.rollWhite(hand, target);
    const keep = this.c.critPct;
    this.c.critPct = keep + bonus;
    try { return super.rollWhite(hand, target); } finally { this.c.critPct = keep; }
  }

  // ---- damage --------------------------------------------------------------------------------------

  isDagger(hand) { const w = this.weapon(hand); return !!w && w.type === WEAPON.dagger; }

  // An ability's own damage multiplier from talents and buffs.
  abilityMult(id) {
    let m = 1;
    const t = this.tal;
    if (AGGRESSION.has(id)) m *= 1 + (TALENT.aggression.damage[t.aggression] || 0);
    if (OPPORTUNITY.has(id)) m *= 1 + (TALENT.opportunity.damage[t.opportunity] || 0);
    if (id === 'eviscerate') m *= 1 + (TALENT.coupDeGrace.damage[t.coupDeGrace] || 0);
    const r = this.racialActive();
    if (r && r.damagePct && r.abilities.includes(id)) m *= 1 + r.damagePct / 100;
    return m;
  }

  critMultiplier(yellow, id) {
    if (!yellow) return 2;
    return 1 + (1 + (LETHALITY.has(id) ? TALENT.lethality.critDamage[this.tal.lethality] || 0 : 0));
  }

  // A yellow strike with its own crit bonus and crit multiplier: one roll for miss, dodge, parry and block, then crit.
  rogueStrike(id, name, raw, { hand = 'mh', bonusCrit = 0, cast = id } = {}) {
    const target = this.target;
    const coldBlooded = this.aura('coldBlood') && COLD_BLOODED.has(id);
    if (coldBlooded) bonusCrit += 100;
    const outcome = this.rollYellow(hand, target, bonusCrit + this.handCrit(hand));
    // Cold Blood is used up only by a strike that lands: a miss, dodge or parry keeps it (wowsims d6e881b,
    // talents_assassination.go OnCastResult result.Landed()).
    if (coldBlooded && this.landed(outcome)) this.dropAura('coldBlood');
    let dmg = 0;
    if (this.landed(outcome)) {
      dmg = raw() * this.abilityMult(id);
      dmg += this.physDmgBonus();
      dmg *= this.damageMult() * this.armorMult(target);
      if (hand === 'oh') dmg *= 0.5 * this.offhandMult();
      if (outcome === 'crit') dmg *= this.critMultiplier(true, id);
    }
    this.record(id, name, dmg, outcome, target.i);
    if (dmg > 0) this.afterDeal(id, dmg / this.armorMult(target), target);
    this.afterMelee(outcome, target, { hand, yellow: true, id: cast });
    if (this.landed(outcome) && hand === 'mh') this.maybeWindfury(); // every main-hand ability, Kick included (wowsims 8f415b4)
    return outcome;
  }

  // Bleeds ignore armor; their ticks can crit, as a warrior's Rend does.
  bleed(own, key, name, ticks, period, tickDmg, target, { crit = true } = {}) {
    const id = Symbol(key);
    own[key] = id;
    own[key + 'End'] = this.t + ticks * period;
    for (let i = 1; i <= ticks; i++) {
      this.schedule(this.t + i * period, () => {
        if (own[key] !== id) return;
        let dmg = tickDmg() * this.damageMult();
        const isCrit = crit && this.rng() < Math.max(0, this.critPct() / 100 - this.tables.mh.critSuppression);
        if (isCrit) dmg *= this.critMultiplier(true, key);
        this.record(key, name, dmg, isCrit ? 'crit' : 'hit', target.i);
      });
    }
  }

  // Your Hemorrhage on the target: 40% more Rupture and Garrote damage from you (16511 effect 3's class mask).
  hemoMult(own) { return own.hemoEnd > this.t ? 1 + ABILITIES.hemorrhage.rupture : 1; }

  // Death Mark (death_mark.go): while the mark is on a target, a share of the physical damage you deal it is stored,
  // twice the share for Garrote and Rupture; the mark's own payout is not, nor poisons or other magic damage (wowsims
  // 0e240f2, EV-0192), nor Windfury Totem's strikes (wowsims 533c291, buffs.IsWindfuryTotemStrike). The cap is checked as each hit is stored, with your
  // attack power and crit at that moment, and the store stops once it is reached (wowsims bcb3ea7, currentCap). Its crit is
  // the sheet's melee crit with the main-hand sharpening stone's and not the off-hand one's (wowsims 55f021d:
  // PhysicalCritPercent + MHAuto().BonusCritPercent, EV-0310).
  record(key, name, amount, outcome, target = 0, icon = null) {
    super.record(key, name, amount, outcome, target, icon);
    const t = this.targets && this.targets.find((x) => x.i === target);
    const mark = t && this.own(t).deathMark;
    if (!mark || key === 'deathMark' || key === 'windfury' || !(amount > 0) || mark.end < this.t || !this.physicalKey(key)) return;
    const dm = TALENT.deathMark, points = mark.points;
    const cap = (dm.capBase + dm.capPerPoint * points + dm.capApPerPoint * points * this.ap()) * (1 + this.markCritPct() / 100) * mark.coup * dm.capCoup;
    if (mark.stored < cap) mark.stored = Math.min(mark.stored + amount * mark.rate * (key === 'garrote' || key === 'rupture' ? 2 : 1), cap);
  }

  markCritPct() { return this.critPct() - (this.c.imbueCritPct || 0) + (this.c.mhImbueCritPct || 0); }

  // Whether a recorded hit is physical: the poisons and Touch of the Grave are not, and an item proc is as its spell's
  // school (spell school mask 1 is physical).
  physicalKey(key) {
    if (key === 'instantPoison' || key === 'deadlyPoison' || key === 'touchOfTheGrave') return false;
    if (key.startsWith('proc:')) { const sp = DB.spells[key.slice(5)]; return !sp || sp.sc === 1; }
    return true;
  }

  // ---- melee procs: poisons, Seal Fate, Hack and Slash, Blade Flurry ---------------------------------

  afterProcs(outcome, target, { hand = 'mh', extra = false, yellow = false, id = null } = {}) {
    if (!this.landed(outcome)) return;
    // The poison on the hand that hit (poisons.go registerPoisonProc).
    this.rollPoison(hand, target);
    // Seal Fate: a builder's crit adds a combo point (500 ms cooldown).
    if (outcome === 'crit' && yellow && BUILDERS.has(id) && this.tal.sealFate && (this.icd.sealFate || 0) <= this.t &&
      this.rng() < TALENT.sealFate.chance[this.tal.sealFate]) {
      this.icd.sealFate = this.t + TALENT.sealFate.icd;
      this.addCombo(1, 'Seal Fate');
    }
    // Hack and Slash with an axe or sword: an extra main-hand attack (200 ms cooldown).
    const w = this.weapon(hand);
    if (this.tal.hackAndSlash && !extra && w && (w.type === WEAPON.sword || w.type === WEAPON.axe) && (this.icd.hackAndSlash || 0) <= this.t &&
      this.rng() < TALENT.hackAndSlash.extraChance[this.tal.hackAndSlash]) {
      this.icd.hackAndSlash = this.t + TALENT.hackAndSlash.icd;
      this.schedule(this.t, () => this.whiteSwing('mh', 0, true, 'Hack and Slash'));
    }
  }

  // Blade Flurry: a melee hit also hits the next enemy for the same damage, with the first target's armor taken
  // out and the second target's put in (talents_combat.go registerBladeFlurry, spell 1230700 since wowsims 088fc4e,
  // 22482 before: result.Damage / ArmorAndResistanceMultiplier, SpellFlagPhysicalSchoolDamage; wowsims 4bbdee2, EV-0233),
  // less the share the first target's level takes off (LEVEL_DAMAGE_MULT, wowsims 36b17db). `preArmor` is the hit with
  // its target's armor taken out, as Unit.deal passes it for the swings.
  afterDeal(key, preArmor, from) {
    if (!this.aura('bladeFlurry') || key === 'bladeFlurryHit' || key.startsWith('proc')) return;
    const other = this.targets.find((t) => t.i !== from.i && !t.dead && this.geo.dist[t.i] <= RANGE.whirlwind);
    if (other) this.record('bladeFlurryHit', 'Blade Flurry', preArmor * LEVEL_DAMAGE_MULT * this.armorMult(other), 'hit', other.i);
  }

  // The poison on a hand, off a landed melee hit with it (poisons.go registerPoisonProc).
  rollPoison(hand, target) {
    const kind = this.poison[hand];
    if (!kind) return;
    let chance = POISONS[kind].chance + (TALENT.improvedPoisons.chance[this.tal.improvedPoisons] || 0);
    if (this.aura('venom')) chance += VENOM.chance;
    if (this.rng() < chance) this.applyPoison(kind, target);
  }

  // Poisons crit at spell crit; Malice is A_MOD_CRIT_PCT, so it counts too.
  poisonCrit() { return ((this.c.spellCritPct || 0) + (TALENT.malice.crit[this.tal.malice] || 0)) / 100; }

  poisonMult(periodic) {
    let m = 1 + (TALENT.vilePoisons.damage[this.tal.vilePoisons] || 0);
    if (this.aura('venom')) m *= 1 + VENOM.damage;
    return m * this.damageMult();
  }
  spellHits() { return this.rng() >= Math.max(0, SPELL_MISS - (TALENT.precision.hit[this.tal.precision] || 0) / 100 - (this.c.spellHitPct || 0) / 100); }

  applyPoison(kind, target) {
    if (kind === 'instant') {
      const p = POISONS.instant;
      if (!this.spellHits()) { this.record('instantPoison', p.name, 0, 'miss', target.i); return; }
      // The base and the attack power share roll together, in one roll (WholeHitVariance, wowsims 9f3117c poisons.go, EV-0267).
      let dmg = (this.instantBase + p.apCoef * this.ap()) * (1 + (this.rng() - 0.5) * p.variance);
      const crit = this.rng() < this.poisonCrit();
      dmg *= this.poisonMult(false) * this.spellVulnMult(target) * (crit ? SPELL_CRIT_MULT : 1);
      this.record('instantPoison', p.name, dmg, crit ? 'crit' : 'hit', target.i);
      return;
    }
    // Deadly Poison: a stack more, and the timer starts again; the ticks keep their rhythm.
    const p = POISONS.deadly;
    if (!this.spellHits()) { this.record('deadlyPoison', p.name, 0, 'miss', target.i); return; }
    const own = this.own(target);
    const dp = own.dp;
    if (dp && dp.end > this.t) {
      dp.stacks = Math.min(p.maxStacks, dp.stacks + 1);
      dp.end = this.t + p.duration;
      // The ticks keep their rhythm; a chain that had run out before the refresh goes on from its last tick.
      if (!dp.ticking) { dp.ticking = true; this.schedule(dp.last + p.period, dp.tick); }
      return;
    }
    const d = { stacks: 1, end: this.t + p.duration, last: this.t, ticking: true };
    own.dp = d;
    d.tick = () => {
      if (own.dp !== d || this.t > d.end + 1e-9) { d.ticking = false; return; }
      d.last = this.t;
      // Its ticks crit at your spell crit (wowsims shows crit ticks), for 50% more.
      const crit = this.rng() < this.poisonCrit();
      const dmg = (this.deadlyTick + this.ap() * p.apCoef) * d.stacks * this.poisonMult(true) * this.spellVulnMult(target) * (crit ? SPELL_CRIT_MULT : 1);
      this.record('deadlyPoison', p.name, dmg, crit ? 'crit' : 'hit', target.i);
      if (this.t + p.period <= d.end + 1e-9) this.schedule(this.t + p.period, d.tick); else d.ticking = false;
    };
    this.schedule(this.t + p.period, d.tick);
  }
  poisoned(target) { const dp = this.own(target).dp; return !!dp && dp.end > this.t; }

  // ---- swings: none in stealth ------------------------------------------------------------------------

  swing(hand) {
    if (this.aura('stealth')) {
      if (hand === 'mh') this.mhNext = this.t + 0.1; else this.ohNext = this.t + 0.1;
      return;
    }
    super.swing(hand);
  }

  breakStealth() {
    if (!this.aura('stealth')) return;
    this.dropAura('stealth');
    this.mhNext = Math.max(this.mhNext, this.t);
    if (this.dual) this.ohNext = Math.max(this.ohNext, this.t + 0.1);
  }

  // ---- abilities: rules --------------------------------------------------------------------------------

  cost(id) {
    const ab = ABILITIES[id];
    if (!ab) return 0;
    let cost = ab.cost;
    const t = this.tal;
    if (id === 'sinisterStrike' || id === 'hemorrhage') cost -= TALENT.efficientStrikes.cost[t.efficientStrikes] || 0;
    if (id === 'eviscerate' && t.flawlessExecution) cost -= TALENT.flawlessExecution.eviscerateCost;
    if (this.grimstitch5 && GRIMSTITCH.abilities.has(id)) cost -= GRIMSTITCH.cost; // Grimstitch Armor 5 pieces (1301708)
    if (id === 'garrote') cost -= TALENT.dirtyDeeds.cost[t.dirtyDeeds] || 0;
    if (id === 'exposeArmor') cost -= TALENT.improvedExposeArmor.cost[t.improvedExposeArmor] || 0;
    if (this.aura('poised') && POISED.abilities.has(id)) cost -= POISED.energy + (TALENT.composure.cost[t.composure] || 0);
    if (this.aura('bootKnife') && FINISHERS.has(id)) cost -= TALENT.bootKnife.cost; // Boot Knife 1329285 (shank.go)
    const r = this.racialActive();
    if (r && r.costPct && r.abilities.includes(id)) cost *= 1 + r.costPct / 100;
    return Math.max(0, cost);
  }

  // Flash of Steel: Shank's cooldown is shorter.
  cooldownFor(id) {
    const cd = super.cooldownFor(id);
    return id === 'shank' ? Math.max(0, cd - (TALENT.flashOfSteel.cd[this.tal.flashOfSteel] || 0)) : cd;
  }

  // The only casts a rogue has are the bow, crossbow and gun shots: the swings go on, the shot lands at the end.
  castResets() { return false; }
  completeCast(c) { if (ABILITIES[c.id].ranged) this.rangedShot(c.id); }

  blocker(id) {
    const ab = ABILITIES[id];
    if (!ab) return 'Unknown ability';
    if (this.over) return 'The fight is over';
    if (ab.talent && !this.tal[ab.talent]) return `${ab.name} is not talented`;
    if (ab.item) {
      const use = this.c.uses[ab.item];
      if (!use) return `No ${ab.name.toLowerCase()} with a use effect`;
      if (use.oncePerFight && this.used[id]) return 'Only one potion per fight';
    }
    if (ab.racial && !this.racial.active) return 'Your race has no offensive racial';
    if (ab.ranged) { const why = this.rangedBlocker(id); if (why) return why; }
    if (ab.outOfCombat && this.started) return "Can't do that while in combat";
    if (id === 'stealth' && this.aura('stealth')) return 'You are already stealthed';
    if (this.cooldownOnEventActive(id)) return 'Already active';
    if (ab.stealth && !this.aura('stealth') && !this.aura('ghostlyStrike')) return 'You must be stealthed';
    if (ab.dagger && !this.isDagger('mh')) return 'Requires a dagger in the main hand';
    if (ab.daggers && !(this.isDagger('mh') && this.isDagger('oh'))) return 'Requires a dagger in each hand';
    if (ab.melee) {
      if (!this.inMelee()) return 'Out of range';
      if (!this.geo.facing) return 'You are facing the wrong way!';
    }
    if (ab.range) {
      if (this.geo.dist[this.primary] > ab.range) return 'Out of range';
      if (!this.geo.facing) return 'You are facing the wrong way!';
    }
    if (ab.behind && this.geo.inFront[this.primary] && !(id === 'garrote' && this.tal.dirtyDeeds)) return 'You must be behind your target';
    if (ab.finisher && this.cp <= 0) return 'That ability requires combo points';
    if (this.casting) return 'Ability is not ready yet';
    if (this.cdLeft(id) > 0) return 'Ability is not ready yet';
    if (ab.gcd && this.gcdLeft() > 0) return 'Ability is not ready yet';
    if (this.energy < this.cost(id)) return 'Not enough energy';
    return null;
  }

  wouldFail(id) {
    let reason = this.blocker(id);
    if (reason === 'Ability is not ready yet' && this.readyIn(id) <= this.o.queueWindow) reason = null;
    return reason;
  }

  // ---- input -----------------------------------------------------------------------------------------------

  press(id) {
    const ab = ABILITIES[id];
    if (!ab) return { ok: false, reason: 'Unknown ability' };
    if (!this.started) {
      if (this.over) return { ok: false, reason: 'The fight is over' };
      const reason = this.blocker(id);
      if (reason) return { ok: false, reason };
      if (PREPULL.has(id)) { this.cast(id); return { ok: true }; }
      this.start();
    }
    const reason = this.blocker(id);
    if (!reason) { this.cast(id); return { ok: true }; }
    const wait = this.readyIn(id);
    if (reason === 'Ability is not ready yet' && wait <= this.o.queueWindow) {
      this.pending = { id, at: this.t + wait };
      return { ok: true, queued: true };
    }
    // Pressed a little before there is energy for it: it goes off when there is (the game's energy wait is the
    // spell queue's too).
    if (reason === 'Not enough energy') {
      const at = Math.max(wait, this.energyIn(this.cost(id)));
      if (at <= this.o.queueWindow) { this.pending = { id, at: this.t + at + 0.001 }; return { ok: true, queued: true }; }
    }
    return { ok: false, reason };
  }

  cancelQueue() {}

  // ---- abilities: what they do ---------------------------------------------------------------------------

  // A refund on a miss (IssueRefund): the share of the cost back.
  refund(id) { this.addEnergy(this.cost(id) * REFUND_ON_MISS, 'refund'); }

  cast(id) {
    const ab = ABILITIES[id];
    const cost = this.cost(id);
    if (ab.gcd && this.started) this.gcdEnd = this.t + this.gcdFor(id);
    if (ab.cd) this.cds[id] = this.t + this.cooldownFor(id);
    this.spendEnergy(cost, id);
    if (this.aura('poised') && POISED.abilities.has(id)) this.dropAura('poised'); // its one charge goes with the cast
    if (this.aura('bootKnife') && FINISHERS.has(id)) this.dropAura('bootKnife'); // spent as a finisher's cast completes
    this.stats.casts.push({ t: this.t, id });
    this.emit({ type: 'cast', id });
    const target = this.target;
    const t = this.tal;

    if (ab.item) { this.useItem(id); return; }
    if (!['stealth', 'vanish', 'premeditation', 'coldBlood', 'evasion', 'racial', 'bladeFlurry', 'adrenalineRush', 'preparation'].includes(id)) this.breakStealth();
    // A shot: Throw now, Shoot Bow, Crossbow or Gun when its cast ends (completeCast).
    if (ab.ranged) {
      this.startRangedTimer();
      if (ab.castTime) this.beginCast(id); else this.rangedShot(id);
      return;
    }

    switch (id) {
      case 'sinisterStrike': {
        const o = this.rogueStrike(id, ab.name, () => ab.base + this.weaponDamage('mh', true));
        if (this.landed(o)) this.addCombo(ab.cp, ab.name); else this.refund(id);
        break;
      }
      case 'backstab': {
        const bonusCrit = TALENT.puncturingWounds.backstabCrit[t.puncturingWounds] || 0;
        const o = this.rogueStrike(id, ab.name, () => (ab.base + this.weaponDamage('mh', true)) * ab.weapon, { bonusCrit });
        if (this.landed(o)) {
          this.addCombo(ab.cp, ab.name);
          if (t.puncturingWounds && this.rng() < TALENT.puncturingWounds.cpChance[t.puncturingWounds]) this.addCombo(1, 'Puncturing Wounds');
        } else this.refund(id);
        break;
      }
      case 'mutilate': {
        // The cast rolls hit, dodge and parry; the two strikes that follow roll only block and crit.
        const o = this.rollYellow('mh', target, -1000);
        if (!this.landed(o)) { this.record(id, ab.name, 0, o, target.i); this.refund(id); break; }
        this.addCombo(ab.cp, ab.name);
        // The cast itself procs nothing (ProcMaskEmpty since the Nov 21 hotfix, wowsims bd717cf): only the two strikes
        // roll poisons and weapon procs.
        // Both strikes take the poison bonus from the target's poisons at the cast, so a poison either strike's own proc
        // puts up raises neither (wowsims 136cf1e, talents_assassination.go, EV-0223).
        const more = this.poisoned(target) ? 1 + ab.poisoned : 1;
        const bonusCrit = TALENT.puncturingWounds.mutilateCrit[t.puncturingWounds] || 0;
        // The off-hand strike halves only its weapon damage, not the 88 (wowsims OHNormalizedWeaponDamage), and
        // Dual Wield Specialization raises it. The main-hand strike lands first, then the off-hand one; Cold Blood crits
        // both and the off-hand strike spends it (wowsims 69cd847 / a23e8d1, talents_assassination.go, EV-0223).
        for (const hand of ['mh', 'oh']) {
          const key = hand === 'mh' ? 'mutilateMh' : 'mutilateOh';
          const weapon = () => (hand === 'mh' ? this.weaponDamage('mh', true) : 0.5 * this.weaponDamage('oh', true));
          const ohMult = hand === 'oh' ? this.offhandMult() : 1;
          this.mutilateHit(key, hand, () => (ab.base + weapon()) * ab.weapon * more * ohMult, bonusCrit);
        }
        if (this.aura('coldBlood')) this.dropAura('coldBlood');
        break;
      }
      case 'hemorrhage': {
        const share = this.isDagger('mh') ? ab.daggerWeapon : ab.weapon;
        const o = this.rogueStrike(id, ab.name, () => this.weaponDamage('mh', true) * share);
        if (this.landed(o)) {
          this.addCombo(ab.cp, ab.name);
          this.own(target).hemoEnd = this.t + ab.duration;
        } else this.refund(id);
        break;
      }
      // Normalized weapon damage (the row's E_NORMALIZED_WEAPON_DMG, as Hemorrhage); a landed strike lets the next
      // Ambush or Garrote go without Stealth (1329326, its last effect).
      case 'ghostlyStrike': {
        const share = this.isDagger('mh') ? ab.daggerWeapon : ab.weapon;
        const o = this.rogueStrike(id, ab.name, () => this.weaponDamage('mh', true) * share);
        if (this.landed(o)) {
          this.setAura('ghostlyStrike', ab.buff);
          this.setAura('ghostlyDodge', ab.buff); // the row's own 7 sec, which an Ambush or Garrote does not end
          this.addCombo(ab.cp, ab.name);
        } else this.refund(id);
        break;
      }
      // Shank (shank.go): the off hand's weapon damage (halved, as every off-hand strike) x 50%, crit only. Since push
      // 114281 its row no longer suppresses procs, so it carries an off-hand special's proc mask (wowsims bbf77b7): the
      // off hand's poison and weapon procs, Hack and Slash, Blade Flurry and the off-hand modifiers (Dual Wield
      // Specialization, Hack and Slash's crit) reach it. It adds no combo point, so it is no builder: no Seal Fate. As an
      // off-hand ability the rogue casts itself it rolls Windfury Totem like a main-hand ability (wowsims bc0f83f/8d8a446,
      // core/buffs/drivers.go: the totem hears an off-hand special with the APL flag, EV-0155; Mutilate's off-hand
      // strike still never). Venom goes up before the damage, so the poison Shank procs rolls at Venom's raised chance
      // and deals its raised damage (wowsims 38f80d6/359903f, EV-0222). The energy comes either way.
      case 'shank': {
        if (t.venom) this.setAura('venom', VENOM.duration);
        let dmg = 0;
        let outcome = 'hit';
        if (this.dual) {
          outcome = this.rng() < (this.critPct() + this.lowHealthCrit() + this.handCrit('oh')) / 100 - this.tables.oh.critSuppression ? 'crit' : 'hit';
          dmg = (0.5 * this.offhandMult() * this.weaponDamage('oh', false) * ab.weapon + this.physDmgBonus()) * this.damageMult() * this.armorMult(target);
          if (outcome === 'crit') dmg *= this.critMultiplier(true, id);
        }
        this.record(id, ab.name, dmg, outcome, target.i);
        if (this.dual) {
          if (dmg > 0) this.afterDeal(id, dmg / this.armorMult(target), target);
          this.afterMelee(outcome, target, { hand: 'oh', yellow: true, id });
          this.maybeWindfury(); // Always Hit: it always lands
        }
        this.addEnergy(ab.energy + (TALENT.flashOfSteel.energy[t.flashOfSteel] || 0), ab.name);
        if (t.bootKnife && this.rng() < TALENT.bootKnife.chance[t.bootKnife]) {
          this.addCombo(TALENT.bootKnife.cp, 'Boot Knife');
          this.setAura('bootKnife', TALENT.bootKnife.duration); // the next finisher's discount (wowsims a04bfc5)
        }
        break;
      }
      case 'ambush': {
        this.dropAura('ghostlyStrike');
        const bonusCrit = TALENT.improvedAmbush.crit[t.improvedAmbush] || 0;
        const o = this.rogueStrike(id, ab.name, () => (ab.base + this.weaponDamage('mh', true)) * ab.weapon, { bonusCrit });
        if (this.landed(o)) {
          this.addCombo(ab.cp, ab.name);
          if (t.initiative && this.rng() < TALENT.initiative.chance[t.initiative]) this.addCombo(1, 'Initiative');
        } else this.refund(id);
        break;
      }
      case 'garrote': {
        this.dropAura('ghostlyStrike');
        const o = this.rollYellow('mh', target);
        if (!this.landed(o)) { this.record(id, ab.name, 0, o, target.i); this.refund(id); break; }
        const more = 1 + (TALENT.opportunity.damage[t.opportunity] || 0);
        const own = this.own(target);
        const ticks = (ab.duration + (t.bloodSplatter ? TALENT.bloodSplatter.garrote : 0)) / ab.period;
        this.bleed(own, 'garrote', ab.name, ticks, ab.period, () => (ab.tick + this.ap() * ab.apCoef) * more * this.hemoMult(own), target);
        this.addCombo(ab.cp, ab.name);
        if (t.initiative && this.rng() < TALENT.initiative.chance[t.initiative]) this.addCombo(1, 'Initiative');
        this.afterMelee(o, target, { yellow: true, id });
        this.maybeWindfury(); // a main-hand melee ability: it rolls Windfury Totem (wowsims 8f415b4)
        break;
      }
      case 'eviscerate': {
        const points = this.cp;
        const o = this.rogueStrike(id, ab.name, () => Math.round(ab.base * (1 + (this.rng() - 0.5) * ab.variance)) + points * (ab.perPoint + ab.apPerPoint * this.ap()) /* a physical roll lands on a whole number (spelldata/effect.go RollAt, wowsims ff8c769) */);
        if (this.landed(o)) this.applyFinisher(points); else this.refund(id);
        break;
      }
      case 'sliceAndDice': {
        const points = this.cp;
        const dur = (ab.base + ab.perPoint * points) * (1 + (TALENT.improvedSliceAndDice.duration[t.improvedSliceAndDice] || 0));
        this.applyFinisher(points);
        this.setAura('sliceAndDice', dur);
        break;
      }
      // Death Mark: a melee hit roll (a miss gives the energy back), then the mark; it pays out when it ends, its stored
      // damage (capped as it is stored, record above), with no modifier again (the stored damage carries them) and no crit.
      case 'deathMark': {
        const points = this.cp;
        const o = this.rollYellow('mh', target);
        if (!this.landed(o)) { this.record(id, ab.name, 0, o, target.i); this.refund(id); break; }
        const own = this.own(target);
        const coup = 1 + (TALENT.coupDeGrace.damage[t.coupDeGrace] || 0);
        const dm = TALENT.deathMark;
        const mark = { stored: 0, rate: dm.stored * points * coup, points, coup, end: this.t + ab.duration };
        own.deathMark = mark;
        own.deathMarkEnd = mark.end;
        this.schedule(mark.end, () => {
          if (own.deathMark !== mark || target.dead) return;
          own.deathMark = null;
          this.record('deathMark', ab.name, mark.stored, 'hit', target.i);
        });
        this.applyFinisher(points);
        this.afterMelee(o, target, { yellow: true, id });
        this.maybeWindfury(); // a main-hand melee ability: it rolls Windfury Totem (wowsims 8f415b4)
        break;
      }
      case 'rupture': {
        const points = this.cp;
        const o = this.rollYellow('mh', target);
        if (!this.landed(o)) { this.record(id, ab.name, 0, o, target.i); this.refund(id); break; }
        const own = this.own(target);
        const ap = this.ap();
        const more = 1 + (TALENT.serratedBlades.rupture[t.serratedBlades] || 0);
        const ticks = ab.baseTicks + points + (t.bloodSplatter ? TALENT.bloodSplatter.rupture / ab.period : 0);
        this.bleed(own, 'rupture', ab.name, ticks, ab.period, () => (ab.tick + ab.perPoint * points + ap * ab.apScaling[points]) * more * this.hemoMult(own), target);
        this.applyFinisher(points);
        this.afterMelee(o, target, { yellow: true, id });
        this.maybeWindfury(); // a landed hit with no damage rolls it too (wowsims 10df551)
        break;
      }
      // Expose Armor: a yellow hit roll (a miss gives the energy back); the armor stays off the target for everyone.
      case 'exposeArmor': {
        const points = this.cp;
        const armor = points * ab.perPoint;
        const o = this.rollYellow('mh', target);
        if (!this.landed(o)) { this.record(id, ab.name, 0, o, target.i); this.refund(id); break; }
        if (!(target.exposeEnd > this.t) || armor >= target.exposeArmor) { target.exposeArmor = armor; target.exposeEnd = this.t + ab.duration; }
        this.enc.exposeLanded(target); // it takes Sunder Armor off the target (wowsims 7780b14, EV-0256)
        this.applyFinisher(points);
        if (points >= 5 && t.improvedExposeArmor) this.addCombo(TALENT.improvedExposeArmor.refund[t.improvedExposeArmor], 'Improved Expose Armor');
        this.maybeWindfury(); // a landed hit with no damage rolls it too (wowsims 10df551)
        break;
      }
      case 'kick': {
        this.rogueStrike(id, ab.name, () => ab.damage);
        break;
      }
      case 'feint': {
        const lift = Math.min(this.threat[this.primary], ab.threat * this.threatMult());
        this.threat[this.primary] -= lift;
        this.threatTotal -= lift;
        const m = this.threatMeter.feint || (this.threatMeter.feint = { name: 'Feint', threat: 0 });
        m.threat -= lift;
        this.updateAggro(this.primary);
        break;
      }
      case 'stealth': this.setAura('stealth', Infinity); this.mhNext = Math.max(this.mhNext, this.t); break;
      case 'vanish': this.setAura('stealth', Infinity); this.dropThreat(); break; // gone: no threat on anything
      case 'premeditation': this.addCombo(ab.cp, ab.name); break;
      case 'coldBlood': this.setAura('coldBlood', Infinity); break;
      case 'preparation': // Shank too (wowsims 533c291 talents_subtlety.go, EV-0269)
        for (const k of ['coldBlood', 'premeditation', 'vanish', 'ghostlyStrike', 'bladeFlurry', 'adrenalineRush', 'shank']) this.cds[k] = 0;
        break;
      case 'racial': {
        const r = this.racial.active;
        this.cds.racial = this.t + r.cd;
        this.setAura('racial', r.duration, 0, { name: r.name, icon: r.icon });
        break;
      }
      case 'bladeFlurry':
      case 'adrenalineRush':
      case 'evasion':
        this.setAura(id, ab.duration);
        break;
    }
  }

  // One of Mutilate's strikes: it cannot miss, be dodged or parried (the cast rolled that), only crit.
  mutilateHit(key, hand, raw, bonusCrit) {
    const target = this.target;
    let crit = (this.critPct() + this.lowHealthCrit(target) + bonusCrit + this.handCrit(hand)) / 100 - this.tables[hand].critSuppression;
    if (this.aura('coldBlood')) crit = 1;
    const outcome = this.rng() < crit ? 'crit' : 'hit';
    let dmg = raw() * this.abilityMult(key) + this.physDmgBonus();
    dmg *= this.damageMult() * this.armorMult(target);
    if (outcome === 'crit') dmg *= this.critMultiplier(true, key);
    this.record(key, `Mutilate (${hand === 'mh' ? 'Main Hand' : 'Off Hand'})`, dmg, outcome, target.i);
    this.afterDeal(key, dmg / this.armorMult(target), target);
    this.afterMelee(outcome, target, { hand, yellow: true, id: key });
  }

  // ---- the pull, the review ---------------------------------------------------------------------------------

  onStart() {
    // Out of combat before the pull energy regenerates, and Poised comes back once it is full again (wowsims
    // 422c293 / c3ffbb9 poised.go: re-checked when regen fills energy, last at -1 s). The pre-pull here has no
    // clock, so the APL's stands in: Blade Flurry at -3 s, 15 energy with Poised, is back by -1 s at 10/s; its
    // full 25 refills only by the pull, too late for Poised.
    this.syncEnergy();
    const deficit = this.maxEnergy - this.energyNow;
    if (deficit > 0 && deficit <= ENERGY.regen * 2 && !this.aura('poised')) this.setAura('poised', Infinity);
    this.energyNow = Math.min(this.maxEnergy, this.energyNow + ENERGY.regen * 3);
    this.energyAt = this.t;
  }

  trackReview(newT) {
    if (newT <= this.t || !this.started) return;
    if (!this.aura('sliceAndDice')) this.review.sndDown += newT - this.t;
  }
}
