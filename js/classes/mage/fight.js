// The mage on the shared caster (classes/caster.js: mana with the five-second rule, casts and channels): spell hit
// and crit against a level 63 boss, and the mage's spells, procs and talents. Formulas follow wowsims/forever
// sim/mage/*.go and sim/core/mana.go.
import {
  ABILITIES, AURAS, BARRAGE_HALF, CRITICAL_MASS, HEATING_UP, INCINERATION, REVELATION, SPELL_CRIT_BONUS, SPELL_MISS, TALENT, parseTalents,
} from '../../data/mage.js';
import { RATING } from '../../data/warrior.js';
import { CasterFight } from '../caster.js';
import { LEVEL_DAMAGE_MULT } from '../../engine/target.js';

// 400573 as of hotfix 113531 (wowsims 5508974): 12% of Intellect as spell damage, Arcane Blast 100% more per charge, 18 s.
const ARCANE_CHARGES = { max: 4, duration: 18, intShare: 0.12, costPerStack: 1 };
const HEATING_UP_STACKS = { max: 3, duration: 20, castCut: 0.25 };                     // 400625
// Frostfire Bolt is both: a Fire spell and a Frost spell to the talents that reach either school.
const isFire = (school) => school === 'fire' || school === 'frostfire';
const isFrost = (school) => school === 'frost' || school === 'frostfire';

const SHARED_CD = { fireBlast: 'iceLance', iceLance: 'fireBlast' };

// Burning Soul (wowsims/forever 11083): fire spells are pushed back 23/47/70% less.
const BURNING_SOUL = [0, 0.23, 0.47, 0.7];
// Improved Channeling (11237, applied since wowsims 4ea5b82): Arcane Missiles 20% a rank less (effect 1; wowsims cuts
// no channel, the trainer does), Arcane Blast and Arcane Wrath 14% a rank (effect 2).
const IMPROVED_CHANNELING = { arcaneMissiles: 0.2, arcaneBlast: 0.14, arcaneWrath: 0.14 };

export class MageFight extends CasterFight {
  pushbackResist(c) {
    const fire = this.A[c.id] && this.A[c.id].school === 'fire' ? BURNING_SOUL[this.tal.burningSoul || 0] || 0 : 0;
    return fire + (IMPROVED_CHANNELING[c.id] || 0) * (this.tal.improvedChanneling || 0);
  }
  static ABILITIES = ABILITIES;
  static AURA_NAMES = Object.fromEntries(Object.entries(AURAS).map(([id, a]) => [id, a.name]));
  // Usable before the pull without starting the fight.
  static PREPULL = new Set(['iceBarrier', 'mageArmor', 'arcanePower', 'presenceOfMind', 'combustion']);

  // Fire Blast and Ice Lance share cooldown category 19 (8 sec) since hotfix 113531 (wowsims 5508974, ice_lance.go):
  // casting either puts both on cooldown.
  cdLeft(id) {
    const left = super.cdLeft(id);
    const other = SHARED_CD[id];
    return other ? Math.max(left, super.cdLeft(other)) : left;
  }

  constructor(sheet, opts, rng = Math.random, encounter = null) {
    super(sheet, opts, rng, encounter);
    this.tal = parseTalents(sheet.talents);
    // Gnome Eureka! for mages (1259817): 10% less mana and 10% more damage on the mage's spells for 8 s.
    const r = this.racial.active;
    if (r && r.abilities) this.racial = { ...this.racial, active: { ...r, spellId: 1259817, abilities: Object.keys(ABILITIES).filter((k) => ABILITIES[k].spell) } };
    // Arcane Mind raises Intellect: more mana and spell crit. Gnome Expansive Mind: 5% more maximum mana (the
    // warrior's maxRageMult).
    this.initMana(sheet.int * (TALENT.arcaneMind.int[this.tal.arcaneMind] || 0), this.racial.maxRageMult || 1);
    this.combustionCharges = 0;
    this.initRevelation(REVELATION.spells);
    // Mage Armor is up from the start (wowsims DefaultOptions: defaultMageArmor).
    this.setAura('mageArmor', ABILITIES.mageArmor.duration);
  }

  // ---- mana ---------------------------------------------------------------------------------------

  // Mana per second outside and inside the five-second rule (mana.go), Evocation's 16 times the spirit regen.
  regenRates() {
    const evo = this.aura('evocation');
    const spirit = this.spiritRegen() * (evo ? ABILITIES.evocation.regen : 1);
    const mp5 = ((this.c.mp5 || 0) + this.tempStats().mp5) / 5;
    const share = evo ? 1 : Math.min(1, (this.aura('mageArmor') ? ABILITIES.mageArmor.casting : 0) + (TALENT.arcaneMeditation.casting[this.tal.arcaneMeditation] || 0));
    return { free: mp5 + spirit, casting: mp5 + spirit * share };
  }
  regenAura(id) { return id === 'evocation' || id === 'mageArmor'; }

