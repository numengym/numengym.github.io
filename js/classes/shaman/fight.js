// The Elemental Shaman on the shared caster (classes/caster.js: mana with the five-second rule, casts): Lightning Bolt
// with Lightning Overload, Flame Shock ticking on the target, Earth Shock, Chain Lightning, the shocks' shared cooldown,
// totems in their element's slot (Searing Totem attacks, Mana Spring Totem gives mana), Clearcasting, Lightning Mastery
// and the Elemental talents. Formulas follow wowsims/forever sim/shaman/*.go.
import {
  ABILITIES, ALACRITY, AURAS, CALL_OF_FLAME, CALL_OF_THUNDER, CLEARCASTING, CONCUSSION, CONVECTION, LIGHTNING, REVELATION, SHAMANISTIC_FOCUS, SPELL_CRIT_BONUS,
  SPELL_MISS, TALENT, TOTEM_OF_RAGE, TOTEM_OF_THE_STORM, CHARGED_FLAMES_TOTEM, TOTEM_OF_THUNDER, TOTEM_SLOTS, FURIOUS_STORM, DEFAULT_TOTEM_SET, parseTalents,
} from '../../data/shaman.js';
import { RATING } from '../../data/warrior.js';
import { CasterFight } from '../caster.js';

const SHOCK_CD = 6; // the shocks share category 19's cooldown, shorter with Reverberation

// Healing Focus (wowsims/forever 16181): Healing Wave, Lesser Healing Wave and Chain Heal are pushed back less.
const HEALING_FOCUS = [0, 0.23, 0.47, 0.7];
const SHAMAN_HEALS = new Set(['healingWave', 'lesserHealingWave', 'chainHeal']);
// Eye of the Storm (29062, applied since wowsims 4ea5b82): Lightning Bolt and Chain Lightning (and Lava Burst, which the
// trainer does not have) are pushed back 23/47/70% less.
const EYE_OF_THE_STORM = [0, 0.23, 0.47, 0.7];
const STORM_CASTS = new Set(['lightningBolt', 'chainLightning']);

export class ShamanFight extends CasterFight {
  pushbackResist(c) {
    if (SHAMAN_HEALS.has(c.id)) return HEALING_FOCUS[this.tal.healingFocus || 0] || 0;
    return STORM_CASTS.has(c.id) ? EYE_OF_THE_STORM[this.tal.eyeOfTheStorm || 0] || 0 : 0;
  }
  static ABILITIES = ABILITIES;
  static AURA_NAMES = Object.fromEntries(Object.entries(AURAS).map(([id, a]) => [id, a.name]));
  // The totems go down before the pull (the wowsims APL drops them at -4 to -1 s).
  static PREPULL = new Set(['searingTotem', 'manaSpringTotem', 'strengthOfEarthTotem', 'windfuryTotem']);

  constructor(sheet, opts, rng = Math.random, encounter = null) {
    super(sheet, opts, rng, encounter);
    this.tal = parseTalents(sheet.talents);
    // Ancestral Knowledge raises Intellect: more mana and spell crit.
    this.initMana(sheet.int * (TALENT.ancestralKnowledge.int[this.tal.ancestralKnowledge] || 0), this.racial.maxRageMult || 1);
    // Thundering Strikes: crit with spells too. Since hotfix push 114115 its row (16255) requires no weapon (wowsims
    // a566a41 / 35f2faf, talents_enhancement.go applyThunderingStrikes).
    this.baseCritPct += TALENT.thunderingStrikes.critPct[this.tal.thunderingStrikes] || 0;
    this.initRevelation(REVELATION.spells);
    this.stormTotem = (sheet.itemIds || []).includes(TOTEM_OF_THE_STORM.id) ? TOTEM_OF_THE_STORM.base : 0;
    this.thunderTotem = (sheet.itemIds || []).includes(TOTEM_OF_THUNDER.id) ? TOTEM_OF_THUNDER.critPct : 0;
    this.rageTotem = (sheet.itemIds || []).includes(TOTEM_OF_RAGE.id) ? TOTEM_OF_RAGE.dmg : 0;
    this.flameTotem = (sheet.itemIds || []).includes(CHARGED_FLAMES_TOTEM.id) ? CHARGED_FLAMES_TOTEM.cost : 0;
    const sets = sheet.sets || {};
    this.furiousStorm = Object.entries(FURIOUS_STORM.sets).some(([name, n]) => (sets[name] || 0) >= n);
    // The totem in each element's slot: { id, end }.
    this.totems = Object.fromEntries(TOTEM_SLOTS.map((s) => [s, null]));
    // The totems Call of the Elements drops, one per element (main.js sets yours from the totem bar, any time).
    this.totemSet = { ...DEFAULT_TOTEM_SET };
  }

