// The Feral Druid on the core unit (engine/unit.js): Cat Form (energy, combo points, Shred, Rake, Rip, Ferocious Bite,
// Shifting Power for mana) or Dire Bear Form (rage, Maul on the next swing, Lacerate, Primal Bite, Swipe, Enrage), the
// paw instead of the weapon, Omen of Clarity and the feral talents. The druid keeps a mana bar beside the form's
// resource (Shifting Power, Innervate, the mana potion). Formulas follow wowsims/forever sim/druid/*.go.
import {
  ABILITIES, AURAS, BEAR_GCD, CAT_GCD, CLEARCASTING, ENERGY, ENRAGE, FEROCITY_ENERGY, FEROCITY_RAGE, FORMS, GENESIS,
  COST_IDOLS, ENRAGED_IDOL, SHIFTING_TIDES_IDOL, HOWLING_IDOL, IMPROVED_RIP_IDOL, PRIMAL_ATTRACTION_IDOL, MAX_COMBO_POINTS, OMEN, PAW_VARIANCE, POISED, REFUND_ON_MISS, SAVAGE_FURY, TALENT, parseTalents,
} from '../../data/feral.js';
import { MANA, spiritManaRegen } from '../../data/class-stats.js';
import { DAMAGE_TAKEN_RAGE, PLAYER_LEVEL, RAGE, THREAT } from '../../data/warrior.js';
import { Unit } from '../../engine/unit.js';

const RAGE_NO_THREAT = new Set(['Main Hand', 'damage taken', 'refund']);
// Rage that threatens without the form's threat multiplier: Blood Frenzy's (wowsims 34640fa talents_feral_combat.go).
const RAGE_UNSCALED_THREAT = new Set(['Blood Frenzy']);
// Each energy Shifting Power gives threatens for 0.5, without the form's multiplier, split over the targets
// (wowsims 34640fa shifting_power.go shiftingPowerThreatPerEnergy).
const SHIFTING_POWER_THREAT_PER_ENERGY = 0.5;

// The paw a form swings with (forms.go feralWeapon): the weapon's DPS at the paw's speed, ±20%, plus its flat damage.
function pawOf(weapon, speed) {
  const dps = weapon ? (weapon.min + weapon.max) / 2 / weapon.speed : 1;
  const mean = dps * speed;
  const flat = weapon ? weapon.flat || 0 : 0;
  return {
    name: 'Paw', min: Math.max(1, Math.floor(mean * (1 - PAW_VARIANCE / 2))) + flat, max: Math.max(1, Math.round(mean * (1 + PAW_VARIANCE / 2))) + flat,
    speed, norm: speed, flat: 0, skill: 0, twoHand: true, icon: weapon ? weapon.icon : null, type: 0,
  };
}

export class FeralFight extends Unit {
  static ABILITIES = ABILITIES;
  static AURA_NAMES = Object.fromEntries(Object.entries(AURAS).map(([id, a]) => [id, a.name]));
  // Cooldown On Event (wowsims 7f061eb, EV-0346): Prowl 9913's 10 s category cooldown (sim/druid/prowl.go) start their cooldown when the buff ends.
  static COOLDOWN_ON_EVENT = { prowl: 'prowl' };