  // ---- spell stats -----------------------------------------------------------------------------------

  spellPower(school, id) {
    const sch = this.c.schoolPower || {};
    const own = school === 'frostfire' ? Math.max(sch.fire || 0, sch.frost || 0) : sch[school] || 0; // the better of the two
    let sp = (this.c.spellPower || 0) + own + this.tempStats().spellPower;
    const charges = this.aura('arcaneCharges');
    if (charges) sp += ARCANE_CHARGES.intShare * this.intellect() * charges.stacks; // every magic school
    // Blood Fury: 10% more spell damage, each school's included (wowsims 20572 racials.go, db94c39/EV-0238); Arcane
    // Wrath's share of maximum mana is that spell's own bonus (arcane_wrath.go BonusSpellDamage), not raised by it.
    const r = this.racialActive();
    if (r && r.apMult) sp *= r.apMult;
    if (id === 'arcaneWrath') sp += ABILITIES.arcaneWrath.manaShare * this.maxMana;
    return sp;
  }

  // Spell Piercing: the gear's and Arcane Subtlety's.
  spellPiercing() { return (this.c.spellPen || 0) + (TALENT.arcaneSubtlety.piercing[this.tal.arcaneSubtlety] || 0); }

  // ab: a binary spell's miss also falls with Spell Piercing (CasterFight binaryMissCut).
  hitChance(school, ab) {
    let hit = (this.c.spellHitPct || 0) + this.tempStats().hitRating / RATING.hit + this.binaryMissCut(ab);
    hit += TALENT.precision.hitPct[this.tal.precision] || 0;
    return 1 - Math.max(0, SPELL_MISS - hit / 100);
  }

  critChance(id, school, frozen) {
    const t = this.tal;
    let crit = this.baseCritPct + this.tempStats().critRating / RATING.crit + this.tempStats().critPct + this.lowHealthCrit();
    crit += this.tempStats().int * this.cs.critPerInt * (this.c.statMult || 1);
    crit += TALENT.arcaneInstability.critPct[t.arcaneInstability] || 0;
    if (school === 'arcane') crit += TALENT.arcaneImpact.critPct[t.arcaneImpact] || 0;
    if (CRITICAL_MASS.has(id)) crit += TALENT.criticalMass.critPct[t.criticalMass] || 0;
    if (INCINERATION.has(id)) crit += TALENT.incineration.critPct[t.incineration] || 0;
    if (id === 'flamestrike') crit += TALENT.improvedFlamestrike.critPct[t.improvedFlamestrike] || 0;
    if (isFire(school)) { const c = this.aura('combustion'); if (c) crit += ABILITIES.combustion.critPerStack * c.stacks; }
    if (frozen) crit += TALENT.shatter.critPct[t.shatter] || 0;
    const r = this.racialActive();
    if (r && r.critPct) crit += r.critPct;
    return Math.min(1, crit / 100);
  }

  critMult(school) {
    let bonus = 0;
    if (isFrost(school)) bonus += TALENT.iceShards.critBonus[this.tal.iceShards] || 0;
    if (school === 'arcane') bonus += TALENT.arcaneMind.critBonus[this.tal.arcaneMind] || 0;
    return 1 + SPELL_CRIT_BONUS * (1 + bonus);
  }