  // The totems Call of the Elements would drop now: those you have (talented, off cooldown).
  callSet() {
    return TOTEM_SLOTS.map((s) => this.totemSet[s]).filter((id) => {
      const ab = id && ABILITIES[id];
      return ab && ab.totem && (!ab.talent || this.tal[ab.talent]) && this.cdLeft(id) <= 0;
    });
  }
  activeTotems() { return TOTEM_SLOTS.filter((s) => this.totemUp(s)); }

  // ---- mana ---------------------------------------------------------------------------------------

  castingShare() { return TALENT.mindfulness.casting[this.tal.mindfulness] || 0; }
  // Your own Mana Spring Totem: 10 mana every 2 s while it stands.
  regenRates() {
    const r = super.regenRates();
    const ms = this.totemUp('water', 'manaSpringTotem') ? ABILITIES.manaSpringTotem.manaPerSec : 0;
    return { free: r.free + ms, casting: r.casting + ms };
  }

  totemUp(slot, id) {
    const t = this.totems[slot];
    return !!t && t.end > this.t && (!id || t.id === id);
  }
  totemLeft(slot) {
    const t = this.totems[slot];
    return t ? Math.max(0, t.end - this.t) : 0;
  }

  // ---- spell stats -----------------------------------------------------------------------------------

  // Blood Fury: 10% more spell damage and healing, each school's included (wowsims 20572 racials.go, db94c39/EV-0238),
  // on the whole of it, Mental Quickness' share too (a stat dependency the multiplier follows).
  spellPower(school) {
    const sp = this.baseSpellPower(school);
    const r = this.racialActive();
    return r && r.apMult ? sp * r.apMult : sp;
  }
  baseSpellPower(school) {
    return (this.c.spellPower || 0) + ((this.c.schoolPower || {})[school] || 0) + this.tempStats().spellPower;
  }

  // Tidal Focus and Maelstrom Weapon (408498 effect 4, build 71309): spell hit for every spell.
  // ab: a binary spell's miss also falls with Spell Piercing (CasterFight binaryMissCut): Earth Shock.
  hitChance(_school, ab) {
    const hit = (this.c.spellHitPct || 0) + this.tempStats().hitRating / RATING.hit + (TALENT.tidalFocus.hitPct[this.tal.tidalFocus] || 0)
      + (TALENT.maelstromWeapon.hitPct[this.tal.maelstromWeapon] || 0) + this.binaryMissCut(ab);
    return 1 - Math.max(0, SPELL_MISS - hit / 100);
  }

  // Call of Thunder: more crit for Lightning Bolt, Chain Lightning and their overloads (16120, push 113596). Totem of
  // Thunder: more for Lightning Bolt and its overloads (src: the spell an overload copies).
  critChance(id, src = id) {
    let crit = this.baseCritPct + this.tempStats().critRating / RATING.crit + this.tempStats().critPct + this.lowHealthCrit();
    crit += this.tempStats().int * this.cs.critPerInt * (this.c.statMult || 1);
    const r = this.racialActive();
    if (r && r.critPct) crit += r.critPct;
    if (this.tal.callOfThunder && (CALL_OF_THUNDER.has(id) || id === 'overload')) crit += TALENT.callOfThunder.critPct;
    if (this.thunderTotem && TOTEM_OF_THUNDER.spells.has(src)) crit += this.thunderTotem;
    return Math.min(1, crit / 100);
  }

  // Elemental Fury raises the crit bonus of the shaman's spells.
  critMult() { return 1 + SPELL_CRIT_BONUS * (1 + (TALENT.elementalFury.critBonus[this.tal.elementalFury] || 0)); }