  constructor(sheet, opts, rng = Math.random, encounter = null) {
    super(sheet, opts, rng, encounter);
    const tal = this.tal = parseTalents(sheet.talents);
    this.form = sheet.form === 'bear' ? 'bear' : 'cat';
    this.pawSwings = true; // a form's paw: only its white swings cast weapon procs (wowsims 5e332bb, R-0064), and a weapon proc's strike off one rolls none (26f6d4c, R-0040)
    const form = FORMS[this.form];
    // The form's sheet: the paw, attack power from the form, Predatory Strikes and Heart of the Wild, crit from Sharpened
    // Claws and Nature's Majesty, hit from Nature's Reach.
    const strMore = this.form === 'cat' ? sheet.str * (TALENT.heartOfTheWild.str[tal.heartOfTheWild] || 0) : 0;
    const staMore = this.form === 'bear' ? (sheet.sta || 0) * (TALENT.heartOfTheWild.sta[tal.heartOfTheWild] || 0) : 0;
    const c = this.c = {
      ...sheet,
      mh: pawOf(sheet.mh, form.speed),
      oh: null,
      ap: sheet.ap + form.ap + sheet.agi * form.apPerAgi + (TALENT.predatoryStrikes.ap[tal.predatoryStrikes] || 0) + strMore * this.cs.apPerStr,
      critPct: sheet.critPct + (TALENT.sharpenedClaws.critPct[tal.sharpenedClaws] || 0) + (TALENT.naturesMajesty.critPct[tal.naturesMajesty] || 0),
      hitPct: sheet.hitPct + (TALENT.naturesReach.hitPct[tal.naturesReach] || 0),
    };
    this.dual = false;
    this.tables = { mh: this.tables.mh, oh: this.tables.mh };
    if (this.form === 'bear') {
      // Dire Bear Form: the items' armor 360% higher, Thick Hide's base armor with it, more health.
      const thickHide = (TALENT.thickHide.armor[tal.thickHide] || 0) + (TALENT.thickHide.perDefense[tal.thickHide] || 0) * (sheet.defense || 0);
      c.armor = (sheet.armor || 0) + (sheet.itemArmor || 0) * (form.armorMult - 1) + thickHide * form.armorMult;
      this.maxHealth = (sheet.health || 4000) + form.health + staMore * 15; // 15 health per Stamina (wowsims f56d0f2)
      this.health = this.maxHealth;
    }
    this.baseArmor = c.armor;
    // Enrage's share: the items' armor and bonus armor after the form's multiplier and the 2 armor per Agility (ENRAGE).
    this.enrageArmor = this.form === 'bear' ? (sheet.itemArmor || 0) * form.armorMult + 2 * (sheet.agi || 0) : 0;
    // Mana beside the form's resource: Heart of the Wild's Intellect adds to it.
    const intMore = (sheet.int || 0) * (TALENT.heartOfTheWild.int[tal.heartOfTheWild] || 0);
    this.maxMana = (sheet.mana || 0) + intMore * MANA.perInt;
    this.manaNow = this.maxMana;
    this.manaAt = 0;
    this.fsrEnd = -Infinity;
    this.maxEnergy = ENERGY.max;
    this.energyNow = this.maxEnergy;
    this.energyAt = 0;
    this.rageNow = 0;
    this.maxRageBar = RAGE.max;
    this.cp = 0;
    this.queued = null; // Maul on the next swing
    this.icd = {};
    this.idolCd = (sheet.itemIds || []).includes(HOWLING_IDOL.id) ? HOWLING_IDOL.cd : 0;
    this.enrageTick = ENRAGE.perSec + ((sheet.itemIds || []).includes(ENRAGED_IDOL.id) ? ENRAGED_IDOL.perTick : 0);
    this.tidesIdol = (sheet.itemIds || []).includes(SHIFTING_TIDES_IDOL.id) ? SHIFTING_TIDES_IDOL.mana : 0;
    this.costIdols = COST_IDOLS.filter((x) => (sheet.itemIds || []).includes(x.id));
    this.ripIdolTicks = (sheet.itemIds || []).includes(IMPROVED_RIP_IDOL.id) ? IMPROVED_RIP_IDOL.duration / ABILITIES.rip.period : 0;
    this.rakeIdol = (sheet.itemIds || []).includes(PRIMAL_ATTRACTION_IDOL.id);
    this.setAura(this.form === 'cat' ? 'catForm' : 'bearForm', Infinity);
    if (this.form === 'cat') this.setAura('poised', Infinity); // Poised: full energy out of combat at the pull
    Object.assign(this.review, { energyWasted: 0, cpWasted: 0, rageWasted: 0, ripDown: 0, rageFromDamage: 0, mauls: 0 });
    Object.assign(this.stats, { rage: [], rageGain: {}, rageWaste: {}, rageSpent: {} }); // the form's resource for the results
  }

  // The results and HUD read the form's resource through these.
  get cat() { return this.form === 'cat'; }
  get resourceName() { return this.cat ? 'Energy' : 'Rage'; }
  get power() { return this.cat ? this.energy : this.rageNow; }
  get maxPower() { return this.cat ? this.maxEnergy : this.maxRageBar; }
  get rage() { return this.cat ? this.energy : this.rageNow; } // the generic views (APL helper, results) read "rage"
  set rage(v) { if (this.cat) this.energy = v; else this.rageNow = Math.max(0, Math.min(this.maxRageBar, v)); }
  get maxRage() { return this.maxPower; }

  // ---- energy (Cat Form) -----------------------------------------------------------------------------

  regenRate() { return ENERGY.regen; }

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
  energyIn(need) { return Math.max(0, (need - this.energy) / this.regenRate()); }

  // ---- the form's resource: gains and spending -------------------------------------------------------

  gain(amount, source) { if (this.cat) this.addEnergy(amount, source); else this.addRage(amount, source); }
  spend(amount, by) { this.spendPower(amount, by); }
  energize(misc, amount, source) {
    if (misc === 0) this.addMana(amount, source);
    else if (misc === 1 && !this.cat) this.addRage(amount / 10, source);
    else if (misc === 3 && this.cat) this.addEnergy(amount, source);
  }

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

  // Rage gained in combat makes threat, split over the living targets, except from swings, hits taken and refunds;
  // Blood Frenzy's without the form's threat multiplier.
  addRage(amount, source) {
    const before = this.rageNow;
    this.rageNow = Math.min(this.maxRageBar, before + amount);
    const gained = this.rageNow - before;
    const wasted = amount - gained;
    const s = this.stats;
    s.rageGain[source] = (s.rageGain[source] || 0) + amount;
    if (wasted > 1e-9) {
      s.rageWaste[source] = (s.rageWaste[source] || 0) + wasted;
      if (this.started) this.review.rageWasted += wasted;
    }
    if (this.started && gained > 0 && !RAGE_NO_THREAT.has(source)) {
      const alive = this.targets.filter((t) => !t.dead);
      const unscaled = RAGE_UNSCALED_THREAT.has(source) ? 1 / this.threatMult() : 1;
      for (const t of alive) this.addThreat('rageGain', 'Rage gained', t.i, gained * THREAT.perRage * unscaled / alive.length);
    }
    this.emit({ type: 'rage', resource: 'rage', amount, source, total: this.rageNow });
  }

  spendPower(amount, by = 'other') {
    if (amount <= 0) return;
    if (this.cat) this.energy -= amount; else this.rageNow = Math.max(0, this.rageNow - amount);
    this.stats.rageSpent[by] = (this.stats.rageSpent[by] || 0) + amount;
    this.emit({ type: 'spend', resource: this.cat ? 'energy' : 'rage', id: by, amount, total: this.cat ? this.energyNow : this.rageNow });
  }