  // Damage multipliers: talents, buffs, and the target's debuffs (Curse of the Elements, your Fire Vulnerability).
  spellMult(id, school, target, periodic = false) {
    let m = this.damageMult(); // item buffs
    m *= 1 + (TALENT.arcaneInstability.dmg[this.tal.arcaneInstability] || 0);
    if (this.aura('arcanePower')) m *= 1 + ABILITIES.arcanePower.dmg;
    if (isFrost(school) && this.aura('iceBarrier')) m *= 1 + ABILITIES.iceBarrier.frostDmg;
    // Frigid Power (1326891), which Ice Barrier gives for 1 min: Frost spells 3% more again.
    if (isFrost(school) && this.aura('frigidPower')) m *= 1 + ABILITIES.iceBarrier.frigidPower;
    if (id === 'coneOfCold') m *= 1 + (TALENT.improvedConeOfCold.dmg[this.tal.improvedConeOfCold] || 0);
    m *= (1 + (this.enc.raid.spellDmgTaken || this.c.raidSpellDmgTaken || 0)) * this.spellVulnMult(target);
    if (isFire(school)) {
      const own = this.own(target);
      const fv = own.fvEnd > this.t ? own.fv : 0;
      m *= 1 + fv * TALENT.improvedScorch.perStack;
      // Fire Power: 1-3% per Fire effect on the target (up to 4), on the damage over time too (Ignite takes no modifier).
      if (this.tal.firePower) {
        const effects = (fv ? 1 : 0) + (own.igniteEnd > this.t ? 1 : 0) + (own.fireballDotEnd > this.t ? 1 : 0) + (own.pyroblastDotEnd > this.t ? 1 : 0);
        m *= 1 + TALENT.firePower.perEffect[this.tal.firePower] * Math.min(TALENT.firePower.maxEffects, effects);
      }
    }
    // Spell Piercing (Arcane Subtlety, gear) past the boss's resistance of 0: bonus damage, the average of wowsims' roll
    // (spell_resistances.go: P / (P + 8 * 60 + 19), wowsims dffbd4b), on a hit or a tick at the full share. Binary
    // spells (Frostbolt, Frostfire Bolt, Cone of Cold, Frost Nova, Blast Wave, Ice Lance, Arcane Wrath) take it on their
    // hits too after hotfix 114309 (ResistanceMultiplier, EV-0142, wowsims d0ba78b / PR 1155). A tick at a tenth of the
    // share takes none: a damage over time's ticks and Flamestrike's ground ticks. Pyroblast's and Frostfire Bolt's ticks
    // meet the full share (SpellFlagFullResistanceTicks, frostfire_bolt.go, EV-0092, wowsims 32fd18a); Blizzard's ticks
    // and Arcane Missiles' missiles are direct hits (EV-0142, wowsims df8b31d / 7bfdd63).
    // A share under 1% gives no bonus (5 piercing at level 60 is 0.992%: none), and from 1% it follows the share
    // (spell_resistances.go averageResist, EV-0142 'The 1% cut', wowsims c9cbdaa / PR 1189).
    const pierce = this.spellPiercing();
    const share = pierce > 0 ? pierce / (pierce + 499) : 0;
    if (share >= 0.01 && (!periodic || id === 'pyroblast' || id === 'frostfireBolt')) m *= 1 + share;
    const r = this.racialActive();
    if (r && r.damagePct && r.abilities && r.abilities.includes(id)) m *= 1 + r.damagePct / 100;
    return m;
  }

  // ---- casting -------------------------------------------------------------------------------------------

  castTime(id) {
    const ab = ABILITIES[id];
    if (!ab || !ab.castTime) return 0;
    if (this.aura('presenceOfMind')) return 0;
    let t = ab.castTime;
    if (id === 'fireball' || id === 'arcaneWrath' || id === 'frostfireBolt') t -= TALENT.accelerant.cast[this.tal.accelerant] || 0;
    if (id === 'frostbolt') t -= TALENT.improvedFrostbolt.cast[this.tal.improvedFrostbolt] || 0;
    if (id === 'pyroblast') { const h = this.aura('heatingUp'); if (h) t *= 1 - HEATING_UP_STACKS.castCut * h.stacks; }
    return Math.max(0, t / this.hasteMult());
  }

  cooldownBonus(id, cd) {
    if (id === 'frostNova') cd -= TALENT.improvedFrostNova.cd[this.tal.improvedFrostNova] || 0;
    if (id === 'fireBlast') cd -= TALENT.improvedFireBlast.cd[this.tal.improvedFireBlast] || 0;
    return cd;
  }

  cost(id) {
    const ab = ABILITIES[id];
    if (!ab) return 0;
    let cost = ab.costPct ? Math.round(ab.costPct * this.cs.base.mana) : ab.cost || 0;
    if (!cost) return 0;
    cost = this.whiteObsidianCost(id, cost); // a flat cut, before the percent mods (caster.js)
    let more = 0;
    if (id === 'arcaneBlast') { const c = this.aura('arcaneCharges'); if (c) more += ARCANE_CHARGES.costPerStack * c.stacks; }
    if (this.aura('arcanePower') && ab.spell) more += ABILITIES.arcanePower.costMore;
    if (isFrost(ab.school)) more -= TALENT.frostChanneling.cost[this.tal.frostChanneling] || 0;
    cost *= 1 + more;
    if (id === 'arcaneMissiles' && this.aura('missileBarrage')) cost = 0;
    if (ab.spell && this.aura('clearcasting')) cost = 0;
    const r = this.racialActive();
    if (r && r.costPct && r.abilities && r.abilities.includes(id)) cost *= 1 + r.costPct / 100;
    return Math.max(0, cost);
  }