  // Damage multipliers: Concussion, Call of Flame, Curse of the Elements, item buffs, the racial.
  spellMult(id, target) {
    let m = this.damageMult();
    if (CONCUSSION.has(id) || id === 'overload') m *= 1 + (TALENT.concussion.dmg[this.tal.concussion] || 0);
    if (CALL_OF_FLAME.has(id)) m *= 1 + (TALENT.callOfFlame.dmg[this.tal.callOfFlame] || 0);
    // Totem of Rage: the shocks' direct hits and Flame Shock's ticks.
    if (this.rageTotem && ABILITIES[id] && ABILITIES[id].shock) m *= 1 + this.rageTotem;
    m *= (1 + (this.enc.raid.spellDmgTaken || this.c.raidSpellDmgTaken || 0)) * this.spellVulnMult(target);
    const r = this.racialActive();
    if (r && r.damagePct && r.abilities && r.abilities.includes(id)) m *= 1 + r.damagePct / 100;
    return m;
  }

  // ---- casting -------------------------------------------------------------------------------------------

  // Totems take a 1 s global cooldown.
  gcdFor(id) { return ABILITIES[id].gcdTime || 1.5; }

  castTime(id) {
    const ab = ABILITIES[id];
    if (!ab || !ab.castTime) return 0;
    let t = ab.castTime;
    if (ALACRITY.has(id)) t -= TALENT.elementalAlacrity.cast[this.tal.elementalAlacrity] || 0;
    if ((id === 'lightningBolt' || id === 'lightningBoltR8') && this.aura('lightningMastery')) t -= ABILITIES.lightningMastery.castCut;
    return Math.max(0, t / this.hasteMult());
  }

  // The shocks share one cooldown.
  cdLeft(id) {
    let left = super.cdLeft(id);
    if (ABILITIES[id] && ABILITIES[id].shock) left = Math.max(left, (this.cds.shock || 0) - this.t);
    return left;
  }

  cost(id) {
    const ab = ABILITIES[id];
    if (!ab) return 0;
    if (ab.callTotems) return this.callSet().reduce((sum, t) => sum + this.cost(t), 0); // the totems' own mana
    if (ab.costPct) return Math.round(ab.costPct * this.cs.base.mana);
    let cost = ab.cost || 0;
    if (!cost) return 0;
    if (CLEARCASTING.has(id) && this.aura('clearcasting')) return 0;
    if (this.flameTotem && CHARGED_FLAMES_TOTEM.spells.has(id)) cost = Math.max(0, cost - this.flameTotem); // flat, before the percents
    if (CONVECTION.has(id)) cost *= 1 - (TALENT.convection.cost[this.tal.convection] || 0);
    if (this.tal.callOfThunder && CALL_OF_THUNDER.has(id)) cost *= 1 - TALENT.callOfThunder.cost; // 16120 effect 2 (build 71309)
    if (SHAMANISTIC_FOCUS.has(id) && this.tal.shamanisticFocus) cost *= 1 - TALENT.shamanisticFocus.cost;
    if (ab.totem) cost *= 1 - (TALENT.totemicFocus.cost[this.tal.totemicFocus] || 0); // 16173: every totem (talents_restoration.go)
    const r = this.racialActive();
    if (r && r.costPct && r.abilities && r.abilities.includes(id)) cost *= 1 + r.costPct / 100;
    return Math.max(0, cost);
  }

  spellRange(id) { return ABILITIES[id].range || 30; }
  cooldownBonus(id, cd) {
    if (id === 'fireNova') return cd - (TALENT.trialByFire.fireNovaCd[this.tal.trialByFire] || 0);
    // Lightning Mastery: Chain Lightning's cooldown at -100% while it lasts (16166 effect 2).
    if (id === 'chainLightning' && this.aura('lightningMastery')) return 0;
    return cd;
  }
  classBlocker(id) {
    if (id === 'fireNova' && !this.totemUp('fire')) return 'Requires an active fire totem';
    if (id === 'callOfTheElements' && !this.callSet().length) return 'No totems set for Call of the Elements';
    if ((id === 'totemicRecall' || id === 'totemicCall') && !this.activeTotems().length) return 'You have no totems';
    if (id === 'lightningMastery' && this.aura('lightningMastery')) return 'Already active';
    if (id === 'waterShield' && this.aura('waterShield') && this.aura('waterShield').stacks >= ABILITIES.waterShield.charges) return 'Already active';
    return null;
  }