  sampleResource() {
    const r = this.stats.rage;
    if (!r.length || this.t - r[r.length - 1][0] >= 0.25) r.push([this.t, this.power]);
  }

  // ---- mana (Shifting Power, Innervate) ----------------------------------------------------------------

  // Innervate: the Spirit regen and MP5 alike 5 times as fast (wowsims 723c9b0), the Spirit regen while casting too.
  innervateRegen() { return this.aura('innervate') ? ABILITIES.innervate.regen : 1; }
  spiritRegen() {
    const spi = (this.c.spi || 0) + this.tempStats().spi;
    return spiritManaRegen(spi) * this.innervateRegen();
  }
  // A periodic energize aura's MP5 (Mana Spring, Blessing of Wisdom) is not scaled (wowsims 64aea07, EV-0114).
  mp5Regen() {
    const inn = this.innervateRegen();
    return (((this.c.mp5 || 0) + this.tempStats().mp5) * inn - (this.c.energizeMp5 || 0) * (inn - 1)) / 5;
  }
  syncMana() {
    const from = this.manaAt;
    const to = this.t;
    if (to <= from) return;
    const spirit = this.spiritRegen();
    const mp5 = this.mp5Regen();
    const casting = mp5 + (this.aura('innervate') ? spirit : 0);
    const fsr = Math.max(from, Math.min(to, this.fsrEnd));
    this.manaNow = Math.min(this.maxMana, this.manaNow + (fsr - from) * casting + (to - fsr) * (mp5 + spirit));
    this.manaAt = to;
  }
  // An item swap: the paw stays as it is (sim/core/item_swaps.go), the swing timer starts over; the form's share of the
  // new stats.
  get dualWields() { return false; }
  equipWeapons() {}
  onItemSwap(delta) {
    const { form, tal } = this;
    const f = FORMS[form];
    const strMore = form === 'cat' ? (delta.str || 0) * (TALENT.heartOfTheWild.str[tal.heartOfTheWild] || 0) : 0;
    this.c.ap += (delta.agi || 0) * f.apPerAgi + strMore * this.cs.apPerStr;
    this.baseArmor += (delta.armor || 0) + (form === 'bear' ? (delta.itemArmor || 0) * (f.armorMult - 1) : 0);
    if (form === 'bear') this.enrageArmor += (delta.itemArmor || 0) * f.armorMult + 2 * (delta.agi || 0);
    if (form === 'bear') this.maxHealth += (delta.sta || 0) * (TALENT.heartOfTheWild.sta[tal.heartOfTheWild] || 0) * 15;
    const mana = this.mana;
    this.maxMana += (delta.mana || 0) + (delta.int || 0) * (TALENT.heartOfTheWild.int[tal.heartOfTheWild] || 0) * MANA.perInt;
    this.mana = mana;
  }

  get mana() { this.syncMana(); return this.manaNow; }
  set mana(v) { this.syncMana(); this.manaNow = Math.max(0, Math.min(this.maxMana, v)); }
  addMana(amount, source) {
    const before = this.mana;
    this.mana = before + amount;
    this.emit({ type: 'rage', resource: 'mana', amount, source, total: this.manaNow });
  }
  spendMana(amount) {
    if (amount <= 0) return;
    this.mana -= amount;
    this.fsrEnd = this.t + MANA.fiveSecondRule;
  }
  manaCost(id) {
    const ab = ABILITIES[id];
    if (!ab || !ab.costPct) return 0;
    if (id !== 'shiftingPower') return Math.round(ab.costPct * this.cs.base.mana);
    return Math.max(0, Math.round(ab.costPct * this.cs.base.mana) - this.tidesIdol) * (1 - (TALENT.naturalShapeshifter.cost[this.tal.naturalShapeshifter] || 0));
  }

  // Innervate changes the regeneration: the mana up to its start or end is counted at the old rate.
  setAura(id, ...args) { if (id === 'innervate') this.syncMana(); super.setAura(id, ...args); }
  expire(id, end) { if (id === 'innervate') this.syncMana(); super.expire(id, end); }

  // ---- combo points -------------------------------------------------------------------------------------

  addCombo(n, source) {
    const room = MAX_COMBO_POINTS - this.cp;
    if (n > room && this.started) this.review.cpWasted += n - room;
    this.cp = Math.min(MAX_COMBO_POINTS, this.cp + n);
    this.emit({ type: 'combo', amount: n, source, total: this.cp });
  }
  spendCombo() {
    const points = this.cp;
    this.cp = 0;
    this.emit({ type: 'combo', amount: -points, source: 'finisher', total: 0 });
  }

  // ---- stats (core hooks) ----------------------------------------------------------------------------------

  gcdFor() { return this.cat ? CAT_GCD : BEAR_GCD; }

  // Temporary Agility gives attack power in Cat Form, temporary Strength more with Heart of the Wild.
  ap() {
    const tmp = this.tempStats();
    const strMult = this.cat ? 1 + (TALENT.heartOfTheWild.str[this.tal.heartOfTheWild] || 0) : 1;
    return super.ap() + (tmp.agi * FORMS[this.form].apPerAgi + tmp.str * (strMult - 1) * this.cs.apPerStr) * this.c.statMult;
  }