  // Arctic Reach: Frostbolt's, Blizzard's and Ice Lance's range, Cone of Cold's reach, in percent; Arcane Geometry and Flame
  // Throwing: the range of Arcane and Fire spells, in yards.
  spellRange(id) {
    const ab = ABILITIES[id];
    const arctic = 1 + (TALENT.arcticReach.range[this.tal.arcticReach] || 0);
    if (ab.range) return id === 'coneOfCold' ? ab.range * arctic : ab.range;
    const base = id === 'fireball' || id === 'pyroblast' ? 35 : 30;
    if (id === 'frostbolt' || id === 'blizzard' || id === 'iceLance') return base * arctic;
    if (ab.school === 'arcane') return base + (TALENT.arcaneGeometry.yards[this.tal.arcaneGeometry] || 0);
    if (ab.school === 'fire') return base + (TALENT.flameThrowing.yards[this.tal.flameThrowing] || 0);
    return base;
  }
  // Arcane Resilience: armor from your Intellect.
  bonusArmor() { return (TALENT.arcaneResilience.armorPerInt[this.tal.arcaneResilience] || 0) * this.intellect(); }
  // The shield used up: its 5% more Frost damage goes with it; Frigid Power stays.
  onAbsorbGone() { if (this.aura('iceBarrier')) this.dropAura('iceBarrier'); }
  classBlocker(id) {
    if (this.aura('iceBlock')) return "You can't do that in Ice Block";
    if (id === 'presenceOfMind' && this.aura('presenceOfMind')) return 'Already active';
    if (id === 'combustion' && this.aura('combustion')) return 'Already active';
    return null;
  }
  // Presence of Mind and Combustion: their cooldowns start once they are spent.
  // Arcane Wrath's cooldown starts as its cast lands (the wowsims logs: 8 s from one landing to the next cast).
  cdOnCast(id) { return !['presenceOfMind', 'combustion', 'arcaneWrath'].includes(id) && super.cdOnCast(id); }
  cdOnLanding(id) { return !['presenceOfMind', 'combustion', 'arcaneWrath'].includes(id) && super.cdOnLanding(id); }
  onChannelCancelled(c) { if (c.id === 'evocation') this.dropAura('evocation'); this.endChannelRevelation(c.id); }
  // Revelation (data/mage.js REVELATION): a channel it names leaves the charge to its ticks; the first tick (missile)
  // with the charge up, the one it started with or one a tick brought, crits on every enemy and spends it (wowsims
  // cfc7119 enchants.go 'Channel Tick', EV-0149). A charge no tick takes is spent as the channel ends, cut short or not
  // (R-0048, AttachChargeSpender).
  endChannelRevelation(id) { if (this.revelationSpells.has(id) && this.aura('revelation')) this.dropAura('revelation'); }
  // Ice Block taken off: no longer immune.
  onAuraCancelled(id) { if (id === 'iceBlock') this.immuneUntil = this.t; }
  // In Ice Block you cannot move (the world reads it: 0 holds you still).
  moveSpeedMult() { return this.aura('iceBlock') ? 0 : 1; }
  wandDamageMult() { return 1 + (TALENT.wandSpecialization.dmg[this.tal.wandSpecialization] || 0); }

  // A cast lands: its mana is spent now, then the spell resolves.
  completeCast(c) {
    const id = c.id;
    const ab = ABILITIES[id];
    const cost = this.cost(id);
    const pom = ab.castTime ? this.aura('presenceOfMind') : null;
    this.spendMana(cost, id);
    this.magisterProc(ab);
    // Clearcasting made the spell free: it is spent.
    if (ab.spell && (ab.cost || ab.costPct) && this.aura('clearcasting')) this.dropAura('clearcasting');
    // Presence of Mind is spent by a spell that had a cast time; its cooldown starts then.
    if (pom && ab.castTime) { this.dropAura('presenceOfMind'); this.cds.presenceOfMind = this.t + ABILITIES.presenceOfMind.cd; }
    if (id === 'arcaneWrath') this.cds.arcaneWrath = this.t + this.cooldownFor(id);
    switch (id) {
      case 'arcanePower': this.setAura('arcanePower', ab.duration); return;
      case 'presenceOfMind': this.setAura('presenceOfMind', Infinity); return;
      case 'combustion':
        this.combustionCharges = ab.charges;
        this.setAura('combustion', Infinity, 1);
        return;
      case 'coldSnap': this.cds.coneOfCold = 0; this.cds.iceBarrier = 0; return;
      case 'iceBarrier':
        this.setAura('iceBarrier', ab.duration);
        this.setAura('frigidPower', ab.duration);
        // Absorbs (811 + 10% of your Frost spell power), Frost Warding more (wowsims ice_barrier.go).
        this.addAbsorb((1 + (TALENT.frostWarding.iceBarrier[this.tal.frostWarding] || 0)) * (ab.absorb + ab.absorbCoef * this.spellPower('frost')), ab.duration);
        return;
      case 'mageArmor': this.setAura('mageArmor', ab.duration); return;
      case 'iceBlock': this.setAura('iceBlock', ab.duration); this.immuneUntil = this.t + ab.duration; return;
      // Blink: the world moves you (arena.blink); the bots stay where they cast from.
      case 'blink': this.setAura('blink', ab.duration); this.emit({ type: 'blink', yards: ab.leap }); return;
      case 'manaGem': this.used[id] = true; this.addMana(ab.mana * (1 + (this.rng() - 0.5) * ab.variance), ab.name); return;
      case 'racial': {
        const r = this.racial.active;
        this.cds.racial = this.t + r.cd;
        this.setAura('racial', r.duration, 0, { name: r.name, icon: r.icon });
        return;
      }
      default: break;
    }
    if (!ab.spell) return;
    const frozen = !!this.aura('fingersOfFrost');
    const grantsBefore = this.fofGrants || 0;
    // Revelation: the mage's charge goes as the cast completes, and every hit of that cast is a sure crit.
    const sure = this.takeRevelation(id);
    if (id === 'coneOfCold') {
      for (const t of this.targets) if (!t.dead && this.geo.dist[t.i] <= this.spellRange(id)) this.spellHit(id, t, { frozen, sure });
    } else if (ab.radius) {
      // An area spell: every enemy in it; Flamestrike then burns the ground (its ticks take no Revelation).
      const hit = this.areaTargets(ab.radius, ab.ground);
      for (const t of hit) this.spellHit(id, t, { frozen, sure });
      if (ab.burn) this.groundBurn(id, ab, hit);
    } else this.spellHit(id, this.target, { frozen, sure });
    // Fingers of Frost: every damage spell cast spends a charge, except the one that granted them. The charge goes a
    // moment after the cast, so a spell cast straight after it (Ice Lance after Frostbolt) still reads the target as
    // Frozen and shares the charge (wowsims: a spell batch; here 0.25 s, a player's reaction).
    if (this.aura('fingersOfFrost') && (this.fofGrants || 0) === grantsBefore) this.spendFingers();
    if (id === 'pyroblast') this.dropAura('heatingUp');
  }