  // A cast lands: its mana is spent now, then the spell resolves.
  completeCast(c) {
    const id = c.id;
    const ab = ABILITIES[id];
    const free = CLEARCASTING.has(id) && this.aura('clearcasting');
    this.spendMana(this.cost(id), id);
    if (free && !this.keepsClearcasting(id)) this.dropAura('clearcasting');
    this.furiousStormCast(id, c.instant ? 0 : this.castTime(id));
    if (ab.shock) this.cds.shock = this.t + SHOCK_CD - (TALENT.reverberation.cd[this.tal.reverberation] || 0);
    if (ab.totem) { this.dropTotem(id); return; }
    switch (id) {
      case 'lightningMastery': this.setAura('lightningMastery', ab.duration); return;
      case 'waterShield': this.setAura('waterShield', ab.duration, ab.charges); return;
      // Call of the Elements: every totem of your set at once (their mana is the cast's).
      case 'callOfTheElements':
        for (const t of this.callSet()) {
          if (ABILITIES[t].cd) this.cds[t] = this.t + ABILITIES[t].cd;
          this.dropTotem(t);
        }
        return;
      // Totemic Recall: your totems go, a quarter of their base mana costs comes back (before any talent or
      // Clearcasting lowered them: wowsims 449d153 totems.go registerTotemicRecallSpell, 36936 effect 1).
      case 'totemicRecall':
        for (const slot of this.activeTotems()) {
          const back = (ABILITIES[this.totems[slot].id].cost || 0) * ab.refund;
          if (slot === 'water') this.syncMana(); // Mana Spring's regen up to now
          this.totems[slot] = null;
          this.addMana(back, ab.name);
          this.emit({ type: 'totem', slot, id: null });
        }
        return;
      // Totemic Call: your totems stand where you are now (the arena draws them anew there).
      case 'totemicCall':
        for (const slot of this.activeTotems()) this.totems[slot].moved = (this.totems[slot].moved || 0) + 1;
        return;
      case 'fireNova': {
        // Your fire totem bursts: every enemy within its radius.
        for (const t of this.targets.filter((x) => !x.dead && this.geo.dist[x.i] <= ab.radius)) this.fireNova(t);
        if (this.tal.elementalFocus && this.rng() < TALENT.elementalFocus.chance) this.setAura('clearcasting', TALENT.elementalFocus.duration);
        return;
      }
      case 'racial': {
        const r = this.racial.active;
        this.cds.racial = this.t + r.cd;
        this.setAura('racial', r.duration, 0, { name: r.name, icon: r.icon });
        return;
      }
      default: break;
    }
    if (!ab.spell) return;
    const sure = this.takeRevelation(id);
    if (id === 'chainLightning') {
      // Every hit lands before the overloads it rolled are cast (wowsims chain_lightning.go).
      const hit = this.chain(ab.jumps, ab.jumpRange);
      const overloads = [];
      hit.forEach((t, k) => this.spellHit(id, t, { sure: sure && k === 0, mult: ab.jumpMult ** k, overloads }));
      for (const from of overloads) this.chain(ab.jumps, ab.jumpRange, from).forEach((t, k) => this.overload(ab, t, ab.jumpMult ** k));
    } else this.spellHit(id, this.target, { sure });
    // Elemental Focus: a Fire, Frost or Nature damage spell cast can make the next one free.
    if (this.tal.elementalFocus && this.rng() < TALENT.elementalFocus.chance) this.setAura('clearcasting', TALENT.elementalFocus.duration);
  }

  // A free cast that keeps its Clearcasting charge (Enhancement: Maelstrom Weapon at five stacks, Maelstrom Ready!).
  keepsClearcasting() { return false; }

  // One spell's hit: hit roll, damage, crit; Lightning Overload after a landed bolt; Flame Shock's ticks.
  spellHit(id, target, { sure = false, mult = 1, overloads = null } = {}) {
    const ab = ABILITIES[id];
    if (this.rng() >= this.hitChance(ab.school, ab)) { this.record(id, ab.name, 0, 'miss', target.i); return false; }
    let base = ab.base * (1 + (this.rng() - 0.5) * (ab.variance || 0));
    if (LIGHTNING.has(id)) base += this.stormTotem;
    // The spell power share rolls apart from the base (BonusRoll, wowsims 9f3117c, EV-0267).
    let dmg = (base + this.spellPower(ab.school) * ab.coef * this.bonusRoll(ab.variance || 0)) * this.spellMult(id, target) * mult;
    const crit = this.rng() < this.critChance(id) || sure;
    if (crit) dmg *= this.critMult();
    this.record(id, ab.name, dmg, crit ? 'crit' : 'hit', target.i);
    if (crit) this.waterGlobe();
    this.rollRevelation(crit, id);
    this.judgementOfWisdom();
    if (ab.dot) this.applyDot(id, target);
    if (ab.overload && this.rng() < (TALENT.lightningOverload.chance[this.tal.lightningOverload] || 0) * (ab.overload.share || 1)) {
      if (overloads) overloads.push(target); else this.overload(ab, target);
    }
    return true;
  }

