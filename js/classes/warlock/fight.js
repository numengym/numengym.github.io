// The Warlock on the shared caster (classes/caster.js: mana with the five-second rule, casts and channels): Shadow Bolt,
// Incinerate, Searing Pain, Soul Fire, Immolate and the shadow damage over time, the Banes and Curse of the Elements,
// Wrack, Conflagrate, Shadowburn, Life Tap, Soul Shards, the three trees' talents, and the demon fighting beside you
// (the Succubus's swings and Lash of Pain, the Imp's Firebolt) or given up to Demonic Sacrifice. Formulas follow
// wowsims/forever sim/warlock/*.go.
import {
  ABILITIES, AGONIZING_FLAMES, AURAS, BANE_CAST, DESTRUCTION, IMPROVED_DRAINS, INFERNAL, MALEVOLENCE, NIGHTFALL, PETS, PET_AUTO_ATTACK, SACRIFICE, SHADOW_DOTS, SHADOW_MASTERY_DIRECT,
  AFFLICTION_DOTS, CURSES, SOUL_SHARDS, SPELL_CRIT_BONUS, SPELL_MISS, TALENT, parseTalents,
} from '../../data/warlock.js';
import { RATING } from '../../data/warrior.js';
import { CasterFight } from '../caster.js';
import { LEVEL_DAMAGE_MULT } from '../../engine/target.js';

const PET_CRIT_SUPPRESSION = 0.03; // a level 63 boss, as your melee
const PET_MELEE = { miss: 0.08, dodge: 0.065, glance: 0.4, glanceMult: 0.65 };
const ORC_COMMAND = 1.05; // Orc: your demons deal 5% more (sim/core/racials.go applyCommand)
const SUCCUBUS_START = 1; // the Succubus walks in from your side before its first swing
const DEMON_SPEED = 7; // yards a second, walking back in after a recall
const PET_AUTOCAST_STEP = 0.81; // a demon's autocast picks only on the fight's 0.81 s steps (wowsims 2ea3736/da4c237 core/pet.go PetAutocastStep, warlock pets.go ExecuteCustomRotation, EV-0187)
const PET_HEARTBEAT = 5.25; // the pet heartbeat, in seconds (sim/core/constants.go PetUpdateInterval)

// Intensity (wowsims/forever 18135): Destruction spells (Shadow Bolt and the fire ones) are pushed back 23/47/70% less;
// Fel Concentration (17783): the drains lose 23/47/70% less of their channel.
const PUSHBACK_RANKS = [0, 0.23, 0.47, 0.7];
const DRAINS = new Set(['drainLife', 'drainSoul', 'drainMana']);

// The demon's own damage and the Infernal's (Bane of Havoc does not share it).
const DEMON_KEYS = new Set(['petMelee', 'infernalMelee', 'infernalLanding', 'infernalImmolation', ...Object.values(PETS).map((p) => p.spell && p.spell.id).filter(Boolean)]);

export class WarlockFight extends CasterFight {
  pushbackResist(c) {
    const ab = this.A[c.id] || {};
    if (DRAINS.has(c.id)) return PUSHBACK_RANKS[this.tal.felConcentration || 0] || 0;
    // Intensity's class mask (18135) does not hold Inferno's (1122).
    return (ab.school === 'fire' && c.id !== 'inferno') || c.id === 'shadowBolt' ? PUSHBACK_RANKS[this.tal.intensity || 0] || 0 : 0;
  }
  static ABILITIES = ABILITIES;
  static AURA_NAMES = Object.fromEntries(Object.entries(AURAS).map(([id, a]) => [id, a.name]));
  // Cooldown On Event (wowsims 7f061eb, EV-0346): Amplify Curse 18288's 3 min (sim/warlock/talents_affliction.go) start their cooldown when the buff ends.
  static COOLDOWN_ON_EVENT = { amplifyCurse: 'amplifyCurse' };
  static PREPULL = new Set([]);

  constructor(sheet, opts, rng = Math.random, encounter = null) {
    super(sheet, opts, rng, encounter);
    const t = this.tal = parseTalents(sheet.talents);
    this.initMana(0, (this.racial.maxRageMult || 1) * (1 + (TALENT.felVitality.mana[t.felVitality] || 0)));
    this.shards = SOUL_SHARDS;
    // The demon out, and the one given up before the fight (Demonic Sacrifice; without Demonic Pact no demon is out).
    const o = sheet.classOptions || {};
    let summon = o.summon || null;
    let sacrificed = t.demonicSacrifice ? o.sacrificedDemon || null : null;
    if (sacrificed && !t.demonicPact) summon = null;
    if (sacrificed && sacrificed === summon) sacrificed = null;
    this.sacrificed = sacrificed;
    this.pet = summon && PETS[summon] ? this.makePet(summon) : null;
    this.infernal = null; // Inferno's Infernal while it is out: { target, end, loop }
  }

  get petOut() { return !!this.pet; }

  // The demon you can pick (Character tab), or none.
  static PET_CHOICES = { option: 'summon', label: 'Demon', options: Object.entries(PETS).map(([k, p]) => [k, p.name]) };

  // The demon a character has out, for the pet bar before a fight: none when it was given up without Demonic Pact.
  static petKind(sheet) {
    const t = parseTalents(sheet.talents);
    const o = sheet.classOptions || {};
    const summon = o.summon && PETS[o.summon] ? o.summon : null;
    const sacrificed = t.demonicSacrifice ? o.sacrificedDemon || null : null;
    return sacrificed && !t.demonicPact ? null : summon;
  }

  // ---- stats ---------------------------------------------------------------------------------------------

  // Demonic Knowledge with a demon out; Blood Fury raises spell damage too, each school's included (wowsims db94c39, EV-0238).
  spellPower(school) {
    let sp = (this.c.spellPower || 0) + ((this.c.schoolPower || {})[school] || 0) + this.tempStats().spellPower;
    if (this.petOut) sp += 60 * (TALENT.demonicKnowledge.spellPowerPerLevel[this.tal.demonicKnowledge] || 0);
    const r = this.racialActive();
    if (r && r.apMult) sp *= r.apMult;
    return sp;
  }