  spendFingers() {
    if (this.fofSpendAt > this.t) return; // one already pending: this spell shares it
    const at = this.t + 0.25;
    this.fofSpendAt = at;
    this.schedule(at, () => {
      const fof = this.aura('fingersOfFrost');
      if (fof && this.fofSpendAt === at) { fof.stacks--; if (fof.stacks <= 0) this.dropAura('fingersOfFrost'); }
    });
  }

  // Magister's Regalia 5 pieces and Sorcerer's Regalia 4 pieces (450527, wowsims items_sets.go suddenInsightMana): a 5%
  // chance on a spell cast to restore 200 mana.
  magisterProc(ab) {
    const sets = this.c.sets || {};
    const sudden = (sets["Magister's Regalia"] || 0) >= 5 || (sets["Sorcerer's Regalia"] || 0) >= 4;
    if (ab.spell && sudden && this.rng() < 0.05) this.addMana(200, 'Sudden Insight');
  }

  // A channel: Arcane Missiles fires a missile per tick; Evocation regenerates mana. The mana is spent at its start.
  beginChannel(id) {
    const ab = ABILITIES[id];
    const barrage = id === 'arcaneMissiles' && this.aura('missileBarrage');
    const period = (ab.channel / ab.ticks) * (barrage ? 0.5 : 1) / this.hasteMult();
    this.spendMana(this.cost(id), id);
    this.magisterProc(ab);
    if (barrage) this.dropAura('missileBarrage');
    // Clearcasting is spent by the channel, but an Arcane Missiles that Missile Barrage pays for keeps it
    // (wowsims ef6fb99, talents_arcane.go registerArcaneConcentration: OnApplyEffects skips it while Missile Barrage is up).
    if (this.aura('clearcasting') && ab.spell && !barrage) this.dropAura('clearcasting');
    // The Arcane Missiles channel rolls Arcane Concentration once as it starts (it always lands), after a plain
    // channel spent Clearcasting, so a proc here is a fresh one (wowsims 53b0b6a, talents_arcane.go).
    if (id === 'arcaneMissiles') this.rollClearcasting('arcaneMissilesChannel');
    // The channel's always-hit landing on its target is a harmful spell hit, so it rolls Draconic Infused Emblem once as
    // it starts, beside each missile (wowsims items_trinkets.go 1318931 harmfulSpells, arcane_missiles.go; counted at 7.5%
    // of 11,178 channel starts in EV-0115, wowsims e43ec27 / #1368).
    if (id === 'arcaneMissiles') this.rollSpellHitProcs();
    // A Blizzard cast rolls it once as the channel starts, however many enemies stand in the area, after the cast spent
    // Clearcasting; its ticks are procs the talent's row cannot proc from, so they never roll (wowsims 4a77492 / 539ce26,
    // talents_arcane.go 'Arcane Concentration - Cast Trigger', EV-0116). That roll takes the spell level share
    // (wowsims 5781a85, core.SpellLevelShare): rank 6 (10187) is spell level 60, so it keeps the full chance here.
    if (id === 'blizzard') this.rollClearcasting('blizzardCast');
    const c = { id, start: this.t, end: this.t + period * ab.ticks, channel: true, resets: false };
    this.casting = c;
    this.emit({ type: 'castStart', id, end: c.end });
    if (id === 'evocation') this.setAura('evocation', period * ab.ticks);
    for (let k = 1; k <= ab.ticks; k++) {
      this.schedule(this.t + period * k, () => {
        if (this.casting !== c) return;
        if (id === 'arcaneMissiles') {
          const frozen = !!this.aura('fingersOfFrost');
          const sure = !!this.aura('revelation');
          const landed = this.spellHit(id, this.target, { frozen, missile: true, sure });
          if (landed && sure) this.dropAura('revelation');
          if (landed && this.aura('fingersOfFrost')) this.spendFingers();
        }
        if (id === 'blizzard') {
          const sure = !!this.aura('revelation');
          for (const t of this.areaTargets(ab.radius, true)) this.areaTick(id, ab, t, { tick: ab.tick, coef: ab.coef }, { chill: !!this.tal.improvedBlizzard, sure });
          if (sure) this.dropAura('revelation');
        }
        if (k === ab.ticks) { this.casting = null; this.endChannelRevelation(id); this.emit({ type: 'castEnd', id }); }
      });
    }
  }