  // Naturalist: all damage.
  applyDamageBonus(m) { return m * (1 + (TALENT.naturalist.dmg[this.tal.naturalist] || 0)); }
  threatMult() { return FORMS[this.form].threat; }
  // An ability's damage threatens for its threatPerDamage times the damage, with no flat part, from the Dec 4 class
  // tuning notes: Maul 1.2 (wowsims c045ecf maul.go), Lacerate's hit 1.5 and its ticks 2.3 (tickThreatPerDamage while
  // a bleed tick records; lacerate.go), Primal Bite 2.1 (primal_bite.go).
  threatOf(key, amount) {
    const ab = ABILITIES[key];
    return amount * ((this.recordingTick && ab?.tickThreatPerDamage) || ab?.threatPerDamage || 1);
  }
  // A spell's roll against a level 63 boss (17% miss less your hit), for Faerie Fire and Demoralizing Roar.
  spellLands() { return this.rng() >= Math.max(0, 0.17 - this.hitPct('mh') / 100); }
  // Barkskin: less damage taken.
  damageTakenMult() { return super.damageTakenMult() * (this.aura('barkskin') ? 1 - ABILITIES.barkskin.taken : 1); }
  // How fast you run (the world reads it): Dash in Cat Form, slower in Prowl.
  moveSpeedMult() {
    let m = 1;
    if (this.cat && this.aura('dash')) m *= 1 + ABILITIES.dash.speed;
    if (this.aura('prowl')) m *= 1 - ABILITIES.prowl.slow;
    return m;
  }
  // No swings in Prowl.
  swing(hand) {
    if (this.aura('prowl')) { this.mhNext = this.t + 0.1; return; }
    super.swing(hand);
  }
  breakProwl() {
    if (!this.aura('prowl')) return;
    this.dropAura('prowl');
    this.mhNext = Math.max(this.mhNext, this.t);
  }

  // A form cannot parry (no weapon in the paws).
  avoidance(attacker) { return { ...super.avoidance(attacker), parry: 0 }; }
  armorTakenMult() {
    this.c.armor = this.baseArmor - (this.aura('enrage') ? (1 - ENRAGE.armor) * this.enrageArmor : 0);
    return super.armorTakenMult();
  }

  // Rend and Tear (the target is assumed bleeding, as wowsims' assumeBleedActive), Savage Fury and Genesis on an ability.
  // Pounce's bleed ticks take Rend and Tear too, the bleed counting as the bleed on the target (wowsims 3fdca0a/bd9313d pounce.go).
  abilityMult(id, periodic = false) {
    let m = 1 + (TALENT.rendAndTear.dmg[this.tal.rendAndTear] || 0);
    if (periodic && GENESIS.has(id)) m *= 1 + (TALENT.genesis.periodic[this.tal.genesis] || 0);
    if (periodic && id === 'rake') m *= 1 + (TALENT.savageFury.periodic[this.tal.savageFury] || 0);
    else if (!periodic && SAVAGE_FURY.has(id)) m *= 1 + (TALENT.savageFury.dmg[this.tal.savageFury] || 0);
    const r = this.racialActive();
    if (r && r.damagePct && r.abilities && r.abilities.includes(id)) m *= 1 + r.damagePct / 100;
    return m;
  }

  // Natural Instinct raises the feral attacks' crit bonus; white swings crit for 200%.
  critMultiplier(yellow) { return yellow ? 1 + (1 + (TALENT.naturalInstinct.critBonus[this.tal.naturalInstinct] || 0)) : 2; }

  // ---- attacks -------------------------------------------------------------------------------------------

  // A yellow strike on a target: one roll for miss, dodge, parry and block, then the crit.
  feralStrike(id, raw, { target = this.target, ignoreArmor = false, noCrit = false, unavoidable = false } = {}) {
    const ab = ABILITIES[id];
    const outcome = this.rollYellow('mh', target, noCrit ? -1000 : 0, unavoidable);
    let dmg = 0;
    if (this.landed(outcome)) {
      dmg = raw() * this.abilityMult(id) + this.physDmgBonus();
      dmg *= this.damageMult() * (ignoreArmor ? 1 : this.armorMult(target));
      if (outcome === 'crit') dmg *= this.critMultiplier(true);
    }
    this.record(id, ab.name, dmg, outcome, target.i);
    this.afterMelee(outcome, target, { yellow: true, id });
    // Every cat and bear attack that lands rolls Windfury Totem, each Swipe target's hit too (wowsims 8f415b4: logs
    // show Shred, Rake, Ferocious Bite, Claw and bear Swipe rolling it); its strike never takes a queued Maul (91aeeee).
    if (this.landed(outcome)) this.maybeWindfury();
    return outcome;
  }

  // A bleed's ticks; they can crit (the rows' "periodic can crit"). A new one starts them again. The ticks run on a
  // chain, one scheduled at a time, so extendBleed can move the end: a tick every period while one fits before the end,
  // and an end between two ticks deals one more whole tick at the end (wowsims dot.go ExtendExpiry, EV-0306).
  bleed(target, key, ticks, period, tickDmg, { id = key, stacks = null } = {}) {
    const own = this.own(target);
    const token = Symbol(key);
    own[key] = token;
    own[`${key}End`] = this.t + ticks * period;
    own[`${key}Next`] = this.t + period;
    own[`${key}Period`] = period;
    own[`${key}Tick`] = () => {
      // A tick takes no flat physical damage: Gift of Arthas and Lacerations add nothing to it, and the bleed's dot
      // has no bonus coefficient for your own (wowsims 5d26e39 spell_result.go, EV-0154).
      let dmg = tickDmg() * this.abilityMult(id, true) * this.damageMult();
      const crit = this.rng() < Math.max(0, this.critPct() / 100 - this.tables.mh.critSuppression);
      if (crit) dmg *= this.critMultiplier(true);
      this.record(key, ABILITIES[id].name, dmg, crit ? 'crit' : 'hit', target.i);
    };
    if (stacks != null) own[`${key}Stacks`] = stacks;
    this.chainBleed(own, key);
  }