  // Fire Nova's hit on one enemy (a proc of the cast: no Elemental Devastation); Trial by Fire raises it.
  fireNova(target) {
    const ab = ABILITIES.fireNova;
    if (this.rng() >= this.hitChance()) { this.record('fireNova', ab.name, 0, 'miss', target.i); return; }
    let dmg = (ab.base * (1 + (this.rng() - 0.5) * ab.variance) + this.spellPower(ab.school) * ab.coef * this.bonusRoll(ab.variance)) * this.spellMult('fireNova', target);
    dmg *= 1 + (TALENT.trialByFire.fireNova[this.tal.trialByFire] || 0);
    const crit = this.rng() < this.critChance();
    if (crit) dmg *= this.critMult();
    this.record('fireNova', ab.name, dmg, crit ? 'crit' : 'hit', target.i);
  }

  // Lightning Overload: a weaker copy of the bolt from its own row (wowsims 0cf0a08), with its own hit and crit (mult: a Chain Lightning copy's jump).
  overload(ab, target, mult = 1) {
    if (this.rng() >= this.hitChance()) this.record('overload', 'Lightning Overload', 0, 'miss', target.i);
    else {
      const o = ab.overload;
      let dmg = (o.base * (1 + (this.rng() - 0.5) * o.variance) + this.stormTotem + this.spellPower(ab.school) * o.coef * this.bonusRoll(o.variance)) * this.spellMult('overload', target) * mult;
      const crit = this.rng() < this.critChance('overload', ab.jumps ? 'chainLightning' : 'lightningBolt');
      if (crit) dmg *= this.critMult();
      this.record('overload', 'Lightning Overload', dmg, crit ? 'crit' : 'hit', target.i);
      // Revelation: the overload rolls on its own, apart from its bolt (its row can proc from procs; wowsims cfc7119).
      this.rollRevelation(crit, 'overload');
      this.judgementOfWisdom();
    }
    // Elemental Focus: each overload's launch rolls once too, a miss included (wowsims a0aea35/42644a6
    // talents_elemental.go applyElementalFocus, EV-0137). The cast that launched it has already spent its
    // Clearcasting, so the charge is kept for the next spell.
    if (this.tal.elementalFocus && this.rng() < TALENT.elementalFocus.chance) this.setAura('clearcasting', TALENT.elementalFocus.duration);
  }

  // Flame Shock's ticks (they can crit); a new one starts them again. Call of Flame adds ticks.
  applyDot(id, target) {
    const ab = ABILITIES[id];
    const own = this.own(target);
    const ticks = ab.dot.ticks + (TALENT.callOfFlame.flameShockTicks[this.tal.callOfFlame] || 0);
    const token = Symbol(id);
    own[id] = token;
    own[`${id}End`] = this.t + ab.dot.period * ticks;
    for (let k = 1; k <= ticks; k++) {
      this.schedule(this.t + ab.dot.period * k, () => {
        if (own[id] !== token) return;
        let dmg = (ab.dot.tick + this.spellPower(ab.school) * ab.dot.coef) * this.spellMult(id, target);
        const crit = this.rng() < this.critChance();
        if (crit) dmg *= this.critMult();
        this.record(id, ab.name, dmg, crit ? 'crit' : 'hit', target.i);
      });
    }
  }