  // One spell's hit on a target: hit roll, damage, crit, then the procs. Returns whether it landed.
  spellHit(id, target, { frozen = false, missile = false, sure = false } = {}) {
    const ab = ABILITIES[id];
    const school = ab.school;
    // Arcane Blast adds its Arcane Charge before its damage, landed or not, so the hit counts that charge's spell
    // power; the cost was spent at the cast with the charges held before it (wowsims e65c1dd, arcane_blast.go, EV-0190).
    if (id === 'arcaneBlast') this.addArcaneCharge();
    if (this.rng() >= this.hitChance(school, ab)) { this.record(id, ab.name, 0, 'miss', target.i); this.onSpellCastDone(id); return false; }
    let coef = ab.coef;
    const own = this.own(target);
    let more = 1;
    if (id === 'coneOfCold' && own.wcEnd > this.t && own.wc) {
      coef += TALENT.wintersChill.coefPerStack * own.wc;
      more *= 1 + TALENT.wintersChill.perStack * own.wc;
      own.wc = 0;
    }
    if (id === 'iceLance' && frozen) more *= ab.frozen;
    // The base and the spell power share roll apart; Ice Lance's spell power share does not roll (BonusRoll, wowsims
    // 9f3117c ice_lance.go, EV-0267).
    const power = id === 'iceLance' ? 1 : this.bonusRoll(ab.variance || 0);
    let dmg = (ab.base * (1 + (this.rng() - 0.5) * (ab.variance || 0)) + this.spellPower(school, id) * coef * power) * this.spellMult(id, school, target) * more;
    const crit = this.rng() < this.critChance(id, school, frozen) || sure;
    if (crit) dmg *= this.critMult(school);
    this.record(id, ab.name, dmg, crit ? 'crit' : 'hit', target.i);
    this.onSpellLanded(id, ab, target, crit, dmg, { frozen, missile });
    // Revelation: a hit landing without a crit rolls it (a landing while it is up refreshes it), once per hit event.
    this.rollRevelation(crit, id);
    return true;
  }

  // Clearcasting (Arcane Concentration 11213): any damage spell's hit, the Arcane Missiles channel's start and each of
  // its missiles, and each Flamestrike ground tick (wowsims ef6fb99, 53b0b6a / c83c717: measured in game), under the
  // row's 1 s ICD (ICDMs 1000) from the last proc. An area spell, or one Flamestrike tick, rolls once however many
  // targets it lands on; a Blizzard cast rolls once as its channel starts, its ticks never (wowsims talents_arcane.go). Since the November 9 hotfix the channel's start and its five
  // missiles share the chance: each of those rolls takes a sixth of it (wowsims 5ad9515, missilesShare).
  rollClearcasting(id) {
    const t = this.tal;
    if (!t.arcaneConcentration || this.ccIcdUntil > this.t) return;
    if (this.ccRolled === id && this.ccRolledAt === this.t) return;
    this.ccRolled = id;
    this.ccRolledAt = this.t;
    const share = id === 'arcaneMissiles' || id === 'arcaneMissilesChannel' ? 1 / (ABILITIES.arcaneMissiles.ticks + 1) : 1;
    if (this.rng() < TALENT.arcaneConcentration.chance[t.arcaneConcentration] * share) {
      this.ccIcdUntil = this.t + TALENT.arcaneConcentration.icd;
      this.setAura('clearcasting', 15);
    }
  }