  // Schedules a bleed's next tick: its next period, or a short one at the end when the end comes first.
  chainBleed(own, key) {
    const token = own[key];
    const link = Symbol(key);
    own[`${key}Link`] = link;
    const end = own[`${key}End`], next = own[`${key}Next`];
    const at = next <= end + 1e-9 ? next : end;
    if (at <= this.t + 1e-9) return;
    this.schedule(at, () => {
      if (own[key] !== token || own[`${key}Link`] !== link) return;
      own[`${key}Tick`]();
      own[`${key}Next`] = at + own[`${key}Period`];
      if (at < own[`${key}End`] - 1e-9) this.chainBleed(own, key);
    });
  }

  // Lets a running bleed last `by` longer, with at most `longest` left after it; its tick timer stays (wowsims dot.go
  // ExtendExpiry). An ended bleed stays down.
  extendBleed(target, key, by, longest) {
    const own = this.own(target);
    if (!own[key] || !(own[`${key}End`] > this.t + 1e-9)) return;
    own[`${key}End`] = this.t + Math.min(own[`${key}End`] - this.t + by, longest);
    this.chainBleed(own, key);
  }

  // Lacerate's bleed: a tick every period from the first application while the bleed runs (a tick at its end still
  // lands), each for the stacks at the tick. A dose moves lacerateEnd and lacerateStacks and keeps the chain.
  lacerateBleed(target, own, ab, stacks) {
    const token = Symbol('lacerate');
    own.lacerate = token;
    own.lacerateEnd = this.t + ab.duration;
    own.lacerateStacks = stacks;
    const tick = (at) => this.schedule(at, () => {
      if (own.lacerate !== token || at > own.lacerateEnd + 1e-9) return;
      let dmg = ab.tick * own.lacerateStacks * this.abilityMult('lacerate', true) * this.damageMult(); // no flat damage on a tick (wowsims 5d26e39)
      const crit = this.rng() < Math.max(0, this.critPct() / 100 - this.tables.mh.critSuppression);
      if (crit) dmg *= this.critMultiplier(true);
      this.recordingTick = true; // the ticks' own threat multiplier (threatOf)
      this.record('lacerate', ab.name, dmg, crit ? 'crit' : 'hit', target.i);
      this.recordingTick = false;
      tick(at + ab.period);
    });
    tick(this.t + ab.period);
  }

  // Omen of Clarity on a landed hit: 2 procs per minute at the paw's speed, Maul too, 10 s apart. Blood Frenzy on a crit.
  afterProcs(outcome, target, { yellow = false, id = null } = {}) {
    if (!this.landed(outcome)) return;
    // Maul rolls the full chance (wowsims d4aaa75 omen_of_clarity.go: 46.5 of 431 Mauls on build 70862, 10.8%).
    if ((this.icd.omen || 0) <= this.t && this.rng() < OMEN.ppm * this.c.mh.speed / 60) {
      this.icd.omen = this.t + OMEN.icd;
      this.setAura('clearcasting', OMEN.duration);
    }
    if (outcome === 'crit' && this.tal.bloodFrenzy && this.rng() < TALENT.bloodFrenzy.chance[this.tal.bloodFrenzy]) {
      if (!this.cat) this.addRage(TALENT.bloodFrenzy.rage, 'Blood Frenzy');
      else if (yellow && ABILITIES[id] && ABILITIES[id].builder) this.addCombo(1, 'Blood Frenzy');
    }
  }

  // Bear: rage from white hits (sim/core/rage.go, the two-hand factor, druid.go BearRageIsTwoHanded), Windfury Totem's
  // strike's too (SpellFlagCountsAsSwing, wowsims 91aeeee).
  onWhiteHit(hand, outcome) { this.swingRage(hand, outcome); }
  swingRage(hand, outcome) {
    if (this.cat) return;
    const swingRage = RAGE.hitFactor * this.c.mh.speed;
    let rage = swingRage * RAGE.twoHandMultiplier;
    if (outcome === 'crit') rage *= 1 + RAGE.critBonus; // the whole swing's rage, two-hand factor included
    this.addRage(rage, 'Main Hand');
  }
  onDamageTaken(amount) {
    if (this.cat) return;
    this.review.rageFromDamage += DAMAGE_TAKEN_RAGE * amount;
    this.addRage(DAMAGE_TAKEN_RAGE * amount, 'damage taken');
  }

  // Maul replaces the next main-hand swing.
  replaceSwing() {
    if (!this.because('maul', () => this.maul())) return false;
    this.onSwing(null, this.target);
    return true;
  }

  // The queued Maul goes off on a main-hand attack (a swing or an extra attack). False
  // when none is queued or there is no rage for it.
  maul() {
    if (this.queued !== 'maul') return false;
    this.queued = null;
    this.emit({ type: 'queue', id: null });
    const cost = this.cost('maul');
    if (this.rageNow < cost || this.cat) return false;
    this.payCost('maul');
    this.stats.casts.push({ t: this.t, id: 'maul' });
    this.review.mauls++;
    const ab = ABILITIES.maul;
    const o = this.feralStrike('maul', () => (ab.base + this.weaponDamage('mh', false)) * ab.weapon);
    if (!this.landed(o)) this.refund(cost); // a landed Maul rolls Windfury Totem in feralStrike
    return true;
  }