  // Suppression: spell hit.
  // ab: a binary spell's miss also falls with Spell Piercing (CasterFight binaryMissCut).
  hitChance(_school, ab) {
    const hit = (this.c.spellHitPct || 0) + this.tempStats().hitRating / RATING.hit + (TALENT.suppression.hitPct[this.tal.suppression] || 0)
      + this.binaryMissCut(ab);
    return 1 - Math.max(0, SPELL_MISS - hit / 100);
  }

  spellCrit() {
    let crit = this.baseCritPct + this.tempStats().critRating / RATING.crit + this.tempStats().critPct + this.lowHealthCrit();
    crit += this.tempStats().int * this.cs.critPerInt * (this.c.statMult || 1);
    const r = this.racialActive();
    if (r && r.critPct) crit += r.critPct;
    return crit;
  }
  // A Spellstone's cast speed (A_MOD_CASTING_SPEED_NOT_STACK).
  applyHasteBonus(h) { return h * (1 + (this.c.castSpeedPct || 0) / 100); }
  critChance(id) {
    let crit = this.spellCrit();
    const t = this.tal;
    if (MALEVOLENCE.has(id)) crit += TALENT.malevolence.critPct[t.malevolence] || 0;
    if (id === 'searingPain') crit += TALENT.agonizingFlames.searingCrit[t.agonizingFlames] || 0;
    if (id === 'conflagrate') crit += TALENT.fireAndBrimstone.conflagrateCrit[t.fireAndBrimstone] || 0;
    return Math.min(1, crit / 100);
  }

  // Ruin doubles the Destruction spells' crit bonus, Pandemic the shadow damage over time's.
  critMult(id, periodic) {
    let bonus = 0;
    if (DESTRUCTION.has(id)) bonus = TALENT.ruin.critBonus[this.tal.ruin] || 0;
    else if (periodic && SHADOW_DOTS.has(id)) bonus = TALENT.pandemic.critBonus[this.tal.pandemic] || 0;
    return 1 + SPELL_CRIT_BONUS * (1 + bonus);
  }

  // Your damage multipliers on a spell: the talents', your Curse of the Elements and Shadow Vulnerability on the
  // target, Demonic Sacrifice, Master Demonologist and Soul Link with the demon out, Shadow and Flame,
  // Decimation, the racial.
  spellMult(id, school, target, periodic = false) {
    const t = this.tal;
    const own = this.own(target);
    let m = this.damageMult();
    if (!periodic && SHADOW_MASTERY_DIRECT.has(id)) m *= 1 + (TALENT.shadowMastery.direct[t.shadowMastery] || 0);
    if (periodic && SHADOW_DOTS.has(id)) m *= 1 + (TALENT.shadowMastery.dot[t.shadowMastery] || 0);
    if (periodic && IMPROVED_DRAINS.has(id)) m *= 1 + (TALENT.improvedDrains.dmg[t.improvedDrains] || 0);
    if (periodic && id === 'corruption') m *= 1 + (TALENT.improvedCorruption.dot[t.improvedCorruption] || 0);
    if (periodic && id === 'baneOfAgony') m *= 1 + (TALENT.improvedBaneOfAgony.dot[t.improvedBaneOfAgony] || 0);
    if (AGONIZING_FLAMES.has(id) && (!periodic || id === 'immolate')) m *= 1 + (TALENT.agonizingFlames[periodic ? 'dot' : 'dmg'][t.agonizingFlames] || 0);
    if (!periodic && id === 'immolate') m *= 1 + (TALENT.aftermath.immolate[t.aftermath] || 0);
    if (id === 'incinerate' && own.immolateEnd > this.t) m *= 1 + ABILITIES.incinerate.immolateBonus;
    // Decimation's damage bonus (effect 4) counts at any target health; only its buff waits for 35% (wowsims a59fa0f, EV-0232).
    if (id === 'shadowBolt' || id === 'searingPain') m *= 1 + (TALENT.decimation.dmg[t.decimation] || 0);
    m *= this.schoolMult(school, target);
    const r = this.racialActive();
    if (r && r.damagePct && r.abilities && r.abilities.includes(id)) m *= 1 + r.damagePct / 100;
    return m;
  }

  // What raises all of your damage of a school: the curse, Shadow Vulnerability, the sacrifice, the demon out, Shadow
  // and Flame.
  schoolMult(school, target) {
    const t = this.tal;
    const own = this.own(target);
    let m = 1;
    m *= (1 + Math.max(own.coeEnd > this.t ? ABILITIES.curseOfElements.dmg : 0, this.enc.raid.spellDmgTaken || this.c.raidSpellDmgTaken || 0)) * this.spellVulnMult(target);
    if (school === 'shadow' && own.isbEnd > this.t) m *= 1 + (TALENT.improvedShadowBolt.shadow[t.improvedShadowBolt] || 0);
    return m * this.casterSchoolMult(school);
  }
  // The caster's own part of schoolMult, no debuff on a target: the sacrifice, the demon out, Shadow and Flame.
  casterSchoolMult(school) {
    const t = this.tal;
    let m = 1;
    const sac = this.sacrificed && SACRIFICE[this.sacrificed];
    if (sac && sac.school === school) m *= 1 + sac.dmg;
    if (this.pet) {
      if (this.pet.school === school) m *= 1 + (TALENT.masterDemonologist.dmg[t.masterDemonologist] || 0);
      if (t.soulLink) m *= 1 + TALENT.soulLink.dmg;
    }
    const buff = TALENT.shadowAndFlame.buff[t.shadowAndFlame] || 0;
    if (school === 'shadow' && this.aura('shadowAndFlameShadow')) m *= 1 + buff;
    if (school === 'fire' && this.aura('shadowAndFlameFire')) m *= 1 + buff;
    return m;
  }

  // ---- casting -------------------------------------------------------------------------------------------