  // Arcane Charges: Arcane Blast adds one, landed or not; they last 18 s from the first and nothing spends them.
  addArcaneCharge() {
    const ch = this.aura('arcaneCharges');
    if (ch) ch.stacks = Math.min(ARCANE_CHARGES.max, ch.stacks + 1);
    else this.setAura('arcaneCharges', ARCANE_CHARGES.duration, 1);
  }

  // What a cast does whether it lands or not (wowsims arcane_blast.go; Missile Barrage's row hears the cast).
  onSpellCastDone(id) {
    const t = this.tal;
    // Missile Barrage: Arcane Blast, or Fireball, Frostbolt and Arcane Wrath at half the chance.
    if (t.missileBarrage && (id === 'arcaneBlast' || BARRAGE_HALF.has(id))) {
      const chance = TALENT.missileBarrage.chance[t.missileBarrage] * (id === 'arcaneBlast' ? 1 : 0.5);
      if (this.rng() < chance) this.setAura('missileBarrage', 15);
    }
  }

  onSpellLanded(id, ab, target, crit, dmg, { frozen, missile }) {
    const t = this.tal;
    const own = this.own(target);
    this.rollClearcasting(id);
    // Draconic Infused Emblem: each landed hit and each missile. Blizzard's and Flamestrike's ticks (areaTick) are spells
    // wowsims fires as procs (blizzard.go, flamestrike.go spelldata.Proc()), which never roll it.
    this.rollSpellHitProcs();
    this.onSpellCastDone(id);
    // Fireball and Pyroblast burn for a while.
    if (ab.dot) this.spellDot(id, ab, target);
    // Improved Scorch: Fire Vulnerability, 3% more Fire damage from you per stack.
    if (id === 'scorch' && t.improvedScorch && this.rng() < TALENT.improvedScorch.chance[t.improvedScorch]) {
      own.fv = Math.min(TALENT.improvedScorch.maxStacks, (own.fvEnd > this.t ? own.fv : 0) + 1);
      own.fvEnd = this.t + TALENT.improvedScorch.duration;
    }
    // Heating Up: crits of Fireball, Fire Blast and Scorch, and every Fire Blast that lands.
    if (t.heatingUp && HEATING_UP.has(id)) {
      const n = (crit ? 1 : 0) + (id === 'fireBlast' ? 1 : 0);
      if (n) {
        const h = this.aura('heatingUp');
        const stacks = Math.min(HEATING_UP_STACKS.max, (h ? h.stacks : 0) + n);
        this.setAura('heatingUp', HEATING_UP_STACKS.duration, stacks);
      }
    }
    if (isFire(ab.school)) this.combustionHit(crit);
    if (crit) {
      // Ignite: a share of a Fire crit's damage over 4 s; it rolls into the next.
      if (t.ignite && isFire(ab.school)) this.ignite(target, dmg * TALENT.ignite.share[t.ignite]);
      // Master of Elements: a Fire or Frost crit refunds part of the base cost.
      if (t.masterOfElements && (isFire(ab.school) || isFrost(ab.school)) && ab.cost) {
        this.addMana(ab.cost * TALENT.masterOfElements.refund[t.masterOfElements], 'Master of Elements');
      }
    }
    // Fingers of Frost: a Chill's hit (15%, and Frostbite's own chance).
    if (t.fingersOfFrost && ab.chill) {
      const chance = 1 - (1 - TALENT.fingersOfFrost.chance) * (1 - (TALENT.frostbite.chance[t.frostbite] || 0));
      if (this.rng() < chance) {
        this.fofGrants = (this.fofGrants || 0) + 1;
        this.setAura('fingersOfFrost', TALENT.fingersOfFrost.duration, TALENT.fingersOfFrost.charges[t.fingersOfFrost]);
      }
    }
    // Winter's Chill: Frostbolt, and Ice Lance on a Frozen target, stack it for your next Cone of Cold.
    if (t.wintersChill && (id === 'frostbolt' || (id === 'iceLance' && frozen)) && this.rng() < TALENT.wintersChill.chance[t.wintersChill]) {
      own.wc = Math.min(TALENT.wintersChill.maxStacks, (own.wcEnd > this.t ? own.wc : 0) + 1);
      own.wcEnd = this.t + TALENT.wintersChill.duration;
    }
  }

  // Combustion: each landed Fire hit adds crit; each Fire crit spends a charge, and it ends after the last.
  combustionHit(crit) {
    const comb = this.aura('combustion');
    if (!comb) return;
    comb.stacks = Math.min(10, comb.stacks + 1);
    if (crit && --this.combustionCharges <= 0) {
      this.dropAura('combustion');
      this.cds.combustion = this.t + ABILITIES.combustion.cd;
    }
  }