  // The Furious Storm (FURIOUS_STORM): 1 proc per minute, a white swing's chance on its weapon's speed (enhancement.js),
  // a spell cast's on its cast time (at least the global cooldown).
  rollFuriousStorm(seconds) {
    if (this.furiousStorm && this.rng() < FURIOUS_STORM.ppm * seconds / 60) {
      this.setAura('furiousStorm', FURIOUS_STORM.duration, 0, { stats: { spellPower: FURIOUS_STORM.spellPower } });
    }
  }
  // A cast that rolls it: a damaging spell (a heal: onHealCast), or one that costs mana (a totem, Totemic Call); the
  // melee abilities, the racial and the free cooldowns roll nothing (wowsims b912896 SpellCastPPMTrigger).
  furiousStormCast(id, castTime) {
    const ab = ABILITIES[id];
    if (!this.furiousStorm || !ab || ab.melee) return;
    if (!ab.spell && !ab.cost && !ab.costPct && !ab.callTotems) return;
    this.rollFuriousStorm(Math.max(castTime, 1.5));
  }
  onHealCast(id) { if (this.furiousStorm) this.rollFuriousStorm(Math.max(this.castTime(id), 1.5)); }

  // Water Shield: a globe for mana, once in 3.5 sec (a spell's crit, a hit taken).
  waterGlobe() {
    const ws = this.aura('waterShield');
    const ab = ABILITIES.waterShield;
    if (!ws || (this.procIcd.waterShield || 0) > this.t) return;
    this.procIcd.waterShield = this.t + ab.icd;
    this.addMana(this.maxMana * ab.manaPct, ab.name);
    if (--ws.stacks <= 0) this.dropAura('waterShield');
  }
  onStruck() { this.waterGlobe(); }

  // How long a totem stands (Trial by Fire lengthens Magma Totem).
  totemDuration(id) { return ABILITIES[id].duration + (id === 'magmaTotem' ? TALENT.trialByFire.magmaTotem[this.tal.trialByFire] || 0 : 0); }

  // A totem stands in its element's slot, taking down the one there. Searing Totem attacks the target at the end of
  // its first 2.2 s cast, then every 2.425 s (the cast and a 0.225 s wait; wowsims 91a3631 fire_totems.go
  // searingTotemPeriod, FirstTickAfter), Magma Totem pulses on every enemy near it every 2 s. Neither takes the
  // caster's damage against a creature type (wowsims SpellFlagNoDamageVersus), which our targets never carry. A totem
  // that stands its full time also pulses at the moment it ends, so a 20 s Magma Totem pulses 10 times and a 40 s one
  // 20 times (fire_totems.go registerMagmaTotemSpell, EV-0181, wowsims b33fdeb): the schedule below runs to the end.
  dropTotem(id) {
    const ab = ABILITIES[id];
    const slot = ab.totem;
    const totem = { id, start: this.t, end: this.t + this.totemDuration(id), token: Symbol(id) };
    this.totems[slot] = totem;
    if (slot === 'water') this.syncMana();
    this.emit({ type: 'totem', slot, id, end: totem.end });
    // Tremor Totem: a pulse every few seconds while it stands (main.js: it shakes off your fear).
    if (ab.tremor) {
      for (let k = 1; this.t + ab.tremor.period * k <= totem.end; k++) {
        this.schedule(this.t + ab.tremor.period * k, () => { if (this.totems[slot] === totem) this.emit({ type: 'tremor', name: ab.name }); });
      }
    }
    // Mana Tide: mana every few seconds while it stands.
    if (ab.pulse) {
      for (let k = 1; this.t + ab.pulse.period * k <= totem.end; k++) {
        this.schedule(this.t + ab.pulse.period * k, () => { if (this.totems[slot] === totem) this.addMana(ab.pulse.mana, ab.name); });
      }
    }
    if (!ab.attack) return;
    const a = ab.attack;
    const first = a.firstTick || a.period;
    for (let at = this.t + first; at <= totem.end; at += a.period) {
      this.schedule(at, () => {
        if (this.totems[slot] !== totem || !this.started) return;
        // The totem stands beside you: a pulse reaches the enemies within its radius of you (and the target near it).
        const targets = a.radius ? this.targets.filter((t) => !t.dead && this.geo.dist[t.i] <= a.radius + 2) : [this.target];
        for (const target of targets) {
          if (target.dead || this.geo.dist[target.i] > 20 + 10) continue;
          if (this.rng() >= this.hitChance()) { this.record(id, ab.name, 0, 'miss', target.i); continue; }
          let dmg = (a.base * (1 + (this.rng() - 0.5) * a.variance) + this.spellPower(ab.school) * a.coef * this.bonusRoll(a.variance)) * this.spellMult(id, target);
          const crit = this.rng() < this.critChance();
          if (crit) dmg *= this.critMult();
          this.record(id, ab.name, dmg, crit ? 'crit' : 'hit', target.i);
        }
      });
    }
  }
}