  // ---- abilities: rules ------------------------------------------------------------------------------------

  // The form's resource an ability costs: talents, Clearcasting (free).
  cost(id) {
    const ab = ABILITIES[id];
    if (!ab || !ab.cost) return 0;
    if (this.aura('clearcasting') && CLEARCASTING.has(id)) return 0;
    let cost = ab.cost;
    const t = this.tal;
    if (FEROCITY_ENERGY.has(id)) cost -= TALENT.ferocity.energy[t.ferocity] || 0;
    if (FEROCITY_RAGE.has(id)) cost -= TALENT.ferocity.rage[t.ferocity] || 0;
    if (id === 'shred') cost -= TALENT.shreddingAttacks.shred[t.shreddingAttacks] || 0;
    if (id === 'lacerate') cost -= TALENT.shreddingAttacks.lacerate[t.shreddingAttacks] || 0;
    for (const x of this.costIdols) if (x.abilities.has(id)) cost -= x.cost;
    if (this.aura('poised') && POISED.abilities.has(id)) cost -= POISED.energy;
    const r = this.racialActive();
    if (r && r.costPct && r.abilities && r.abilities.includes(id)) cost *= 1 + r.costPct / 100;
    return Math.max(0, cost);
  }

  cooldownFor(id) {
    const ab = ABILITIES[id];
    if (id === 'shiftingPower') return ab.cd - this.idolCd;
    return ab.cd || 0;
  }