  // An area spell's tick on one target (Blizzard, Flamestrike's burn): a hit roll, its damage, a crit; a Chill can bring
  // Fingers of Frost.
  // A tick rolls Revelation once however many enemies it lands on, on its first result (wowsims cfc7119 mage_test.go
  // TestFlamestrikeGroundTickRollsRevelationOnce); a Blizzard tick under it is a sure crit, a Flamestrike tick never.
  areaTick(id, ab, target, dot, { chill = false, periodic = false, sure = false } = {}) {
    if (this.rng() >= this.hitChance(ab.school)) { this.record(id, ab.name, 0, 'miss', target.i); return; }
    const crit = this.rng() < this.critChance(id, ab.school, false) || sure;
    const dmg = (dot.tick + this.spellPower(ab.school, id) * dot.coef) * this.spellMult(id, ab.school, target, periodic) * (crit ? this.critMult(ab.school) : 1);
    this.record(id, ab.name, dmg, crit ? 'crit' : 'hit', target.i);
    if (id === 'flamestrike' && periodic) this.rollClearcasting('flamestrikeBurn'); // its own spell, not the cast's
    this.rollRevelation(crit, periodic ? `${id}Burn` : id);
    // Combustion: a Flamestrike ground tick's hit on each enemy adds a stack, and its crit spends a charge (wowsims
    // combustion.go, d9a9987, EV-0197).
    if (id === 'flamestrike' && periodic) this.combustionHit(crit);
    if (crit && this.tal.ignite && isFire(ab.school)) this.ignite(target, dmg * TALENT.ignite.share[this.tal.ignite]);
    if (chill && this.tal.fingersOfFrost && this.rng() < 1 - (1 - TALENT.fingersOfFrost.chance) * (1 - (TALENT.frostbite.chance[this.tal.frostbite] || 0))) {
      this.fofGrants = (this.fofGrants || 0) + 1;
      this.setAura('fingersOfFrost', TALENT.fingersOfFrost.duration, TALENT.fingersOfFrost.charges[this.tal.fingersOfFrost]);
    }
  }

  // Flamestrike's burn: every 2 s on whoever is in the area it landed on (the targets it hit). Each tick is a hit of
  // the tick spell on every enemy (wowsims d9fa503 / 963662b): Ignite takes its crits, Arcane Concentration rolls once
  // per tick, each enemy's hit stacks Combustion and its crit spends a charge (d9a9987), and it neither spends Shatter,
  // Revelation nor Clearcasting.
  groundBurn(id, ab, hit) {
    const b = ab.burn;
    for (let k = 1; k <= b.ticks; k++) {
      this.schedule(this.t + b.period * k, () => { for (const t of hit) if (!t.dead) this.areaTick(id, { ...ab, name: `${ab.name} (DoT)` }, t, b, { periodic: true }); });
    }
  }

  // Fireball's and Pyroblast's damage over time, their own spells (no crits).
  spellDot(id, ab, target) {
    const own = this.own(target);
    const key = `${id}Dot`;
    const token = Symbol(key);
    own[key] = token;
    own[`${key}End`] = this.t + ab.dot.period * ab.dot.ticks;
    for (let k = 1; k <= ab.dot.ticks; k++) {
      this.schedule(this.t + ab.dot.period * k, () => {
        if (own[key] !== token) return;
        // The ticks crit at the spell's crit (wowsims shows crit ticks).
        const crit = this.rng() < this.critChance(id, ab.school, false);
        const dmg = (ab.dot.tick + this.spellPower(ab.school, id) * (ab.dot.coef || 0)) * this.spellMult(id, ab.school, target, true) * (crit ? this.critMult(ab.school) : 1);
        this.record(key, `${ab.name} (DoT)`, dmg, crit ? 'crit' : 'hit', target.i);
      });
    }
  }

  // Ignite (412538): two ticks over 4 s; a new crit adds its share to what has not ticked and starts again. The share
  // loses what the target's level takes off (LEVEL_DAMAGE_MULT; talents_fire.go registerIgnite, wowsims 36b17db).
  ignite(target, share) {
    const amount = share * LEVEL_DAMAGE_MULT;
    const own = this.own(target);
    const { duration, period } = TALENT.ignite;
    const ticks = duration / period;
    const left = own.igniteEnd > this.t ? own.ignitePerTick * own.igniteTicksLeft : 0;
    const token = Symbol('ignite');
    own.ignite = token;
    own.ignitePerTick = (left + amount) / ticks;
    own.igniteTicksLeft = ticks;
    own.igniteEnd = this.t + duration;
    for (let k = 1; k <= ticks; k++) {
      this.schedule(this.t + period * k, () => {
        if (own.ignite !== token) return;
        own.igniteTicksLeft--;
        this.record('ignite', 'Ignite', own.ignitePerTick, 'hit', target.i);
      });
    }
  }
}