  castTime(id) {
    const ab = ABILITIES[id];
    if (!ab || !ab.castTime) return 0;
    const t = this.tal;
    let ct = ab.castTime;
    if (BANE_CAST.has(id)) ct -= TALENT.bane.cast[t.bane] || 0;
    if (id === 'soulFire') {
      ct -= TALENT.bane.soulFire[t.bane] || 0;
      if (this.aura('decimation')) ct *= 1 - (TALENT.decimation.soulFireCast[t.decimation] || 0);
    }
    if (id === 'corruption') ct -= TALENT.improvedCorruption.cast[t.improvedCorruption] || 0;
    if (id === 'shadowBolt' && this.aura('shadowTrance')) ct = 0;
    return Math.max(0, ct / this.hasteMult());
  }

  cost(id) {
    const ab = ABILITIES[id];
    if (!ab || !(ab.cost || ab.costPct)) return 0;
    let cost = ab.costPct ? Math.round(ab.costPct * this.cs.base.mana) : ab.cost;
    cost = this.whiteObsidianCost(id, cost); // a flat cut, before the percent mods (caster.js)
    if (DESTRUCTION.has(id)) cost *= 1 - (TALENT.cataclysm.cost[this.tal.cataclysm] || 0);
    const r = this.racialActive();
    if (r && r.costPct && r.abilities && r.abilities.includes(id)) cost *= 1 + r.costPct / 100;
    return Math.max(0, cost);
  }

  cooldownBonus(id, cd) {
    if (id === 'soulFire') return cd * (1 - (TALENT.decimation.soulFireCd[this.tal.decimation] || 0));
    return cd;
  }

  needsShard(id) { return ABILITIES[id].shard && !(id === 'soulFire' && this.aura('decimation')); }

  classBlocker(id) {
    if (this.needsShard(id) && this.shards <= 0) return 'You have no Soul Shards';
    if (id === 'conflagrate' && !(this.own(this.target).immolateEnd > this.t)) return 'Requires your Immolate on the target';
    if (id === 'amplifyCurse' && this.aura('amplifyCurse')) return 'Already active';
    return null;
  }

  completeCast(c) {
    const id = c.id;
    const ab = ABILITIES[id];
    this.spendMana(this.cost(id), id);
    switch (id) {
      case 'lifeTap': return this.lifeTap();
      case 'amplifyCurse': this.setAura('amplifyCurse', ab.duration); return;
      case 'racial': {
        const r = this.racial.active;
        this.cds.racial = this.t + r.cd;
        this.setAura('racial', r.duration, 0, { name: r.name, icon: r.icon });
        return;
      }
      default: break;
    }
    if (!ab.spell) return;
    if (this.needsShard(id)) this.shards--;
    if (id === 'inferno') { this.inferno(this.target); return; }
    // Shadow Trance is spent by the instant Shadow Bolt it made.
    if (id === 'shadowBolt' && c.instant && this.aura('shadowTrance')) this.dropAura('shadowTrance');
    const target = this.target;
    if (this.rng() >= this.hitChance(ab.school, ab)) {
      this.record(id, ab.name, 0, 'miss', target.i); // a miss leaves Amplify Curse up (wowsims talents_affliction.go 3f3ab5f, EV-0200)
      return;
    }
    this.judgementOfWisdom();
    const own = this.own(target);
    // A curse takes the place of your other curse on the target.
    if (ab.curse) {
      for (const key of Object.values(CURSES)) own[key] = 0;
      own[CURSES[id]] = this.t + ab.duration;
      if (id === 'curseOfRecklessness') { target.minorArmor = ab.armor; target.minorArmorEnd = own.corEnd; }
      if (id === 'curseOfWeakness') { target.weakness = ab.weakness; target.weaknessEnd = own.cowEnd; }
      return;
    }
    if (id === 'baneOfHavoc') { this.applyHavoc(target); return; }
    if (ab.base) this.directHit(id, target);
    if (ab.dot) this.applyDot(id, target);
    // What landing does: Decimation below 35%, Demonic Brand, Conflagrate's Immolate, Shadow and Flame.
    if ((id === 'shadowBolt' || id === 'searingPain') && this.tal.decimation && this.healthPct() <= TALENT.decimation.below) {
      this.setAura('decimation', TALENT.decimation.duration);
    }
    if (id === 'searingPain' && this.tal.demonicBrand) {
      own.brandCharges = TALENT.demonicBrand.charges[this.tal.demonicBrand];
      own.brandEnd = this.t + TALENT.demonicBrand.duration;
    }
    if (id === 'conflagrate') {
      if (this.rng() >= (TALENT.shadowAndFlame.keepImmolate[this.tal.shadowAndFlame] || 0)) { own.immolate = null; own.immolateEnd = 0; }
      if (this.tal.shadowAndFlame) this.setAura('shadowAndFlameShadow', TALENT.shadowAndFlame.duration);
    }
    if (id === 'shadowburn' && this.tal.shadowAndFlame) {
      this.setAura('shadowAndFlameFire', TALENT.shadowAndFlame.duration);
      if (this.rng() < TALENT.shadowAndFlame.keepImmolate[this.tal.shadowAndFlame]) this.shards = Math.min(this.shards + 1, SOUL_SHARDS); // the shard back; you carry 32 at most (wowsims bca2a2e)
    }
  }

  // A direct hit (its hit already rolled). Improved Shadow Bolt: a Shadow Bolt crit makes the target vulnerable.
  directHit(id, target) {
    const ab = ABILITIES[id];
    const base = ab.base * (1 + (this.rng() - 0.5) * (ab.variance || 0));
    // The spell power share rolls apart from the base (BonusRoll, wowsims 9f3117c, EV-0267).
    let dmg = (base + this.spellPower(ab.school) * ab.coef * this.bonusRoll(ab.variance || 0)) * this.spellMult(id, ab.school, target);
    const crit = this.rng() < this.critChance(id);
    if (crit) dmg *= this.critMult(id, false);
    this.record(id, ab.name, dmg, crit ? 'crit' : 'hit', target.i);
    if (crit && id === 'shadowBolt' && this.tal.improvedShadowBolt) this.own(target).isbEnd = this.t + TALENT.improvedShadowBolt.duration;
  }