  blocker(id) {
    const ab = ABILITIES[id];
    if (!ab) return 'Unknown ability';
    if (this.over) return 'The fight is over';
    if (ab.talent && !this.tal[ab.talent]) return `${ab.name} is not talented`;
    if (ab.form && ab.form !== this.form) return `Must be in ${FORMS[ab.form].name}`;
    if (ab.item) {
      const use = this.c.uses[ab.item];
      if (!use) return `No ${ab.name.toLowerCase()} with a use effect`;
      if (use.oncePerFight && this.used[id]) return 'Only one potion per fight';
    }
    if (ab.racial && !this.racial.active) return 'Your race has no offensive racial';
    if (ab.melee) {
      if (!this.inMelee()) return 'Out of range';
      if (!this.geo.facing) return 'You are facing the wrong way!';
    }
    if (ab.behind && this.geo.inFront[this.primary]) return 'You must be behind your target';
    if (ab.prowl && !this.aura('prowl')) return 'You must be in Prowl';
    if (id === 'prowl' && this.started) return "Can't do that while in combat";
    if (id === 'prowl' && this.aura('prowl')) return 'Already active';
    if ((id === 'feralCharge' || id === 'feralChargeCat') && (this.geo.dist[this.primary] < ab.minRange || this.geo.dist[this.primary] > ab.maxRange)) return this.geo.dist[this.primary] < ab.minRange ? 'Target too close' : 'Out of range';
    if (ab.finisher && this.cp <= 0) return 'That ability requires combo points';
    if (id === 'maul' && this.queued === 'maul') return 'Already queued';
    if (id === 'shiftingPower' && this.energy >= this.maxEnergy) return 'You are at full energy';
    if (id === 'innervate' && this.aura('innervate')) return 'Already active';
    if (this.cdLeft(id) > 0) return 'Ability is not ready yet';
    if (ab.gcd && this.gcdLeft() > 0) return 'Ability is not ready yet';
    if (this.mana < this.manaCost(id)) return 'Not enough mana';
    if (this.cat && this.energy < this.cost(id)) return 'Not enough energy';
    if (!this.cat && this.rageNow < this.cost(id)) return 'Not enough rage';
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
      // Prowl waits for the pull.
      if (id === 'prowl') { this.cast(id); return { ok: true }; }
      this.start();
    }
    // Maul again takes it off the next swing.
    if (id === 'maul' && this.queued === 'maul') {
      this.queued = null;
      this.emit({ type: 'queue', id: null });
      return { ok: true };
    }
    const reason = this.blocker(id);
    if (!reason) { this.cast(id); return { ok: true }; }
    const wait = this.readyIn(id);
    if (reason === 'Ability is not ready yet' && wait <= this.o.queueWindow) {
      this.pending = { id, at: this.t + wait };
      return { ok: true, queued: true };
    }
    // Pressed a little before there is energy for it: it goes off when there is.
    if (reason === 'Not enough energy') {
      const at = Math.max(wait, this.energyIn(this.cost(id)));
      if (at <= this.o.queueWindow) { this.pending = { id, at: this.t + at + 0.001 }; return { ok: true, queued: true }; }
    }
    return { ok: false, reason };
  }

  cancelQueue() {
    if (this.queued) { this.queued = null; this.emit({ type: 'queue', id: null }); }
  }

  // ---- abilities: what they do ---------------------------------------------------------------------------

  refund(cost) { if (cost > 0) this.gain(cost * REFUND_ON_MISS, 'refund'); }

  // Pays an ability's cost; Clearcasting is used up by an ability it makes free.
  payCost(id) {
    const cost = this.cost(id);
    const free = this.aura('clearcasting') && CLEARCASTING.has(id) && ABILITIES[id].cost;
    // A cast Clearcasting makes free keeps Poised, hit or avoided, for the next energy ability (wowsims b488fb6
    // poised.go: the spender skips a cast whose class flags match 16870's while Clearcasting is up; EV-0252).
    if (this.aura('poised') && POISED.abilities.has(id) && !free) this.dropAura('poised'); // its one charge
    if (free) this.dropAura('clearcasting');
    this.spendPower(cost, id);
    this.spendMana(this.manaCost(id));
    return cost;
  }

  cast(id) {
    const ab = ABILITIES[id];
    if (id === 'maul') {
      this.queued = 'maul';
      this.emit({ type: 'queue', id });
      return;
    }
    if (ab.gcd && this.started) this.gcdEnd = this.t + this.gcdFor(id);
    if (ab.cd) this.cds[id] = this.t + this.cooldownFor(id);
    const cost = this.payCost(id);
    this.stats.casts.push({ t: this.t, id });
    this.emit({ type: 'cast', id });
    if (ab.item) { this.useItem(id); return; }
    const target = this.target;
    if (!['prowl', 'dash', 'barkskin', 'racial'].includes(id)) this.breakProwl();

    switch (id) {
      case 'shred':
      case 'claw':
      case 'ravage':
      case 'primalBite': {
        // Ravage has no active defense: it misses or lands, never dodged, parried or blocked.
        const o = this.feralStrike(id, () => (ab.base + this.weaponDamage('mh', true)) * ab.weapon, { unavoidable: id === 'ravage' });
        if (ab.cp && this.landed(o)) this.addCombo(ab.cp, ab.name);
        if (!this.landed(o)) this.refund(cost);
        // Idol of Primal Attraction: a Shred with damage extends your Rake on the target (PRIMAL_ATTRACTION_IDOL).
        else if (id === 'shred' && this.rakeIdol) {
          const ext = PRIMAL_ATTRACTION_IDOL.extend + (this.cond.creature === 'demon' ? PRIMAL_ATTRACTION_IDOL.demon : 0);
          this.extendBleed(target, 'rake', ext, ABILITIES.rake.duration);
        }
        break;
      }
      case 'rake': {
        // The first hit ignores armor and gains its share of attack power (wowsims 0384d8f rake.go); the bleed ticks on
        // the attack power at each tick.
        const o = this.feralStrike(id, () => ab.base + ab.hitApCoef * this.ap(), { ignoreArmor: true });
        if (this.landed(o)) {
          this.bleed(target, 'rake', ab.duration / ab.period, ab.period, () => ab.tick + ab.apCoef * this.ap());
          this.addCombo(ab.cp, ab.name);
        } else this.refund(cost);
        break;
      }
      case 'rip': {
        // A hit roll only; the combo points are taken now, the attack power at each tick (the fifth point counts as the
        // fourth for it).
        const o = this.rollYellow('mh', target, -1000);
        if (!this.landed(o)) { this.record(id, ab.name, 0, o, target.i); this.refund(cost); this.afterMelee(o, target, { yellow: true, id }); break; }
        const points = this.cp;
        this.bleed(target, 'rip', ab.ticks + this.ripIdolTicks, ab.period, () => ab.tick + ab.perPoint * points + ab.apPerPoint * Math.min(points, ab.maxApPoints) * this.ap());
        this.spendCombo();
        this.afterMelee(o, target, { yellow: true, id });
        this.maybeWindfury(); // the landed cast rolls Windfury Totem (wowsims 8f415b4)
        break;
      }
      case 'ferociousBite': {
        // The extra energy and the combo points are spent only when it lands; Predatory Discipline keeps the energy (and
        // the damage for it).
        const points = this.cp;
        const extra = this.energy;
        const o = this.feralStrike(id, () => Math.round(ab.base * (1 + (this.rng() - 0.5) * ab.variance)) /* whole number: spelldata/effect.go RollAt, wowsims ff8c769 */ + points * (ab.perPoint + ab.apPerPoint * this.ap()) + extra * ab.perEnergy);
        if (this.landed(o)) {
          if (!this.tal.predatoryDiscipline) this.spendPower(extra, id);
          this.spendCombo();
        } else this.refund(cost); // 80% of the base energy back (wowsims 0384d8f ferocious_bite.go refundOnMiss)
        break;
      }
      case 'lacerate': {
        // The hit deals 10% paw damage per stack after the cast, counting the one it adds (1:2:3:4:5 in game, so a
        // first Lacerate hits for 10%; wowsims 8f01b86/2666012 lacerate.go).
        // The rank's cast is what misses, is dodged or parried (no refund past the miss's); the weapon hit (414647)
        // follows a landed cast and rolls only crit. Natural Instinct's mask now covers its class flags as well as the
        // ticks', so both crit with the talent's crit damage (wowsims 2dd480e lacerate.go, build 70862 hotfixes).
        // A dose on a running bleed keeps its tick grid from the first application, and the bleed ends its duration
        // after the latest dose; the ticks deal the stacks at the tick (wowsims 34640fa lacerate.go dot.Refresh).
        const own = this.own(target);
        const stacks = Math.min(ab.maxStacks, (own.lacerateEnd > this.t ? own.lacerateStacks || 0 : 0) + 1);
        const cast = this.rollYellow('mh', target, -1000);
        if (!this.landed(cast)) { this.record(id, ab.name, 0, cast, target.i); this.refund(cost); this.afterMelee(cast, target, { yellow: true, id }); break; }
        const o = this.rng() < Math.max(0, this.critPct() / 100 - this.tables.mh.critSuppression) ? 'crit' : 'hit';
        let dmg = this.weaponDamage('mh', false) * ab.perStack * stacks * this.abilityMult(id) + this.physDmgBonus();
        dmg *= this.damageMult() * this.armorMult(target) * (o === 'crit' ? this.critMultiplier(true) : 1);
        this.record(id, ab.name, dmg, o, target.i);
        this.afterMelee(o, target, { yellow: true, id });
        this.maybeWindfury(); // the landed cast rolls Windfury Totem (wowsims 8f415b4)
        if (own.lacerateEnd > this.t) {
          own.lacerateEnd = this.t + ab.duration;
          own.lacerateStacks = stacks;
        } else this.lacerateBleed(target, own, ab, stacks);
        break;
      }
      case 'swipe': {
        for (const t of [target, ...this.others(this.meleeReach()).slice(0, ab.targets - 1)]) {
          this.feralStrike(id, () => ab.base + ab.apCoef * this.ap(), { target: t });
        }
        break;
      }
      case 'pounce': {
        // No Active Defense: the cast is never dodged, parried or blocked, but it can miss. A missed cast stuns nothing,
        // awards no combo point, applies no bleed and refunds 80% of its cost (wowsims 34640fa pounce.go). A landed cast
        // always stuns (nothing to a boss) and awards the combo point. The bleed rolls its own miss and dodge, and an
        // avoided bleed refunds nothing; its ticks take 2.5% of attack power each, read at the tick (wowsims
        // 7aa7287/4f35296 pounce.go, override APCoefPeriodic 0.025).
        const cast = this.rollYellow('mh', target, -1000, true);
        if (!this.landed(cast)) { this.record(id, ab.name, 0, cast, target.i); this.refund(cost); this.afterMelee(cast, target, { yellow: true, id }); break; }
        this.addCombo(ab.cp, ab.name);
        this.maybeWindfury(); // the landed cast rolls Windfury Totem (wowsims 8f415b4)
        const o = this.rollYellow('mh', target, -1000);
        if (this.landed(o)) this.bleed(target, 'pounce', ab.duration / ab.period, ab.period, () => ab.tick + ab.apCoef * this.ap());
        else this.record(id, ab.name, 0, o, target.i);
        this.afterMelee(o, target, { yellow: true, id });
        break;
      }
      case 'faerieFire': {
        if (!this.spellLands()) { this.record(id, ab.name, 0, 'miss', target.i); break; }
        // A landed cast in Bear or Dire Bear Form threatens for twice your level, which the form raises; in Cat Form and
        // caster form for none (wowsims 3c804ec faerie_fire.go).
        if (!this.cat) this.addThreat(id, ab.name, target.i, ab.bearThreatPerLevel * PLAYER_LEVEL);
        target.minorArmor = ab.armor;
        target.minorArmorEnd = this.t + ab.duration;
        break;
      }
      case 'prowl': this.setAura('prowl', Infinity); break;
      case 'dash': this.setAura('dash', ab.duration); break;
      case 'barkskin': // restarts the swing timer (wowsims d9dd5fd, EV-0334: 1,196 of 1,199 casts)
        this.setAura('barkskin', ab.duration);
        this.instantRestartsSwing(ab.spellId);
        break;
      case 'feralCharge': this.emit({ type: 'charge', target: this.primary }); break;
      // The world leaps you behind the target (arena.leapBehind).
      case 'feralChargeCat': this.emit({ type: 'leap', target: this.primary }); break;
      case 'frenziedRegeneration': {
        this.setAura('frenziedRegeneration', ab.duration);
        for (let k = 1; k <= ab.duration; k++) {
          this.schedule(this.t + k, () => {
            if (this.cat || !this.aura('frenziedRegeneration')) return;
            const rage = Math.min(this.rageNow, ab.rage);
            if (rage <= 0) return;
            this.spendPower(rage, id);
            this.selfHeal(rage * ab.healPerRage * this.maxHealth);
          });
        }
        break;
      }
      case 'demoralizingRoar': {
        for (const t of this.targets.filter((x) => !x.dead && this.geo.dist[x.i] <= ab.radius)) {
          if (!this.spellLands()) { this.record(id, ab.name, 0, 'miss', t.i); continue; }
          this.enc.addDemoShout(t, this.t, ab.duration, ab.apReduction);
          this.addThreat(id, ab.name, t.i, ab.threat);
        }
        break;
      }
      case 'shiftingPower': {
        const before = this.energyNow;
        this.addEnergy(ab.energy, ab.name);
        const alive = this.targets.filter((t) => !t.dead);
        const threat = (this.energyNow - before) * SHIFTING_POWER_THREAT_PER_ENERGY / this.threatMult() / alive.length;
        for (const t of alive) this.addThreat(id, ab.name, t.i, threat);
        break;
      }
      case 'enrage': {
        this.addRage(ENRAGE.now, ab.name);
        this.setAura('enrage', ENRAGE.duration);
        for (let i = 1; i <= ENRAGE.duration; i++) this.schedule(this.t + i, () => { if (!this.cat) this.addRage(this.enrageTick, ab.name); });
        break;
      }
      case 'innervate': this.setAura('innervate', ab.duration); break;
      case 'racial': {
        const r = this.racial.active;
        this.cds.racial = this.t + r.cd;
        this.setAura('racial', r.duration, 0, { name: r.name, icon: r.icon });
        break;
      }
      default: break;
    }
  }

  // ---- the pull, the review ---------------------------------------------------------------------------------

  onStart() {
    this.energyAt = this.t;
    this.manaAt = this.t;
  }

  trackReview(newT) {
    if (newT <= this.t || !this.started || !this.cat) return;
    const own = this.own(this.target);
    if (!(own.ripEnd > this.t)) this.review.ripDown += newT - this.t;
  }
}