  // The damage over time (ticks can crit); a new one starts it again. Bane of Agony ramps by thirds of its duration
  // (the third the tick's time since it landed falls in, wowsims agony.go b83ad3f) and takes Amplify Curse; a Bane
  // takes the other off the target. The spell power is read when it lands, Bane of Agony's at each tick (the Nov 3
  // patch notes, wowsims agony.go 495d6d7). The ticks are scheduled one at a time on the dot's own grid; Wrack adds its
  // half points beside them (queueHalfPoint).
  applyDot(id, target) {
    const ab = ABILITIES[id];
    const own = this.own(target);
    if (ab.bane) this.dropOtherBanes(id, target);
    let amp = 1;
    if (id === 'baneOfAgony' && this.aura('amplifyCurse')) { amp = TALENT.amplifyCurse.mult; this.dropAura('amplifyCurse'); }
    const d = {
      id, target, start: this.t, end: this.t + ab.dot.period * ab.dot.ticks, normal: ab.dot.period, period: ab.dot.period,
      due: 0, gen: 0, share: this.spellPower(ab.school) * ab.dot.coef, amp,
    };
    own[id] = d;
    own[`${id}End`] = d.end;
    this.scheduleDotTick(d, d.start + d.period);
  }

  // The next tick of a dot, due at the time given.
  scheduleDotTick(d, due) {
    d.due = due;
    const gen = ++d.gen;
    this.schedule(due, () => { if (d.gen === gen) this.dotTick(d); });
  }
  // The dot's first point after now on its grid: its expiry less whole periods.
  nextDotPoint(d) {
    const rem = d.end - this.t;
    return d.end - (Math.ceil(rem / d.period - 1e-6) - 1) * d.period;
  }

  dotTick(d) {
    const { id, target } = d;
    const own = this.own(target);
    if (own[id] !== d) return;
    this.dotDamage(d);
    if (this.t >= d.end - 1e-9) { if (id === 'immolate') own.immolateEnd = this.t; return; }
    this.scheduleDotTick(d, this.nextDotPoint(d));
  }
  // One full tick of a dot: its own, or a half point Wrack adds.
  dotDamage(d) {
    const { id, target } = d;
    const ab = ABILITIES[id];
    const dur = d.end - d.start, el = this.t - d.start;
    const ramp = id === 'baneOfAgony' ? (3 * el <= dur + 1e-9 ? 0.5 : 3 * el <= 2 * dur + 1e-9 ? 1 : 1.5) : 1;
    const sp = id === 'baneOfAgony' ? this.spellPower(ab.school) * ab.dot.coef : d.share;
    let dmg = (ab.dot.tick * ramp + sp) * d.amp * this.spellMult(id, ab.school, target, true);
    const crit = this.rng() < this.critChance(id);
    if (crit) dmg *= this.critMult(id, true);
    this.record(id, ab.name, dmg, crit ? 'crit' : 'hit', target.i);
    if (NIGHTFALL.has(id)) this.rollNightfall();
  }

  // Wrack's channel c on its target: the half points of your Corruption, Siphon Life and Bane of Agony there (their grid
  // at period / (1 + 100%), on their expiry less whole half periods, periods rounded to the ms) tick too, in full, from
  // the channel's start up to its end; their own ticks never move (wowsims wrack.go 88c646b / 58574f1, PR 1286). A half
  // point is the lowest priority at its instant: a channel starting on one ticks it at once, one ending on it does not
  // (in game a channel lined up on the grid ticks one of its two edge points, here always the start's, EV-0085), and a
  // recast at the instant a channel ends ticks that point once, for the new channel.
  startWrack(c) {
    c.wrack = true;
    const own = this.own(c.target);
    for (const id of AFFLICTION_DOTS) {
      const d = own[id];
      if (!d || typeof d !== 'object' || !(d.end > this.t + 1e-9)) continue;
      this.queueHalfPoint(c, d, Math.floor((d.end - this.t) / this.halfPeriod(d) + 1e-6));
    }
  }
  halfPeriod(d) { return Math.round(d.normal / (1 + ABILITIES.wrack.speedup) * 1000) / 1000; }
  // Queues the dot's half point that lies `points` half periods before its expiry, or the one after it when that point is
  // one of the dot's own ticks.
  queueHalfPoint(c, d, points) {
    const fast = this.halfPeriod(d), end = d.end;
    const r = points * fast / d.normal;
    if (Math.abs(r - Math.round(r)) < 1e-6) points--;
    if (points <= 0) return;
    this.schedule(end - points * fast, () => {
      if (!c.wrack || this.casting !== c || this.t >= c.end - 1e-9) return;
      if (this.own(d.target)[d.id] !== d || d.end !== end) return;
      this.dotDamage(d);
      this.queueHalfPoint(c, d, points - 1);
    });
  }
  endWrack(c) {
    if (c) c.wrack = false; // its queued half points lapse
  }
  onChannelCancelled(c) {
    super.onChannelCancelled(c);
    this.endWrack(c);
  }
  // Shoot cuts a channel short without the clean-up hook (caster.js cast).
  cast(id) {
    const c = this.casting;
    const r = super.cast(id);
    if (c && c.wrack && this.casting !== c) this.endWrack(c);
    return r;
  }

  // A Bane takes your other Banes off the target.
  dropOtherBanes(id, target) {
    const own = this.own(target);
    for (const other of ['baneOfAgony', 'baneOfDoom', 'baneOfHavoc']) if (other !== id) { own[other] = null; own[`${other}End`] = 0; }
    if (id !== 'baneOfHavoc' && this.havocOn === target.i) this.havocOn = null;
  }

  // Bane of Havoc: on this target (off the one it was on) for 5 min; record() deals it its share of the rest.
  applyHavoc(target) {
    this.dropOtherBanes('baneOfHavoc', target);
    if (this.havocOn != null && this.havocOn !== target.i) {
      const was = this.own(this.targets[this.havocOn]);
      was.baneOfHavoc = null;
      was.baneOfHavocEnd = 0;
    }
    const own = this.own(target);
    own.baneOfHavoc = true;
    own.baneOfHavocEnd = this.t + ABILITIES.baneOfHavoc.duration;
    this.havocOn = target.i;
  }

  // Your damage to any other target: Bane of Havoc's target takes 15% of it as well (as dealt, nothing modifies it
  // again; your demon's does not count), less what the hit target's level takes off (LEVEL_DAMAGE_MULT; bane_of_havoc.go,
  // wowsims 36b17db).
  record(key, name, amount, outcome, target = 0, icon = null) {
    super.record(key, name, amount, outcome, target, icon);
    const h = this.havocOn;
    if (h == null || !(amount > 0) || target === h || key === 'baneOfHavoc' || DEMON_KEYS.has(key)) return;
    const t = this.targets[h];
    if (!t || t.dead || !(this.own(t).baneOfHavocEnd > this.t)) return;
    super.record('baneOfHavoc', ABILITIES.baneOfHavoc.name, amount * ABILITIES.baneOfHavoc.share * LEVEL_DAMAGE_MULT, 'hit', h);
  }

  // Nightfall: a Corruption, Wrack or drain tick can make the next Shadow Bolt instant.
  rollNightfall() {
    if (this.tal.nightfall && this.rng() < TALENT.nightfall.chance[this.tal.nightfall]) this.setAura('shadowTrance', TALENT.nightfall.duration);
  }

  // Life Tap: 424 + Spirit of health into mana (Improved Life Tap more); Demonic Energies gives the demon a share.
  lifeTap() {
    const amount = (ABILITIES.lifeTap.base + (this.c.spi || 0) + this.tempStats().spi) * (1 + (TALENT.improvedLifeTap.mana[this.tal.improvedLifeTap] || 0));
    this.addMana(amount, 'Life Tap');
    const share = TALENT.demonicEnergies.petShare[this.tal.demonicEnergies] || 0;
    if (this.pet && share) this.petMana(amount * share);
  }

  // Wrack, Drain Life, Drain Soul: a hit roll at the start (a miss ends it), then the ticks, more per affliction effect
  // on the target (Soul Siphon); Drain Life heals you. Hellfire and Rain of Fire roll on every enemy in the area each tick
  // instead; Hellfire burns you too.
  beginChannel(id) {
    const ab = ABILITIES[id];
    const target = this.target;
    this.spendMana(this.cost(id), id);
    if (!ab.radius) {
      if (this.rng() >= this.hitChance(ab.school, ab)) { this.record(id, ab.name, 0, 'miss', target.i); return; }
      this.judgementOfWisdom();
    }
    // Rain of Fire's cast lands a dummy on every enemy in its area as the channel starts, so Judgement of Wisdom on the
    // target rolls once; its waves and Hellfire's are procs Judgement of Wisdom never hears, and Hellfire's cast lands
    // on no enemy (wowsims 4a77492 / 539ce26, rain_of_fire.go / hellfire.go, EV-0116).
    else if (id === 'rainOfFire' && this.areaTargets(ab.radius, ab.ground).includes(target)) this.judgementOfWisdom();
    const period = this.channelPeriod(id);
    const c = { id, start: this.t, end: this.t + period * ab.ticks, channel: true, resets: false, target };
    this.casting = c;
    this.emit({ type: 'castStart', id, end: c.end });
    if (id === 'wrack') this.startWrack(c);
    for (let k = 1; k <= ab.ticks; k++) {
      this.schedule(this.t + period * k, () => {
        if (this.casting !== c) return;
        if (ab.radius) this.areaWave(id, ab);
        else {
          const effects = this.afflictions(target);
          const siphon = 1 + (TALENT.soulSiphon.perEffect[this.tal.soulSiphon] || 0) * effects;
          let dmg = (ab.tick + this.spellPower(ab.school) * ab.coef) * siphon * this.spellMult(id, ab.school, target, true);
          const crit = this.rng() < this.critChance(id);
          if (crit) dmg *= this.critMult(id, true);
          this.record(id, ab.name, dmg, crit ? 'crit' : 'hit', target.i);
          if (ab.heals) this.selfHeal(dmg * LEVEL_DAMAGE_MULT); // a leech heal loses the target's level share (core/health.go RegisterLeechHeal, wowsims 36b17db)
          if (NIGHTFALL.has(id)) this.rollNightfall();
        }
        if (k === ab.ticks) { this.endWrack(c); this.casting = null; this.emit({ type: 'castEnd', id }); }
      });
    }
  }

  // One wave of Hellfire (around you) or Rain of Fire (at your target): a hit roll and a crit on each enemy there.
  areaWave(id, ab) {
    const raw = ab.tick + this.spellPower(ab.school) * ab.coef;
    for (const t of this.areaTargets(ab.radius, ab.ground)) {
      if (this.rng() >= this.hitChance(ab.school, ab)) { this.record(id, ab.name, 0, 'miss', t.i); continue; }
      let dmg = raw * this.spellMult(id, ab.school, t);
      const crit = this.rng() < this.critChance(id);
      if (crit) dmg *= this.critMult(id, false);
      this.record(id, ab.name, dmg, crit ? 'crit' : 'hit', t.i);
    }
    // Hellfire's burn on you takes your Fire damage done modifiers and crits at your spell crit for the channel's crit
    // damage; the target's debuffs stay out, since you are the one burned (wowsims c3264dd, hellfire.go, EV-0229).
    if (ab.burnsYou) {
      let burn = raw * this.damageMult() * this.casterSchoolMult(ab.school);
      if (this.rng() < this.critChance(id)) burn *= this.critMult(id, false);
      this.takeDamage(burn, { school: ab.school, name: ab.name });
    }
  }
  // Haste does not shorten a warlock's channels: no row carries the attribute (wowsims talents_affliction.go).
  channelPeriod(id) { return ABILITIES[id].channel / ABILITIES[id].ticks; }

  // Your effects on the target that Soul Siphon counts: Corruption, Siphon Life and Bane of Agony, at most three (no
  // curse, no Bane of Doom: wowsims warlock.go AfflictionCount, aa89718).
  afflictions(target) {
    const own = this.own(target);
    let n = 0;
    for (const id of AFFLICTION_DOTS) if (own[id] && own[`${id}End`] > this.t) n++;
    return n;
  }

  // ---- the demon ------------------------------------------------------------------------------------------

  makePet(kind) {
    const p = PETS[kind];
    const mana = p.mana * (1 + (TALENT.felVitality.mana[this.tal.felVitality] || 0));
    return this.initPet({ kind, ...p, mana, maxMana: mana, manaAt: 0, mult: this.petMult() }, p.spell ? [p.spell.id] : []);
  }

  // The demon's own multiplier: Unholy Power, Soul Link, the Orc's Command.
  petMult() {
    let m = 1 + (TALENT.unholyPower.pet[this.tal.unholyPower] || 0);
    if (this.tal.soulLink) m *= 1 + TALENT.soulLink.dmg;
    if (this.c.race === 'RaceOrc') m *= ORC_COMMAND;
    return m;
  }

  // Your spell damage as the demon inherits it: the better of Shadow and Fire, with your spell damage against the target's
  // creature type (the sheet's and a buff's), as wowsims gives a demon since 47b9090 (pets.go inheritedPower, EV-0336).
  ownerSpellDamage() {
    const school = Math.max((this.c.schoolPower || {}).shadow || 0, (this.c.schoolPower || {}).fire || 0);
    return (this.c.spellPower || 0) + this.tempStats().spellPower + school;
  }
  // The demon's spell damage: a tenth of yours, and Demonic Knowledge's own.
  petSpellPower() {
    return this.ownerSpellDamage() * 0.1 + 60 * (TALENT.demonicKnowledge.spellPowerPerLevel[this.tal.demonicKnowledge] || 0);
  }

  // The demon's mana: its own regeneration is a share of your Intellect as mana per 5 sec.
  syncPetMana() {
    const p = this.pet;
    const dt = this.t - p.manaAt;
    if (dt > 0) p.mana = Math.min(p.maxMana, p.mana + dt * this.intellect() * p.mp5PerOwnerInt / 5);
    p.manaAt = this.t;
  }
  petMana(amount) { this.syncPetMana(); this.pet.mana = Math.min(this.pet.maxMana, this.pet.mana + amount); }
  petManaIn(need) {
    this.syncPetMana();
    const rate = this.intellect() * this.pet.mp5PerOwnerInt / 5;
    return this.pet.mana >= need ? 0 : rate > 0 ? (need - this.pet.mana) / rate : Infinity;
  }

  // The demon's damage multiplier against the target: its own, Master Demonologist, the curse.
  petDamageMult(school, target) {
    let m = this.pet.mult;
    if (school === this.pet.school) m *= 1 + (TALENT.masterDemonologist.dmg[this.tal.masterDemonologist] || 0);
    if (school !== 'physical') m *= (1 + Math.max(this.own(target).coeEnd > this.t ? ABILITIES.curseOfElements.dmg : 0, this.enc.raid.spellDmgTaken || 0)) * this.spellVulnMult(target);
    return m;
  }

  petSpellHits() { return this.rng() < this.hitChance(); }
  // Judgement of Wisdom on the target: half the demon's landed hits give it mana, as yours give you.
  petJudgementOfWisdom() { if (this.c.jow && this.rng() < 0.5) this.petMana(this.c.jow); }
  petCrit(bonus = 0) { return this.rng() < (this.spellCrit() + bonus) / 100; }

  // A landed hit of the demon spends a charge of your Demonic Brand on the target: Fire from the Imp, Shadow from the
  // others, 66.5 (±1.5) + 7.8% of your spell damage of that school. Both rows (1293698 / 1293697) state Always Hit: it
  // rolls only its crit (wowsims pets.go b10ca31 / b5cca94, EV-0201).
  demonicBrand(target) {
    const own = this.own(target);
    if (!(own.brandCharges > 0) || !(own.brandEnd > this.t)) return;
    own.brandCharges--;
    const school = this.pet.kind === 'imp' ? 'fire' : 'shadow';
    const b = TALENT.demonicBrand;
    const sp = (this.c.spellPower || 0) + this.tempStats().spellPower + ((this.c.schoolPower || {})[school] || 0);
    let dmg = (b.base + b.low + this.rng() * (b.high - b.low) + b.coef * sp) * this.petDamageMult(school, target);
    const crit = this.petCrit();
    if (crit) dmg *= 1 + SPELL_CRIT_BONUS;
    this.record('demonicBrand', 'Demonic Brand', dmg, crit ? 'crit' : 'hit', target.i);
  }

  // The Succubus swings every 2 s at your attack speed (glancing, behind the target; -17% auto attack damage, data/warlock.js PET_AUTO_ATTACK), the Imp casts Firebolt as its mana allows. At the
  // pull an assisting demon goes in (the Succubus walks in from your side first); the pet bar sends it in or calls it
  // back later (classes/caster.js), each engagement its own loop (p.loop) so a recalled demon's swings stop.
  //
  // The demon takes your attack and cast speed (wowsims 2f94462 pets.go HasDynamicMeleeSpeedInheritance and
  // HasDynamicCastSpeedInheritance, EV-0302): your melee and attack speed multipliers for its swing, your cast speed
  // multiplier for its casts, not your haste rating. It takes them at once when it is summoned, and each change after at
  // the next pet heartbeat (every 5.25 s from a random point, environment.go heartbeatOffset), which rescales the swing
  // under way (unit.go MultiplyMeleeSpeed, TriggerDelayedPetInheritance); a cast under way keeps its time.
  startPet() {
    const p = this.pet;
    if (!p) return;
    p.manaAt = this.t;
    p.ownerMelee = this.demonMeleeSpeed();
    p.ownerCast = this.demonCastSpeed();
    p.swingAt = Infinity;
    this.petHeartbeat(this.t + this.rng() * PET_HEARTBEAT);
    this.petPull();
  }
  // Your speeds a demon takes: melee haste auras (A_MOD_MELEE_HASTE) and Berserking for its swing; a Spellstone's cast
  // speed and Berserking for its casts (racials.go: Berserking multiplies both); and your haste rating whole, the items'
  // and a proc's, in both (wowsims e3ff930 pets.go petStatInheritance, EV-0302: a multiplier of its own, unit.go
  // hasteRatingMultiplier 1 + rating / 1000).
  demonHasteRating() { return 1 + ((this.c.hasteRating || 0) + (this.tempStats().hasteRating || 0)) / (RATING.haste * 100); }
  demonMeleeSpeed() {
    const r = this.racialActive();
    return this.tempStats().hasteMult * (this.c.attackSpeedMult || 1) * (r && r.hasteMult ? r.hasteMult : 1) * this.demonHasteRating();
  }
  demonCastSpeed() {
    const r = this.racialActive();
    return (1 + (this.c.castSpeedPct || 0) / 100) * (r && r.hasteMult ? r.hasteMult : 1) * this.demonHasteRating();
  }
  petHeartbeat(at) {
    this.schedule(at, () => {
      const p = this.pet;
      if (this.over || !p) return;
      const before = p.ownerMelee;
      p.ownerMelee = this.demonMeleeSpeed();
      p.ownerCast = this.demonCastSpeed();
      if (Math.abs(p.ownerMelee - before) > 1e-12 && p.engaged && p.swingTimer && p.swingAt > this.t && Number.isFinite(p.swingAt)) {
        this.petSwingAt(this.t + (p.swingAt - this.t) * before / p.ownerMelee, p.loop);
      }
      this.petHeartbeat(at + PET_HEARTBEAT);
    });
  }
  // timer: a swing timer runs to it (the heartbeat rescales it), not the walk in.
  petSwingAt(at, loop, timer = true) {
    const p = this.pet;
    p.swingAt = at;
    p.swingTimer = timer;
    this.schedule(at, () => { if (p.swingAt === at) this.petSwing(loop); });
  }
  petEngage() {
    const p = this.pet;
    if (!p || p.engaged || this.over || !this.started) return;
    p.engaged = true;
    const loop = p.loop = Symbol('pet');
    // From your side to the target: a second at the pull, the way back after a recall.
    const walk = p.melee ? (p.fought ? Math.max(SUCCUBUS_START, (this.geo.dist[this.primary] || 0) / DEMON_SPEED) : SUCCUBUS_START) : 0;
    p.fought = true;
    if (p.melee) this.petSwingAt(this.t + walk, loop, false);
    this.schedule(this.t + walk, () => this.petCast(loop));
  }
  petDisengage() {
    const p = this.pet;
    if (!p) return;
    p.engaged = false;
    p.loop = null;
    p.idle = false;
    p.swingAt = Infinity;
  }
  petCastNow() {
    const p = this.pet;
    if (p && p.engaged && p.idle) { p.idle = false; const loop = p.loop; this.schedule(this.t, () => this.petCast(loop)); }
  }

  petSwing(loop) {
    const p = this.pet;
    if (this.over || !p || p.loop !== loop) return; // gone: dismissed by Inferno
    const target = this.target;
    const m = p.melee;
    const hit = (this.c.spellHitPct || 0) + (TALENT.suppression.hitPct[this.tal.suppression] || 0);
    const r = this.rng();
    let acc = Math.max(0, PET_MELEE.miss - hit * 8 / 17 / 100);
    let outcome = 'hit';
    if (r < acc) outcome = 'miss';
    else if (r < (acc += this.avoidsNothing(target) ? 0 : PET_MELEE.dodge)) outcome = 'dodge'; // none on a casting or stunned target (EV-0358)
    else if (r < (acc += PET_MELEE.glance)) outcome = 'glance';
    else if (r < acc + Math.max(0, this.spellCrit() / 100 - PET_CRIT_SUPPRESSION)) outcome = 'crit';
    let dmg = 0;
    if (outcome !== 'miss' && outcome !== 'dodge') {
      const ap = m.ap + m.apPerSpellDamage * this.ownerSpellDamage();
      dmg = (m.avg * (1 + (this.rng() * 2 - 1) * m.spread) + ap / 14 * m.speed + this.physDmgBonus()) * (m.dmg || 1) * PET_AUTO_ATTACK * this.armorMult(target) * this.petDamageMult('physical', target);
      if (outcome === 'glance') dmg *= PET_MELEE.glanceMult;
      if (outcome === 'crit') dmg *= 2;
    }
    this.record('petMelee', 'Melee (demon)', dmg, outcome, target.i);
    if (dmg > 0) this.demonicBrand(target);
    if (dmg > 0) this.petJudgementOfWisdom();
    this.petSwingAt(this.t + m.speed / p.ownerMelee, loop);
  }

  // Its spell: on autocast as its mana and cooldown allow, looked at on each autocast step of the fight's clock (a
  // Firebolt that ends between two steps waits for the next, so the Imp casts every 2.43 s; out of mana it looks again
  // each step, so a Life Tap's mana is used at the next one: wowsims 2ea3736/da4c237 pets.go ExecuteCustomRotation), or
  // once when you queue it (the pet bar), as soon as its mana and cooldown allow.
  petCast(loop) {
    const p = this.pet;
    if (this.over || !p || p.loop !== loop) return;
    const s = p.spell;
    if (!s) return; // a demon that only swings
    const target = this.target;
    if (!p.autocast[s.id] && p.queued !== s.id) { p.idle = true; return; }
    if (p.queued !== s.id) {
      const k = Math.round(this.t / PET_AUTOCAST_STEP);
      const onStep = Math.abs(this.t - k * PET_AUTOCAST_STEP) < 1e-6;
      if (!onStep || this.petManaIn(s.cost) > 0 || (p.spellReady || 0) > this.t + 1e-9) {
        this.schedule((Math.floor(this.t / PET_AUTOCAST_STEP + 1e-6) + 1) * PET_AUTOCAST_STEP, () => this.petCast(loop));
        return;
      }
    } else {
      const wait = Math.max(this.petManaIn(s.cost), (p.spellReady || 0) - this.t);
      if (wait > 0) { this.schedule(this.t + Math.max(0.1, wait), () => this.petCast(loop)); return; }
    }
    if (p.queued === s.id) p.queued = null;
    p.mana -= s.cost;
    const cast = (s.castTime || 0) / p.ownerCast;
    if (s.cd) p.spellReady = this.t + s.cd;
    this.schedule(this.t + cast, () => {
      if (this.over || p.loop !== loop) return;
      const school = p.school;
      if (!this.petSpellHits()) this.record(s.id, s.name, 0, 'miss', target.i);
      else {
        let dmg = (s.base * (1 + (this.rng() - 0.5) * s.variance) + this.petSpellPower() * s.coef * this.bonusRoll(s.variance)) * this.petDamageMult(school, target);
        if (s.id === 'firebolt') dmg *= 1 + (TALENT.improvedImp.firebolt[this.tal.improvedImp] || 0);
        const crit = this.petCrit(s.id === 'lashOfPain' ? TALENT.malevolence.critPct[this.tal.malevolence] || 0 : 0);
        if (crit) dmg *= 1 + SPELL_CRIT_BONUS;
        this.record(s.id, s.name, dmg, crit ? 'crit' : 'hit', target.i);
        this.demonicBrand(target);
        this.petJudgementOfWisdom();
      }
      this.schedule(this.t + Math.max(0, s.gcd - cast), () => this.petCast(loop));
    });
  }

  // ---- Inferno's Infernal (data/warlock.js INFERNAL) -----------------------------------------------------

  // Inferno lands: its hit on every enemy within 10 yards of the target, rolled on each, while the demon out still gives
  // its bonuses; then the demon goes (Demonic Sacrifice's effect stays) and the Infernal comes down on that target
  // (wowsims inferno.go registerInferno, summon.go dismissDemon). A second Inferno ends the first Infernal.
  inferno(target) {
    const ab = ABILITIES.inferno;
    const raw = ab.base + this.spellPower(ab.school) * ab.coef;
    for (const t of this.areaTargets(ab.radius, ab.ground)) {
      if (this.rng() >= this.hitChance(ab.school, ab)) { this.record('inferno', ab.name, 0, 'miss', t.i); continue; }
      let dmg = raw * this.spellMult('inferno', ab.school, t);
      const crit = this.rng() < this.critChance('inferno');
      if (crit) dmg *= this.critMult('inferno', false);
      this.record('inferno', ab.name, dmg, crit ? 'crit' : 'hit', t.i);
    }
    if (this.pet) { this.petDisengage(); this.pet = null; }
    const inf = this.infernal = { target: target.i, end: this.t + INFERNAL.duration, loop: Symbol('infernal') };
    this.schedule(inf.end, () => { if (this.infernal === inf) this.infernal = null; });
    this.infernalArea('infernalLanding', INFERNAL.landing, inf);
    const burn = (at) => this.schedule(at, () => {
      if (this.over || this.infernal !== inf || at > inf.end + 1e-9) return;
      this.infernalArea('infernalImmolation', INFERNAL.immolation, inf);
      burn(at + INFERNAL.immolation.period);
    });
    burn(this.t + INFERNAL.immolation.period);
    this.infernalSwingAt(inf, this.t + INFERNAL.swing.first);
  }
  // The target the Infernal fights: the one Inferno was cast on, the target you have once it is dead.
  infernalTarget(inf) {
    const t = this.targets[inf.target];
    return t && !t.dead ? t : this.target;
  }
  // Its landing and Immolation: Fire on every enemy near its target, 17% miss, no crit, its own spell power none; your
  // Curse of the Elements and the target's vulnerabilities count.
  infernalArea(key, s, inf) {
    const at = this.infernalTarget(inf);
    const d0 = this.geo.dist[at.i];
    for (const t of this.targets) {
      if (t.dead || Math.abs(this.geo.dist[t.i] - d0) > s.radius) continue;
      if (this.rng() < SPELL_MISS) { this.record(key, s.name, 0, 'miss', t.i); continue; }
      const dmg = s.base * (1 + Math.max(this.own(t).coeEnd > this.t ? ABILITIES.curseOfElements.dmg : 0, this.enc.raid.spellDmgTaken || 0)) * this.spellVulnMult(t);
      this.record(key, s.name, dmg, 'hit', t.i);
    }
  }
  infernalSwingAt(inf, at) {
    this.schedule(at, () => {
      if (this.over || this.infernal !== inf || at > inf.end + 1e-9) return;
      const target = this.infernalTarget(inf);
      const m = INFERNAL.swing;
      const r = this.rng();
      let acc = PET_MELEE.miss;
      let outcome = 'hit';
      if (r < acc) outcome = 'miss';
      else if (r < (acc += this.avoidsNothing(target) ? 0 : PET_MELEE.dodge)) outcome = 'dodge'; // none on a casting or stunned target (EV-0358)
      else if (r < (acc += PET_MELEE.glance)) outcome = 'glance';
      else if (r < acc + Math.max(0, INFERNAL.crit - PET_CRIT_SUPPRESSION)) outcome = 'crit';
      let dmg = 0;
      if (outcome !== 'miss' && outcome !== 'dodge') {
        dmg = (m.avg * (1 + (this.rng() * 2 - 1) * m.spread) + this.enc.raid.physDmgTaken + this.enc.physDmgTaken(target, this.t)) * this.armorMult(target);
        if (outcome === 'glance') dmg *= PET_MELEE.glanceMult;
        if (outcome === 'crit') dmg *= 2;
      }
      this.record('infernalMelee', 'Melee (Infernal)', dmg, outcome, target.i);
      this.infernalSwingAt(inf, at + m.speed);
    });
  }

  onStart() {
    super.onStart();
    this.startPet();
  }
}
