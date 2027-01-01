// The Hunter on the shared caster (classes/caster.js: mana with the five-second rule, casts, the global cooldown), with
// Auto Shot on its own timer: wowsims' ranged auto runs through casts (sim/core/attack.go), so Aimed Shot and Multi-Shot
// do not hold it. The shots, Serpent Sting, Hunter's Mark, Rapid Fire, Aspect of the Hawk and its Quick Shots, the
// Marksmanship and Survival talents. Formulas follow wowsims/forever sim/hunter/*.go.
import {
  ABILITIES, AMMO_DPS, ASPECTS, AURAS, BARRAGE, BEASTSTALKER, DAZED, EFFICIENCY, HAWK, HAWKS, MELEE_ABILITIES, MORTAL_SHOTS, NORMALIZED_SHOT_BONUS, PET, QUICK_STRIKES, QUIVER_HASTE,
  PET_CHARGE, PET_FAMILIES, PET_SPELLS, RANGED, STRIKERS, WILDSTALKER, WILDSTALKER_SHOTS, SCOPES, START_ASPECT, TALENT, TRACKING_FOR, TRAP, TRUESHOT_RAP,
  parseTalents,
} from '../../data/hunter.js';
import { SPELL_MISS } from '../../data/mage.js';
import { CasterFight } from '../caster.js';
import { LEVEL_DAMAGE_MULT } from '../../engine/target.js';

const HOME = 12; // the turret builds' shooting spot, in yards
// The pet's and the hawks' melee against a level 63 boss from behind it: as the warlock's demon (warlock/fight.js), a
// glancing blow 55-75% of a hit, but their crits 4.8% fewer, as your ranged attacks (the wowsims logs' rates).
const PET_MELEE = { miss: 0.08, dodge: 0.065, glance: 0.4, glanceMin: 0.55, glanceMax: 0.75, critSuppression: 0.048 };
const MELEE_REACH = 4; // where the pet stops, in yards (wowsims MoveTo(MaxMeleeRange - 1))
const ORC_COMMAND = 1.05; // Orc: your pet deals 5% more; not the hawks, guardians (sim/core/racials.go applyCommand, a5b7898, EV-0270)
const RANGE_MELEE = 5; // the melee abilities' reach, in yards (as the engine's melee range)
const PET_AUTOCAST_STEP = 0.81; // the pet's autocast decides in steps this long, two after a cast (wowsims 2ea3736 core/pet.go PetAutocastStep, EV-0187; was 0.8)
const PET_HEARTBEAT = 5.25; // the pet heartbeat, in seconds (sim/core/constants.go PetUpdateInterval)

const NO_RANGED = { name: 'No ranged weapon', min: 1, max: 1, speed: 3, norm: 2.8, flat: 0 };
const UNARMED = { name: 'Unarmed', min: 1, max: 2, speed: 2, norm: 2.4, flat: 0 };
const SNIPER_SPENDERS = new Set(['auto', 'arcaneShot', 'multiShot', 'aimedShot', 'aimedShotRank1']); // 1310786 effect 2's class mask 399873

export class HunterFight extends CasterFight {
  static ABILITIES = ABILITIES;
  static AURA_NAMES = Object.fromEntries(Object.entries(AURAS).map(([id, a]) => [id, a.name]));
  static PREPULL = new Set(['huntersMark', ...ASPECTS]);

  constructor(sheet, opts, rng = Math.random, encounter = null) {
    super(sheet, opts, rng, encounter);
    const t = this.tal = parseTalents(sheet.talents);
    this.initMana(0, this.racial.maxRageMult || 1);
    // Lightning Reflexes: more Agility, so more crit and ranged attack power.
    const agiMore = (sheet.agi || 0) * (TALENT.lightningReflexes.agi[t.lightningReflexes] || 0);
    this.agiMore = agiMore;
    // Auto Shot: the bow, gun or crossbow with the arrows' damage per second.
    const r = sheet.ranged || NO_RANGED;
    const scope = SCOPES[r.scope] || {};
    this.c = {
      ...sheet,
      mh: { ...r, flat: (r.flat || 0) + AMMO_DPS * r.speed },
      oh: null,
      // A sharpening stone's crit stays on the melee weapon.
      critPct: sheet.critPct - (sheet.imbueCritPct || 0) + (TALENT.lethalAttacks.critPct[t.lethalAttacks] || 0) + agiMore * this.cs.critPerAgi,
      hitPct: sheet.hitPct + (TALENT.surefooted.hitPct[t.surefooted] || 0),
    };
    this.scopeHit = scope.hitPct || 0;
    this.scopeCrit = scope.critPct || 0;
    // The melee weapons (one, or two to dual wield) swing on their own timers in melee range (meleeSwing); Auto Shot
    // keeps the fight's main-hand timer.
    this.meleeWeapon = sheet.mh || UNARMED;
    this.meleeOffhand = sheet.oh || null;
    this.meleeMode = false;
    this.meleeAt = { mh: Infinity, oh: Infinity };
    this.meleeTok = { mh: null, oh: null };
    this.meleeHeld = { mh: false, oh: false };
    this.meleePause = 0; // Volley's channel end: no white swing before it
    this.meleeAttackOn = false;
    this.lastMelee = -Infinity;
    this.lastRanged = -Infinity;
    this.rangedOff = false;
    this.held = 'ranged';
    this.rapBase = (sheet.rap || 0) + agiMore * this.cs.rangedApPerAgi + this.int * (TALENT.carefulAim.rapPerInt[t.carefulAim] || 0)
      + (t.trueshotAura ? TRUESHOT_RAP : 0);
    this.dual = false;
    this.mhNext = 0; // Auto Shot aims (RANGED.windup over ranged haste) at the pull
    this.windupEnd = 0;
    this.windupDur = 0; // the running aim's length, at the ranged haste it started with
    this.reloadEnd = 0;
    this.releaseAt = 0; // when the next shot would go uncontested (attack.go naturalReadyAt); 0 before the first
    this.home = HOME;
    this.geo = { ...this.geo, dist: this.geo.dist.map(() => HOME) };
    // Beast Mastery: the tamed pet (the build's Raptor, or the family you pick) and the hawks Summon Hawk leaves.
    const kind = HunterFight.petKind(sheet);
    const family = kind && PET_FAMILIES[kind];
    this.pet = family
      ? this.initPet({ kind, category: 'hunter', ...family, focus: PET.focus.max, cds: {}, gcdEnd: 0, swingAt: Infinity, actAt: Infinity, focusAt: Infinity }, family.abilities.map((a) => a.id))
      : null;
    this.hawks = [];
    this.nextHawk = 0;
    // The aspect you hold (Aspect of the Hawk from before the pull) and the traps lying on the ground.
    this.aspect = START_ASPECT;
    this.setAura(START_ASPECT, Infinity);
    // Tracking: the encounter's creature type, tracked from the start (opts.creature, js/data/creatures.js); a
    // training dummy (no type) counts as whatever you track, as wowsims takes every target.
    this.tracking = TRACKING_FOR[this.o.creature] || null;
    if (this.tracking) this.setAura(this.tracking, Infinity);
    this.traps = [];
    this.trapSeq = 0;
  }

  // ---- stats ---------------------------------------------------------------------------------------------

  // Ranged attack power against a target: yours, Aspect of the Hawk, Hunter's Mark on it, temporary Agility, the racial.
  rap(target = this.target) {
    const tmp = this.tempStats(); // rap: a buff's ranged attack power against this creature type (a slaying potion)
    let rap = this.rapBase + tmp.agi * this.cs.rangedApPerAgi * (this.c.statMult || 1) + (tmp.rap || 0);
    if (this.aspect === 'aspectOfTheHawk') rap += HAWK.rap;
    if (target && this.own(target).hmEnd > this.t) rap += ABILITIES.huntersMark.rap;
    const r = this.racialActive();
    if (r && r.apMult) rap *= r.apMult;
    return target ? rap + this.beastAp() : rap;
  }

  // Ranged haste: the quiver, Rapid Fire, Quick Shots, haste from items and enchants (Arcanum of Rapidity) and the racial.
  // Casts take it too.
  hasteMult() {
    let h = (1 + QUIVER_HASTE) * this.tempStats().hasteMult * this.wildstalkerHaste() * (this.c.enchantSpeedMult || 1);
    if (this.aura('rapidFire')) h *= 1 + ABILITIES.rapidFire.haste;
    if (this.aura('quickShots')) h *= 1 + HAWK.quickShots;
    const r = this.racialActive();
    if (r && r.hasteMult) h *= r.hasteMult;
    return h;
  }

  // Melee attack power: Lightning Reflexes' Agility, Careful Aim's Intellect (1223984 effect 2: melee as well as ranged),
  // Aspect of the Beast's on top. Melee haste: its Quick Strikes.
  ap() {
    return this.ownAp() + this.beastAp();
  }
  // Wildstalker Armor 4 pieces: melee and ranged attack power against Beasts (1301078: A_MOD_MELEE_ATTACK_POWER_VERSUS, and
  // A_MOD_RANGED_ATTACK_POWER_VERSUS since build 71542, wowsims 0f81cfd), on the attack tables, so rap() adds it only
  // against a target. The pet and the hawks take their share of it as it is now (petAp, hawkSwing; wowsims 47b9090, EV-0336).
  beastAp() { return this.setCount('Wildstalker Armor') >= 4 && this.o.creature === 'beast' ? WILDSTALKER.beastAp : 0; }
  setCount(name) { return (this.c.sets || {})[name] || 0; }
  // Wildstalker Armor 2 pieces: +1% attack and casting speed (1300945).
  wildstalkerHaste() { return this.setCount('Wildstalker Armor') >= 2 ? 1 + WILDSTALKER.haste : 1; }
  ownAp() {
    return super.ap() + this.agiMore * this.cs.apPerAgi + this.int * (TALENT.carefulAim.rapPerInt[this.tal.carefulAim] || 0)
      + (this.aspect === 'aspectOfTheBeast' ? ABILITIES.aspectOfTheBeast.ap : 0) + (this.aura('furiousHowl') ? PET_SPELLS.furiousHowl.ap : 0);
  }
  // Rapid Fire's 40% melee haste too (3045's A_MOD_MELEE_HASTE_3).
  applyHasteBonus(h) {
    h *= this.wildstalkerHaste();
    if (this.aura('rapidFire')) h *= 1 + ABILITIES.rapidFire.meleeHaste;
    return this.aura('quickStrikes') ? h * (1 + QUICK_STRIKES.haste) : h;
  }
  // Cast speed: Wind Blessed's 2% and Berserking's 10% (sim/core/racials.go); ranged haste is not cast speed.
  castSpeedMult() {
    const r = this.racialActive();
    return (this.c.attackSpeedMult || 1) * (r && r.hasteMult ? r.hasteMult : 1) * this.wildstalkerHaste();
  }
  // Aspect of the Monkey's dodge (Improved Aspect of the Monkey more).
  bonusDodge() {
    return this.aspect === 'aspectOfTheMonkey' ? ABILITIES.aspectOfTheMonkey.dodge + (TALENT.improvedAspectOfTheMonkey.dodge[this.tal.improvedAspectOfTheMonkey] || 0) : 0;
  }
  // Your Scorpid Sting on an attacker: its swings at you miss more.
  bonusMiss(attacker) { return attacker && this.own(attacker).scorpidStingEnd > this.t ? ABILITIES.scorpidSting.hit : 0; }

  // How fast you run (the world reads it): Aspect of the Cheetah or the Pack (Pathfinding more) unless dazed, Strider
  // Kick.
  moveSpeedMult() {
    let m = 1;
    const ab = ABILITIES[this.aspect];
    if (ab && ab.speed) m *= 1 + ab.speed + (TALENT.pathfinding.speed[this.tal.pathfinding] || 0);
    if (this.aura('dazed')) m *= 1 - DAZED.slow;
    if (this.aura('striderKick')) m *= 1.3;
    return m;
  }
  // Struck in Aspect of the Cheetah or the Pack: dazed.
  onDamageTaken(...args) {
    super.onDamageTaken(...args);
    if (ABILITIES[this.aspect] && ABILITIES[this.aspect].daze) this.setAura('dazed', DAZED.duration);
  }

  // Everything you deal: Lone Wolf (no pet), Improved Tracking (while you track the target's type), Focused Fire
  // (with the pet out).
  applyDamageBonus(m) {
    const t = this.tal;
    const tracked = this.tracksTarget() ? TALENT.improvedTracking.dmg[t.improvedTracking] || 0 : 0;
    return m * (1 + TALENT.loneWolf.dmg * (t.loneWolf && !this.pet ? 1 : 0)) * (1 + tracked) * this.focusedFire();
  }
  // Whether you track the target's creature type. Only the types a Track spell names count (wowsims 8aa26cc,
  // talents_survival.go trackCreatureSpells): a training dummy (mechanical) and a boss of no type (wowsims' default
  // target since 49333c3) never.
  tracksTarget() {
    if (!this.o.creature) return false;
    return !!this.tracking && ABILITIES[this.tracking].tracking === this.o.creature;
  }
  takeTracking(id) {
    if (this.tracking) this.dropAura(this.tracking);
    this.tracking = id;
    this.setAura(id, Infinity);
  }
  focusedFire() { return this.pet ? 1 + (TALENT.focusedFire.dmg[this.tal.focusedFire] || 0) : 1; }

  // The scope's hit is the ranged weapon's; a sharpening stone's crit the melee weapon's.
  addHitBonus(hand, hit) { return this.meleeMode ? hit : hit + this.scopeHit; }
  addCritBonus(crit) { return this.meleeMode ? crit + (this.c.imbueCritPct || 0) : crit; }
  weapon(hand) { return this.meleeMode ? (hand === 'oh' ? this.meleeOffhand : this.meleeWeapon) : super.weapon(hand); }
  dualWieldMiss() { return this.meleeMode && !!this.meleeOffhand; }

  // Ranged Weapon Specialization; Barrage on Aimed Shot and Multi-Shot; the magic schools take Curse of the Elements.
  shotMult(id, school, target) {
    const t = this.tal;
    let m = this.damageMult();
    m *= 1 + (TALENT.rangedWeaponSpecialization.dmg[t.rangedWeaponSpecialization] || 0);
    if (BARRAGE.has(id)) m *= 1 + (TALENT.barrage.dmg[t.barrage] || 0);
    if (school !== 'physical') m *= (1 + (this.enc.raid.spellDmgTaken || this.c.raidSpellDmgTaken || 0)) * this.spellVulnMult(target);
    const r = this.racialActive();
    if (r && r.damagePct && r.abilities && r.abilities.includes(id)) m *= 1 + r.damagePct / 100;
    return m;
  }

  // Mortal Shots raises the shots' crit bonus.
  shotCritMult(id) { return 1 + (1 + (MORTAL_SHOTS.has(id) ? TALENT.mortalShots.critBonus[this.tal.mortalShots] || 0 : 0)); }

  // A ranged roll: a miss, else a crit or a hit (no dodge, parry or glancing).
  rollRanged() {
    if (this.rng() < Math.max(0, RANGED.miss - this.hitPct('mh') / 100)) return 'miss';
    return this.rng() < Math.max(0, this.rangedCritPct() / 100 - RANGED.critSuppression) ? 'crit' : 'hit';
  }
  // The crit of a ranged attack: yours with the scope's (the hawks and the pet have no scope).
  rangedCritPct(target) { return this.critPct() + (this.scopeCrit || 0) + this.lowHealthCrit(target); }

  // The weapon's roll plus ranged attack power, at the weapon's speed or normalized.
  rangedDamage(normalized, target) {
    const w = this.c.mh;
    return w.min + this.rng() * (w.max - w.min) + w.flat + this.rap(target) / 14 * (normalized ? w.norm : w.speed);
  }

  // A shot's damage on a target, recorded; Judgement of Wisdom on a hit.
  shoot(id, name, raw, target, { school = 'physical', outcome = this.rollRanged() } = {}) {
    let dmg = 0;
    if (outcome !== 'miss') {
      dmg = raw();
      if (school === 'physical') dmg = (dmg + this.physDmgBonus(target)) * this.armorMult(target);
      dmg *= this.shotMult(id, school, target);
      if (outcome === 'crit') dmg *= this.shotCritMult(id);
      this.judgementOfWisdom();
    }
    this.record(id, name, dmg, outcome, target.i);
    this.afterAttack(id, outcome, target);
    return outcome;
  }

  // After any attack: Expose Prey off a target with your Hunter's Mark (a Mongoose Bite window); Resourcefulness off a
  // melee or ranged ability's crit (not an autoattack's).
  afterAttack(id, outcome, target) {
    const t = this.tal;
    this.spendSniperCharge(id);
    if (t.exposePrey && this.own(target).hmEnd > this.t && this.rng() < TALENT.exposePrey.chance[t.exposePrey]) this.setAura('exposePrey', TALENT.exposePrey.window);
    if (t.resourcefulness && outcome === 'crit' && id !== 'auto' && id !== 'mh' && this.rng() < TALENT.resourcefulness.chance[t.resourcefulness]) {
      this.setAura('resourcefulness', TALENT.resourcefulness.duration);
    }
  }

  // ---- melee ------------------------------------------------------------------------------------------------

  // A melee ability's crit: Savage Strikes more often, Predator's Edge bigger (the hunter's yellow hits are these).
  // Raptor Strike takes Predator's Edge twice, compounded: 1 + (1 + share)², 2.69x at 5/5 (wowsims 258ef0d
  // raptor_strike.go, EV-0134); Mongoose Bite and Strider Kick 1 + (1 + share), 2.30x.
  critMultiplier(yellow) {
    if (!yellow) return 2;
    const share = TALENT.predatorsEdge.critDmg[this.tal.predatorsEdge] || 0;
    return this.striking === 'raptorStrike' ? 1 + (1 + share) ** 2 : 2 + share;
  }

  // Raptor Strike, Mongoose Bite, Wing Clip, Strider Kick: one roll as a special, the melee weapon's procs.
  meleeStrike(id, target) {
    const ab = ABILITIES[id];
    this.meleeMode = true;
    const outcome = this.rollYellow('mh', target, TALENT.savageStrikes.critPct[this.tal.savageStrikes] || 0, !!ab.unavoidable);
    const raw = this.landed(outcome) ? (ab.flat != null ? ab.flat : this.weaponDamage('mh', !!ab.normalized) * (ab.weaponPct || 1) + (ab.bonus || 0)) : 0;
    this.striking = id;
    const dmg = this.deal(id, ab.name, raw, outcome, target, { yellow: true });
    this.striking = null;
    this.afterMelee(outcome, target, { hand: 'mh' });
    if (this.landed(outcome)) this.maybeWindfury(); // Raptor Strike, Mongoose Bite, Wing Clip and Strider Kick roll Windfury Totem (wowsims 8f415b4)
    this.meleeMode = false;
    this.held = 'melee';
    this.afterAttack(id, outcome, target);
    if (id === 'mongooseBite' && dmg > 0 && this.tal.laceratingStrikes) this.lacerate(target, dmg * TALENT.laceratingStrikes.share);
    return outcome;
  }

  // Lacerating Strikes: a share of the bite over 21 s. A new bite replaces the bleed outright, even when it ticks for
  // less: the unticked damage is lost and the new share starts a full 7 ticks on a new timer (wowsims 774fc18,
  // talents_survival.go registerLaceratingStrikes). The share loses what the target's level takes off (LEVEL_DAMAGE_MULT,
  // wowsims 36b17db).
  lacerate(target, share) {
    const amount = share * LEVEL_DAMAGE_MULT;
    const L = TALENT.laceratingStrikes;
    const own = this.own(target);
    const token = Symbol('lacerate');
    own.lacerate = token;
    own.lacerateEnd = this.t + L.period * L.ticks;
    own.lacerateTick = amount / L.ticks;
    for (let k = 1; k <= L.ticks; k++) {
      // Its ticks crit at your melee crit (wowsims OutcomeTickPhysicalCrit).
      this.schedule(this.t + L.period * k, () => {
        if (own.lacerate !== token) return;
        const crit = this.rng() < (this.critPct() + this.lowHealthCrit(target)) / 100;
        this.record('laceratingStrikes', 'Lacerating Strikes', own.lacerateTick * (crit ? 2 : 1), crit ? 'crit' : 'hit', target.i);
      });
    }
  }

  // You dodged a melee attack: Mongoose Bite for 5 s (Defensive State); you parried: Counterattack for 5 s.
  onAvoid(outcome) {
    if (outcome === 'dodge') this.setAura('defensiveState', 5);
    if (outcome === 'parry' && this.tal.counterattack) this.setAura('counterattackWindow', 5);
  }

  // Volley (wowsims volley.go, 47a1687/d7a3412): a wave each tick of the channel, the first a tick after the cast, on
  // every enemy in the area at your target (no cap): 112 + 3% of ranged attack power against that enemy (Hunter's Mark
  // on it counts), on the ranged hit and crit tables, a crit for double (Mortal Shots more), Barrage on it. Cast speed
  // shortens the ticks and the channel with them, six waves always; ranged haste does not.
  channelPeriod(id) { return id === 'volley' ? ABILITIES.volley.channel / ABILITIES.volley.ticks / this.castSpeedMult() : super.channelPeriod(id); }
  channelTick(c) {
    if (c.id !== 'volley') return;
    const ab = ABILITIES.volley;
    for (const t of this.areaTargets(ab.radius, true)) {
      const outcome = this.rollRanged();
      let dmg = 0;
      if (outcome !== 'miss') {
        dmg = (ab.tick + ab.rapCoef * this.rap(t)) * this.shotMult('volley', ab.school, t);
        if (outcome === 'crit') dmg *= this.shotCritMult('volley');
      }
      this.record('volley', ab.name, dmg, outcome, t.i);
    }
  }
  // Auto Shot aims no shot while Volley channels: an aim under way is dropped, and its swing timer runs on, so a shot
  // that came due aims when the channel ends or is cut short (volley.go DelayRangedUntil / ResumeRangedAt). The
  // weapons swing no white attack while it channels either (wowsims f17764d, EV-0265): a swing due before the channel
  // ends goes at its end (attack.go PauseMeleeBy), and a channel cut short gives the swings their times back, never
  // later than the pause put them nor in the past (ResumeMeleeAt).
  beginChannel(id) {
    super.beginChannel(id);
    if (id !== 'volley' || !this.casting) return;
    if (this.windupEnd) { this.windupEnd = 0; this.mhNext = this.reloadEnd || this.t; }
    this.rangedPause = this.casting.end;
    this.mhNext = Math.max(this.mhNext, this.rangedPause);
    this.meleePause = this.casting.end;
    this.meleePausedFrom = { ...this.meleeAt };
    for (const hand of ['mh', 'oh']) {
      if (hand === 'oh' && !this.meleeOffhand) continue;
      if (this.meleeTok[hand] && !this.meleeHeld[hand] && this.meleeAt[hand] < this.meleePause) this.scheduleMelee(hand, this.meleePause);
    }
  }
  onChannelCancelled(c) {
    super.onChannelCancelled(c);
    if (c.id !== 'volley' || !(this.rangedPause > this.t)) return;
    const was = this.rangedPause;
    this.rangedPause = this.t;
    if (this.mhNext === was) this.mhNext = Math.max(this.t, this.reloadEnd || this.t);
    this.meleePause = this.t;
    for (const hand of ['mh', 'oh']) {
      if (hand === 'oh' && !this.meleeOffhand) continue;
      const at = Math.max(this.t, (this.meleePausedFrom || {})[hand] ?? Infinity);
      if (this.meleeTok[hand] && !this.meleeHeld[hand] && at < this.meleeAt[hand]) this.scheduleMelee(hand, at);
    }
  }

  // ---- Auto Shot ----------------------------------------------------------------------------------------------

  // In range (8 to 35 yards), facing, standing still: Auto Shot fires every swing; otherwise it looks again shortly.
  // In melee range (5 yards) the melee weapon swings instead, moving or not; between 5 and 8 yards neither reaches.
  inRange(i = this.primary) {
    const d = this.geo.dist[i];
    return d >= RANGED.minRange && d <= this.maxRange();
  }
  // A shot's reach: Sniper Shot's 45 yards or the rest's 35, Hawk Eye's yards on all; Sniper Shot's buff on the others.
  maxRange(id = 'auto') {
    const own = id === 'sniperShot' ? ABILITIES.sniperShot.range : RANGED.maxRange;
    const buff = id !== 'sniperShot' && this.aura('sniperShot') ? ABILITIES.sniperShot.buff.yards : 0;
    return own + buff + (TALENT.hawkEye.yards[this.tal.hawkEye] || 0);
  }
  // A shot the range mod names (1310786 effect 2's class mask: Auto Shot, Arcane Shot, Multi-Shot, Aimed Shot) spends a
  // charge of Sniper Shot's buff at its cast result, a miss included, one per cast however many it hits; Serpent Sting,
  // Scorpid Sting and Volley keep it (wowsims sniper_shot.go, fbdf393, EV-0198).
  spendSniperCharge(id) {
    const a = this.aura('sniperShot');
    if (!a || !SNIPER_SPENDERS.has(id)) return;
    if (this.sniperSpent === id && this.sniperSpentAt === this.t) return;
    this.sniperSpent = id;
    this.sniperSpentAt = this.t;
    if (--a.stacks <= 0) this.dropAura('sniperShot'); else this.emit({ type: 'aura', id: 'sniperShot' });
  }
  // A due Auto Shot first aims for 0.5 s over your ranged haste (wowsims' windup, hasted since PR 733), which casts do
  // not stop and moving does; out of range, facing away or moving, it looks again every 0.5 s.
  windup() { return RANGED.windup / this.hasteMult(); }
  swing(hand) {
    if (hand !== 'mh') { this.ohNext = Infinity; return; }
    // Out of range (in melee too) the shot waits until you are back in range (setGeometry), looking again meanwhile.
    if (!this.inRange()) { this.windupEnd = 0; this.rangedOff = true; this.mhNext = this.t + RANGED.retry; return; }
    if (!this.geo.facing || this.geo.moving) { this.windupEnd = 0; this.mhNext = this.t + RANGED.retry; return; }
    if (this.rangedPause > this.t + 1e-9) { this.windupEnd = 0; this.mhNext = this.rangedPause; return; } // Volley channels
    // Starting an aim turns the melee attack off (attack.go: meleeAttackOn).
    if (!this.windupEnd) {
      this.windupDur = this.windup();
      this.windupEnd = this.t + this.windupDur;
      if (!this.releaseAt) this.releaseAt = this.windupEnd;
      this.mhNext = this.windupEnd;
      this.meleeAttackOn = false;
      return;
    }
    this.windupEnd = 0;
    this.rangedOff = false;
    this.lastMhSwing = this.t;
    this.lastRanged = this.t;
    // The next shot is timed before this one goes (wowsims sets the swing timer before the cast), so Quick Shots from
    // this shot speeds up the one after next. The aim is part of the swing: the next one starts aiming its hasted windup
    // before the weapon's speed is up (attack.go windupStartAt).
    this.releaseAt = this.t + this.c.mh.speed / this.hasteMult();
    this.mhNext = this.releaseAt - this.windup();
    this.reloadEnd = this.mhNext; // when the next aim can start, however long a move then holds it
    const target = this.target;
    const o = this.shoot('auto', 'Auto Shot', () => this.rangedDamage(false, target), target);
    // Aspect of the Hawk's Quick Shots, at the release (a miss too); Beaststalker Armor's mana on a hit.
    if (this.aspect === 'aspectOfTheHawk' && this.tal.deadlyAspects && this.rng() < TALENT.deadlyAspects.quickShots[this.tal.deadlyAspects]) this.setAura('quickShots', HAWK.quickShotsDuration);
    if (o !== 'miss' && (this.c.sets || {})['Beaststalker Armor'] >= 5 && this.rng() < BEASTSTALKER.chance) this.addMana(BEASTSTALKER.mana, 'Sudden Insight');
    // An aura from the shot (Quick Shots) moves only the next aim's start, not the release (rescaleSwings).
  }

  // Moving stops an aim under way (the shot waits on the retry timer); stopping lets a due shot go a reaction time
  // later (sim/core/attack.go cancelRangedWindup, resumeHeldRangedSwing). autoClippedAt: when your move cut an aim.
  setGeometry(geo) {
    const was = this.geo.moving;
    super.setGeometry(geo);
    if (!this.started || this.over) return;
    if (this.traps.length) this.checkTraps();
    // Back in Auto Shot's range: a shot that came due aims now, one still reloading when its aim is due (attack.go
    // EnableRangedSwing, scheduleRangedSwing).
    if (this.rangedOff && this.inRange() && !geo.moving && geo.facing) {
      this.rangedOff = false;
      this.windupEnd = 0;
      this.mhNext = Math.max(this.t, this.reloadEnd || 0);
    }
    // In melee reach: the attack turns on, and a swing that came due out of reach goes now.
    if (this.canMelee()) {
      this.startMeleeAttack();
      for (const hand of ['mh', 'oh']) if (this.meleeHeld[hand]) { this.meleeHeld[hand] = false; this.scheduleMelee(hand, this.t); }
    }
    if (!was && geo.moving && this.windupEnd) {
      this.windupEnd = 0;
      this.mhNext = this.t + RANGED.retry;
      this.autoClippedAt = this.t;
    } else if (was && !geo.moving && !this.windupEnd && this.inRange() && (this.reloadEnd || 0) <= this.t) {
      this.mhNext = this.t + RANGED.reaction; // a held shot waits a reaction time after the move (reactionUntil)
    }
  }

  // The swing bar (hud.js): the ranged reload and aim, or the melee weapon's swing.
  swingState() {
    if (this.held === 'melee') return { kind: 'melee', next: Math.max(this.t, this.meleeAt.mh), dur: this.meleeWeapon.speed / super.hasteMult() };
    const dur = this.c.mh.speed / this.hasteMult();
    const aim = this.windupEnd ? this.windupDur : this.windup();
    const aimStart = this.windupEnd ? this.windupEnd - aim : this.mhNext;
    return { kind: 'ranged', dur, aim, aimStart, fire: aimStart + aim, aiming: !!this.windupEnd,
      held: this.geo.moving && (this.reloadEnd || 0) <= this.t, clippedAt: this.autoClippedAt };
  }

  // A white swing of the melee weapon: melee attack power, hit and crit, at melee haste (no quiver, Rapid Fire or
  // Quick Shots), with the weapon's procs and Windfury.
  // A queued Raptor Strike takes the swing's place when it can still go (its cooldown, your mana).
  // The melee timers (attack.go): each hand's next swing as a scheduled event. A swing due out of reach waits, ready,
  // and goes the moment you are in reach (setGeometry). The off hand starts half a swing after the main hand.
  scheduleMelee(hand, at) {
    const tok = Symbol(hand);
    this.meleeTok[hand] = tok;
    this.meleeAt[hand] = at;
    this.schedule(at, () => {
      if (this.meleeTok[hand] !== tok || this.over) return;
      if (this.meleePause > this.t + 1e-9) { this.scheduleMelee(hand, this.meleePause); return; } // Volley channels
      if (!this.canMelee()) { this.meleeHeld[hand] = true; return; }
      this.startMeleeAttack();
      this.meleeSwing(hand);
    });
  }
  // The melee attack turning on (in reach, or after an aim turned it off): the off hand comes no sooner than half a
  // swing from now (attack.go StartMeleeAttack).
  startMeleeAttack() {
    if (this.meleeAttackOn) return;
    this.meleeAttackOn = true;
    if (!this.meleeOffhand) return;
    const at = Math.max(this.meleeAt.oh, this.t + this.meleeOffhand.speed / super.hasteMult() / 2);
    if (at !== this.meleeAt.oh || !this.meleeTok.oh) { this.meleeHeld.oh = false; this.scheduleMelee('oh', at); }
  }
  meleeSpeed(hand) { return (hand === 'oh' ? this.meleeOffhand : this.meleeWeapon).speed / super.hasteMult(); }

  // An item swap: the bow, gun or crossbow is the fight's main hand here, the melee weapons swing on their own timers.
  equipWeapons(to) {
    super.equipWeapons(to);
    const r = to.ranged || NO_RANGED;
    this.c.mh = { ...r, flat: (r.flat || 0) + AMMO_DPS * r.speed };
    this.scopeHit = (SCOPES[r.scope] || {}).hitPct || 0;
    this.scopeCrit = (SCOPES[r.scope] || {}).critPct || 0;
    this.meleeWeapon = to.mh || UNARMED;
    this.meleeOffhand = to.oh || null;
  }
  onItemSwap(delta) {
    const { agiMore, int } = this;
    super.onItemSwap(delta);
    this.agiMore += (delta.agi || 0) * (TALENT.lightningReflexes.agi[this.tal.lightningReflexes] || 0);
    const agi = this.agiMore - agiMore;
    this.c.critPct += agi * this.cs.critPerAgi - (delta.imbueCritPct || 0);
    this.rapBase += (delta.rap || 0) + agi * this.cs.rangedApPerAgi + (this.int - int) * (TALENT.carefulAim.rapPerInt[this.tal.carefulAim] || 0);
  }
  // The swings start over: Auto Shot a whole swing away (attack.go StopRangedUntil), the melee timers at the new speed.
  resetSwings() {
    this.windupEnd = 0;
    this.releaseAt = this.t + this.c.mh.speed / this.hasteMult();
    this.mhNext = this.releaseAt - this.windup();
    this.reloadEnd = this.mhNext;
    this.meleeHeld = { mh: false, oh: false };
    this.scheduleMelee('mh', this.t + this.meleeSpeed('mh'));
    if (this.meleeOffhand) this.scheduleMelee('oh', this.t + this.meleeSpeed('oh'));
    else { this.meleeTok.oh = null; this.meleeAt.oh = Infinity; }
  }

  meleeSwing(hand = 'mh') {
    this.held = 'melee';
    const target = this.target;
    // A melee swing starts Auto Shot over: the next shot is a whole ranged swing away (the weave's cost).
    this.windupEnd = 0;
    this.releaseAt = this.t + this.c.mh.speed / this.hasteMult(); // attack.go StopRangedUntil
    this.mhNext = this.releaseAt - this.windup();
    this.reloadEnd = this.mhNext;
    this.scheduleMelee(hand, this.t + this.meleeSpeed(hand));
    if (hand === 'oh') {
      this.meleeMode = true;
      this.whiteSwing('oh', 0);
      this.meleeMode = false;
      this.afterAttack('oh', null, target);
      return;
    }
    this.lastMhSwing = this.t;
    this.lastMelee = this.t;
    if (this.raptorQueued) {
      this.raptorQueued = false;
      if (this.cdLeft('raptorStrike') <= 0 && this.mana >= this.cost('raptorStrike')) {
        this.spendMana(this.cost('raptorStrike'), 'raptorStrike');
        this.cds.raptorStrike = this.t + this.cooldownFor('raptorStrike');
        this.because('raptorStrike', () => this.meleeStrike('raptorStrike', target));
        return;
      }
    }
    this.meleeMode = true;
    const outcome = this.whiteSwing('mh', 0);
    this.meleeMode = false;
    if (this.landed(outcome)) this.quickStrikes();
    this.afterAttack('mh', null, target);
  }
  // Aspect of the Beast's Quick Strikes, at Deadly Aspects' chance, off a landed white swing.
  quickStrikes() {
    if (this.aspect === 'aspectOfTheBeast' && this.tal.deadlyAspects
      && this.rng() < TALENT.deadlyAspects.quickStrikes[this.tal.deadlyAspects]) this.setAura('quickStrikes', QUICK_STRIKES.duration);
  }
  // Windfury Totem's strike counts as a main-hand swing (wowsims e99451f, EV-0136): a landed one rolls Quick Strikes
  // through the row's melee swing bit (aspects.go registerDeadlyAspects).
  onWindfuryHit() { this.quickStrikes(); }

  // Where you stand against a target, for the range displays: 'melee' (5 yards, your melee weapon and abilities),
  // 'dead' (5 to 8: neither reaches), 'ranged' (8 to 35, Auto Shot and the shots) or 'out' (past 35).
  rangeZone(i = this.primary) {
    const d = this.geo.dist[i];
    if (d <= RANGE_MELEE) return 'melee';
    if (d < RANGED.minRange) return 'dead';
    return d <= this.maxRange() ? 'ranged' : 'out';
  }

  // The weapon in the hands: the melee one in melee range, the ranged one from Auto Shot's 8 yards; between the two
  // the last one stays out.
  heldWeapon() {
    if (this.inMelee()) this.held = 'melee';
    else if (this.geo.dist[this.primary] >= RANGED.minRange) this.held = 'ranged';
    return this.held;
  }

  // ---- shots ---------------------------------------------------------------------------------------------

  cost(id) {
    const ab = ABILITIES[id];
    if (!ab) return 0;
    let cost = ab.costPct ? Math.round(ab.costPct * this.cs.base.mana) : ab.cost || 0;
    if (EFFICIENCY.has(id)) cost *= 1 - (TALENT.efficiency.cost[this.tal.efficiency] || 0);
    if (MELEE_ABILITIES.has(id)) cost *= 1 - (TALENT.resourcefulness.cost[this.tal.resourcefulness] || 0);
    if (id === 'arcaneShot' && this.setCount("Striker's Garb") >= 3) cost *= 1 - STRIKERS.arcaneShotCost; // 26173, a pct mod: multiplied
    const r = this.racialActive();
    if (r && r.costPct && r.abilities && r.abilities.includes(id)) cost *= 1 + r.costPct / 100;
    return Math.max(0, cost);
  }

  cooldownBonus(id, cd) {
    if (id === 'arcaneShot') return cd - (TALENT.improvedArcaneShot.cd[this.tal.improvedArcaneShot] || 0);
    // Flat cooldown mods first, then the multipliers (wowsims spell_mod.go: CD.Duration + flat, times CdMultiplier).
    if (id === 'rapidFire') return cd - (TALENT.rapidKilling.rapidFireCd[this.tal.rapidKilling] || 0) - (this.setCount("Striker's Garb") >= 5 ? STRIKERS.rapidFireCd : 0);
    if (WILDSTALKER_SHOTS.has(id) && this.setCount('Wildstalker Armor') >= 5) return cd - WILDSTALKER.shotCd;
    if (ABILITIES[id].trap) {
      // Wildstalker 3 pieces: every trap (1325909's mask 0:128, every trap row's; Frost and Freezing Trap's own bits
      // before wowsims 8986b8f, hotfix 114670).
      const flat = this.setCount('Wildstalker Armor') >= 3 ? WILDSTALKER.trapCd : 0;
      return (cd - flat) * (1 - (TALENT.survivalistsDiscipline.trapCd[this.tal.survivalistsDiscipline] || 0));
    }
    return cd;
  }

  // Aimed Shot and Multi-Shot share one cooldown, Strider Kick with them (category 2), Arcane Shot and Summon Hawk one.
  cdLeft(id) {
    const ab = ABILITIES[id];
    if (ab && ab.cdGroup) {
      let left = 0;
      for (const [k, other] of Object.entries(ABILITIES)) if (other.cdGroup === ab.cdGroup) left = Math.max(left, super.cdLeft(k));
      return left;
    }
    return super.cdLeft(id);
  }

  classBlocker(id) {
    const ab = ABILITIES[id];
    if (ab.shot) {
      const d = this.geo.dist[this.primary];
      if (d < RANGED.minRange) return 'Target is too close';
      if (d > this.maxRange(id)) return 'Out of range';
      if (!this.geo.facing) return 'You are facing the wrong way!';
    }
    if (id === 'rapidFire' && this.aura('rapidFire')) return 'Already active';
    if (ab.aspect && this.aspect === id) return 'That aspect is already active';
    if (ab.tracking && this.tracking === id) return 'Already tracking that';
    if (ab.pet && !this.pet) return 'You do not have a pet';
    if (ab.melee) {
      // Raptor Strike queues on the next swing from anywhere (wowsims casts its queue at the pull, 25 yards out).
      if (!ab.nextMelee && this.geo.dist[this.primary] > RANGE_MELEE) return 'Out of range';
      if (!ab.nextMelee && !this.geo.facing) return 'You are facing the wrong way!';
      if (id === 'mongooseBite' && !this.aura('defensiveState') && !this.aura('exposePrey')) return 'Requires a dodge';
      if (id === 'counterattack' && !this.aura('counterattackWindow')) return 'Requires a parry';
      if (id === 'raptorStrike' && this.raptorQueued) return 'Already queued';
    }
    return null;
  }

  // A shot with a cast starts its cooldown when it lands (wowsims: Aimed Shot every 8 sec, not 6); Raptor Strike when
  // the swing it is queued on goes.
  cdOnCast(id) { return !!ABILITIES[id].cd && !ABILITIES[id].castTime && !ABILITIES[id].nextMelee; }

  // Rapid Recuperation (after a Serpent Sting), Resourcefulness and Bestial Discipline: a share of your regen goes on
  // while casting.
  castingShare() {
    const t = this.tal;
    return (this.aura('rapidRecuperation') ? TALENT.rapidRecuperation.casting[t.rapidRecuperation] || 0 : 0)
      + (this.aura('resourcefulness') ? TALENT.resourcefulness.casting : 0) + (TALENT.bestialDiscipline.casting[t.bestialDiscipline] || 0);
  }
  regenAura(id) { return id === 'rapidRecuperation' || id === 'resourcefulness'; }

  completeCast(c) {
    const id = c.id;
    const ab = ABILITIES[id];
    // Raptor Strike waits for the next swing, which spends its mana.
    if (ab.nextMelee) { this.raptorQueued = true; return; }
    this.spendMana(this.cost(id), id);
    if (ab.cd && ab.castTime) this.cds[id] = this.t + this.cooldownFor(id);
    const target = this.target;
    if (ab.aspect) { this.takeAspect(id); return; }
    if (ab.tracking) { this.takeTracking(id); return; }
    if (ab.trap) { this.placeTrap(id); return; }
    switch (id) {
      case 'huntersMark': this.own(target).hmEnd = this.t + ab.duration; return;
      case 'rapidFire': this.setAura('rapidFire', ab.duration); return;
      case 'summonHawk': this.summonHawk(target); return;
      case 'bestialWrath': this.setAura('bestialWrath', ab.duration); return;
      case 'intimidation': this.setAura('intimidation', ab.duration); return;
      case 'racial': {
        const r = this.racial.active;
        this.cds.racial = this.t + r.cd;
        this.setAura('racial', r.duration, 0, { name: r.name, icon: r.icon });
        return;
      }
      case 'sniperShot':
        this.setAura('sniperShot', ab.buff.duration, ab.buff.charges);
        this.shoot(id, ab.name, () => this.rangedDamage(true, target) + ab.base, target);
        return;
      case 'aimedShot': case 'aimedShotRank1': // its 350 (Rank 1: 40) and the 9 the logs add (NORMALIZED_SHOT_BONUS)
        this.shoot(id, ab.name, () => this.rangedDamage(true, target) + ab.base + NORMALIZED_SHOT_BONUS, target);
        return;
      case 'scorpidSting': {
        if (this.rollRanged() === 'miss') { this.record(id, ab.name, 0, 'miss', target.i); return; }
        const own = this.own(target);
        own.serpentSting = null;
        own.serpentStingEnd = 0;
        own.serpentStingId = null;
        own.scorpidStingEnd = this.t + ab.duration;
        return;
      }
      case 'multiShot':
        for (const t of [target, ...this.others(this.maxRange(id))].slice(0, ab.targets)) this.shoot(id, ab.name, () => this.rangedDamage(true, t) + NORMALIZED_SHOT_BONUS, t);
        return;
      case 'arcaneShot':
        this.shoot(id, ab.name, () => ab.base + ab.rapCoef * this.rap(target), target, { school: 'arcane' });
        return;
      case 'mongooseBite':
        this.meleeStrike(id, target);
        this.dropAura('defensiveState');
        this.dropAura('exposePrey');
        return;
      case 'wingClip': case 'wingClipRank1': this.meleeStrike(id, target); return;
      case 'counterattack': this.meleeStrike(id, target); this.dropAura('counterattackWindow'); return;
      case 'striderKick': this.meleeStrike(id, target); this.setAura('striderKick', 3); return;
      case 'serpentSting': case 'serpentStingRank4': {
        this.afterAttack(id, null, target);
        if (this.rollRanged() === 'miss') { this.record(id, ab.name, 0, 'miss', target.i); return; }
        this.judgementOfWisdom();
        this.sting(target, id);
        if (this.tal.rapidRecuperation) this.setAura('rapidRecuperation', TALENT.rapidRecuperation.duration);
        return;
      }
      default: break;
    }
  }

  // ---- aspects and traps ----------------------------------------------------------------------------------

  // One aspect at a time: the new one ends the old (its Quick Shots or Quick Strikes run out on their own).
  takeAspect(id) {
    if (this.aspect) this.dropAura(this.aspect);
    this.aspect = id;
    this.setAura(id, Infinity);
  }

  // A trap at your feet: armed after TRAP.arm plus up to one TRAP.check, a check later TRAP.lateCheck of the time
  // (wowsims 47e69ef traps.go), sprung by the first target within TRAP.radius of it. Its distance to the
  // targets comes from the world (geo.trapDist, by its token) or, with no world, is yours when you placed it.
  placeTrap(id) {
    const trap = { id, token: ++this.trapSeq, armAt: this.t + TRAP.arm + this.rng() * TRAP.check + (this.rng() < TRAP.lateCheck ? TRAP.check : 0), end: this.t + TRAP.life, dist0: [...this.geo.dist] };
    this.traps.push(trap);
    this.emit({ type: 'trap', id, token: trap.token });
    this.schedule(trap.armAt, () => this.checkTraps());
    this.schedule(trap.end, () => {
      if (!this.traps.includes(trap)) return;
      this.traps = this.traps.filter((x) => x !== trap);
      this.emit({ type: 'trapGone', token: trap.token });
    });
  }
  trapDist(trap) { return (this.geo.trapDist && this.geo.trapDist[trap.token]) || trap.dist0; }
  checkTraps() {
    for (const trap of [...this.traps]) {
      if (this.t < trap.armAt) continue;
      const d = this.trapDist(trap);
      const i = this.targets.findIndex((t, k) => !t.dead && d[k] <= TRAP.radius);
      if (i >= 0) this.springTrap(trap, i, d);
    }
  }

  // A spell's hit against a level 63 boss: your spell hit and Survival Tactics.
  trapHits() {
    const hit = (this.c.spellHitPct || 0) + (TALENT.survivalTactics.trapHitPct[this.tal.survivalTactics] || 0);
    return this.rng() >= Math.max(0.01, SPELL_MISS - hit / 100);
  }
  trapMult(target) {
    return this.damageMult() * (1 + (this.enc.raid.spellDmgTaken || this.c.raidSpellDmgTaken || 0)) * this.spellVulnMult(target) * (1 + (TALENT.cleverTraps.dmg[this.tal.cleverTraps] || 0));
  }

  // Immolation Trap burns the target that springs it; Explosive Trap hits every target within 10 yards, then burns the
  // ground; Freezing and Frost Trap hold or slow it (a boss and a dummy are immune).
  springTrap(trap, i, d) {
    this.traps = this.traps.filter((x) => x !== trap);
    const ab = ABILITIES[trap.id];
    const tr = ab.trap;
    const target = this.targets[i];
    this.emit({ type: 'trapSprung', id: trap.id, token: trap.token, target: i });
    // Each hit and tick reads your ranged attack power then, Hunter's Mark on that enemy included (wowsims traps.go).
    const rapShare = (t) => TRAP.rapShare * this.rap(t);
    switch (trap.id) {
      case 'immolationTrap': {
        if (!this.trapHits()) { this.record(trap.id, ab.name, 0, 'miss', i); return; }
        const own = this.own(target);
        own.immolationTrapEnd = this.t + tr.period * tr.ticks;
        for (let k = 1; k <= tr.ticks; k++) {
          this.schedule(this.t + tr.period * k, () => {
            if (target.dead) return;
            const crit = this.rng() < this.baseCritPct / 100; // the ticks crit at your spell crit, as Explosive Trap's
            this.record(trap.id, ab.name, (tr.tick + rapShare(target) / tr.ticks) * this.trapMult(target) * (crit ? TRAP.critMult : 1), crit ? 'crit' : 'hit', i);
          });
        }
        return;
      }
      case 'explosiveTrap': {
        const hit = this.targets.filter((t, k) => !t.dead && d[k] <= tr.radius);
        for (const t of hit) {
          if (!this.trapHits()) { this.record(trap.id, ab.name, 0, 'miss', t.i); continue; }
          const crit = this.rng() < this.baseCritPct / 100;
          const dmg = (tr.hit * (1 + (this.rng() * 2 - 1) * tr.spread) + rapShare(t)) * this.trapMult(t) * (crit ? TRAP.critMult : 1);
          this.record(trap.id, ab.name, dmg, crit ? 'crit' : 'hit', t.i);
        }
        // The ticks take no ranged attack power and roll no hit, only a spell crit (wowsims 47a1687/d7a3412: the
        // effect rank's OutcomeTickMagicCrit; the logs' 1451 ticks never missed).
        for (let k = 1; k <= tr.ticks; k++) {
          this.schedule(this.t + tr.period * k, () => {
            for (const t of hit) {
              if (t.dead) continue;
              const crit = this.rng() < this.baseCritPct / 100;
              this.record(trap.id, ab.name, tr.tick * this.trapMult(t) * (crit ? TRAP.critMult : 1), crit ? 'crit' : 'hit', t.i);
            }
          });
        }
        return;
      }
      default:
        this.emit({ type: 'damage', key: trap.id, name: ab.name, amount: 0, outcome: 'immune', target: i });
    }
  }

  // Serpent Sting's ticks: 100 (Rank 8; Rank 4: 26) + 5% of ranged attack power at each tick (Improved Stings more);
  // they crit as the shots do. A new one starts them again. One Serpent Sting on a target: a lower rank landing on a
  // higher one leaves the higher running (wowsims hunter.go dropOtherSting, the dot's rank group, 16a742d).
  sting(target, id = 'serpentSting') {
    const ab = ABILITIES[id];
    const own = this.own(target);
    const held = own.serpentSting && own.serpentStingEnd > this.t ? ABILITIES[own.serpentStingId || 'serpentSting'] : null;
    if (held && held.rank > ab.rank) return;
    own.scorpidStingEnd = 0;
    const token = Symbol(id);
    own.serpentSting = token;
    own.serpentStingId = id;
    own.serpentStingEnd = this.t + ab.dot.period * ab.dot.ticks;
    for (let k = 1; k <= ab.dot.ticks; k++) {
      this.schedule(this.t + ab.dot.period * k, () => {
        if (own.serpentSting !== token) return;
        const outcome = this.rng() < Math.max(0, this.rangedCritPct() / 100 - RANGED.critSuppression) ? 'crit' : 'hit';
        let dmg = (ab.dot.tick + ab.dot.rapCoef * this.rap(target)) * (1 + (TALENT.improvedStings.serpent[this.tal.improvedStings] || 0));
        dmg *= this.shotMult(id, ab.school, target);
        if (outcome === 'crit') dmg *= this.shotCritMult(id);
        this.record(id, ab.name, dmg, outcome, target.i);
      });
    }
  }

  // ---- the pet --------------------------------------------------------------------------------------------

  // What it inherits: 10% of your higher attack power, taken at the summon and kept while it is out (wowsims 8223020
  // keepSummonStats: it holds through Aspect of the Hawk toggles and gear swaps in the logs), your higher crit (Ferocity
  // on top), your ranged hit. Furious Howl's and the Boar's Charge's are its own. Its 10% of your attack power against
  // the target's creature type (Wildstalker Armor's) follows you while it is out (wowsims 47b9090 / 28c4097 pets.go
  // VersusInheritance, EV-0336).
  petInheritAp() { return PET.apShare * Math.max(this.ownAp(), this.rap(null)); }
  petAp() {
    const p = this.pet;
    const inherited = p.summonAp != null ? p.summonAp : this.petInheritAp();
    return PET.ap + inherited + PET.apShare * this.beastAp() + (this.aura('furiousHowl') ? PET_SPELLS.furiousHowl.ap : 0) + (p.chargeAp || 0);
  }
  petCrit() { return this.critPct() + (TALENT.ferocity.critPct[this.tal.ferocity] || 0); }
  petHitPct() { return this.hitPct('mh'); }
  glanceMult() { return PET_MELEE.glanceMin + this.rng() * (PET_MELEE.glanceMax - PET_MELEE.glanceMin); }
  command() { return this.c.race === 'RaceOrc' ? ORC_COMMAND : 1; }
  // Happy, the Raptor's own, Unleashed Fury, Focused Fire, the Orc's Command, Bestial Wrath; Lone Wolf's bonus taken
  // back off a pet out under it (wowsims talents_marksmanship.go registerLoneWolf, d847055).
  petMult() {
    const t = this.tal;
    let m = PET.happiness * (1 + this.pet.dmg) * (1 + (TALENT.unleashedFury.dmg[t.unleashedFury] || 0)) * this.focusedFire() * this.command();
    if (t.loneWolf) m /= 1 + TALENT.loneWolf.dmg;
    if (this.aura('bestialWrath')) m *= 1 + ABILITIES.bestialWrath.dmg;
    return m;
  }
  // Faster Attack II, which only a Cat carries (wowsims 5a3307e pets.go); Frenzy, the Fox's Trickster's Dance; your
  // melee speed as it last reached the pet (petInherit).
  petAttackSpeed() { return this.pet.fasterAttack ? PET.attackSpeed : 0; }
  petHaste() {
    return (1 + this.petAttackSpeed()) * (this.pet.ownerSpeed || 1) * (this.aura('frenzy') ? 1 + TALENT.frenzy.haste : 1)
      * (this.aura('trickstersDance') ? 1 + PET_SPELLS.trickstersDance.haste : 1);
  }

  // A melee roll of the pet or a hawk: white swings on one roll with glancing blows, specials a landed roll and then
  // a crit roll. Intimidation's charge makes the pet's next attack crit.
  beastRoll(white, crit, hit) {
    const miss = Math.max(0, PET_MELEE.miss - hit / 100);
    // your expertise, inherited; a casting or stunned target dodges nothing (EV-0358)
    const dodge = this.avoidsNothing(this.target) ? 0 : Math.max(0, PET_MELEE.dodge - (this.c.expertisePct || 0) / 100);
    const critChance = Math.max(0, crit / 100 - PET_MELEE.critSuppression);
    const r = this.rng();
    if (r < miss) return 'miss';
    if (r < miss + dodge) return 'dodge';
    if (!white) return this.rng() < critChance ? 'crit' : 'hit';
    if (r < miss + dodge + PET_MELEE.glance) return 'glance';
    return r < miss + dodge + PET_MELEE.glance + critChance ? 'crit' : 'hit';
  }
  // Since the hotfix of 2026-11-24 the white swing takes the crit the pet inherits from you too, as its abilities
  // already did (wowsims a67b8e3 pets.go, EV-0134).
  petRoll(white) {
    const intimidated = !!this.aura('intimidation');
    if (intimidated) this.dropAura('intimidation');
    const crit = this.petCrit();
    return this.beastRoll(white, crit + (intimidated ? 100 : 0), this.petHitPct());
  }

  // A physical hit of the pet in wowsims' order: the multipliers, the target's flat damage taken (Gift of Arthas),
  // armor (not a bleed), then a glance or a crit. The flat amount lands before armor (wowsims c9bbbd4, EV-0154).
  // magic: a Nature ability: no armor, no Gift of Arthas, Curse of the Elements, a crit at 150%.
  petHit(raw, outcome, target, { bleed = false, mult = 1, magic = false } = {}) {
    if (outcome === 'miss' || outcome === 'dodge') return 0;
    let dmg = raw * mult * this.petMult();
    if (magic) return dmg * (1 + (this.enc.raid.spellDmgTaken || this.c.raidSpellDmgTaken || 0)) * this.spellVulnMult(target) * (outcome === 'crit' ? 1.5 : 1);
    dmg += this.physDmgBonus();
    if (!bleed) dmg *= this.armorMult(target);
    if (outcome === 'glance') dmg *= this.glanceMult();
    if (outcome === 'crit') dmg *= 2;
    return dmg;
  }
  // Frenzy off the pet's crits.
  petAfter(outcome) {
    const t = this.tal;
    if (outcome !== 'crit' || !t.frenzy || this.rng() >= TALENT.frenzy.chance[t.frenzy]) return;
    const before = this.petHaste();
    this.setAura('frenzy', TALENT.frenzy.duration);
    this.rescalePet(before);
  }
  // A change of your melee speed reaches the pet at the next pet heartbeat, which rescales the swing under way (wowsims
  // unit.go MultiplyMeleeSpeed, TriggerDelayedPetInheritance; d8ec9e5 kept that against the combat logs).
  petInherit(factor) {
    const p = this.pet;
    if (!p || this.petBeat == null || Math.abs(factor - 1) < 1e-12) return;
    const at = this.petBeat + PET_HEARTBEAT * (Math.floor((this.t - this.petBeat) / PET_HEARTBEAT + 1e-9) + 1);
    this.schedule(at, () => {
      const before = this.petHaste();
      p.ownerSpeed *= factor;
      this.rescalePet(before);
    });
  }
  rescalePet(before) {
    const p = this.pet;
    const after = this.petHaste();
    if (Math.abs(after - before) < 1e-12 || !(p.swingAt > this.t) || !Number.isFinite(p.swingAt)) return;
    this.petSwingAt(this.t + (p.swingAt - this.t) * before / after);
  }
  onAuraExpired(id) {
    if (id === 'frenzy' && this.pet) this.rescalePet(this.petHaste() * (1 + TALENT.frenzy.haste));
    if (id === 'trickstersDance' && this.pet) this.rescalePet(this.petHaste() * (1 + PET_SPELLS.trickstersDance.haste));
  }

  // At the pull the pet Dashes (20 focus) from beside you into melee range, or the Boar Charges, and starts swinging; its
  // focus comes every 0.1 s from a random point.
  startPet() {
    const p = this.pet;
    if (!p) return;
    p.summonAp = this.petInheritAp(); // the summon (EnabledOnStart)
    // The pet swings at your melee speed (wowsims d729b13, HasDynamicMeleeSpeedInheritance: your Rapid Fire, Quick
    // Strikes, Wind Blessed, Berserking; not your ranged haste), taken at once when it is enabled, and each change after
    // at the next pet heartbeat (every 5.25 s from a random point, environment.go heartbeatOffset).
    p.ownerSpeed = this.meleeHaste || 1;
    this.petBeat = this.t + this.rng() * PET_HEARTBEAT;
    this.petFocusAt(this.t + this.rng() * PET.focus.every);
    this.petPull();
  }
  // The pet bar (classes/caster.js) sends it in, Dashing when it has the focus, or calls it back: a recalled pet's
  // swings and abilities stop (their times go to Infinity, which the scheduled ones check).
  petEngage() {
    const p = this.pet;
    if (!p || p.engaged || this.over || !this.started) return;
    p.engaged = true;
    const dist = this.geo.dist[this.primary] || 0;
    const yards = Math.max(0, dist - MELEE_REACH);
    // The closers in the family's order (pets.go castFirstReady): the Boar's Charge from 8 to 25 yards, then Dash.
    const charge = yards > 0 && p.charge && p.focus >= PET_CHARGE.cost && (p.cds.petCharge || 0) <= this.t + 1e-9
      && dist >= PET_CHARGE.minRange && dist <= PET_CHARGE.maxRange;
    const dash = !charge && p.focus >= 20;
    let speed = PET.speed * (dash ? 1 + PET.dash : 1);
    if (charge) {
      p.focus -= PET_CHARGE.cost;
      p.cds.petCharge = this.t + PET_CHARGE.cd;
      p.gcdEnd = this.t + PET.gcd;
      p.chargeAp = PET_CHARGE.ap; // the next swing or ability
      speed = PET.speed * PET_CHARGE.speed;
      this.record('petCharge', PET_CHARGE.name, 0, 'hit', this.primary);
    }
    if (dash) { p.focus -= 20; p.gcdEnd = this.t + PET.gcd; }
    const arrive = this.t + yards / speed;
    const token = p.engageToken = Symbol('engage');
    // On the way it casts what reaches from where it stands (wowsims 8223020: Lightning Breath, Web).
    p.walk = yards > 0 ? { from: this.t, yards, speed } : null;
    if (p.walk) this.petActAt(Math.max(this.t, p.gcdEnd));
    this.schedule(arrive, () => {
      if (p.engageToken !== token || !p.engaged) return;
      p.walk = null;
      this.petSwingAt(this.t);
      this.petActAt(Math.max(this.t, p.gcdEnd));
    });
  }
  // How far the pet stands from its target while it walks in.
  petDistance() {
    const w = this.pet.walk;
    return w ? MELEE_REACH + Math.max(0, w.yards - (this.t - w.from) * w.speed) : MELEE_REACH;
  }
  petDisengage() {
    const p = this.pet;
    if (!p) return;
    p.engaged = false;
    p.engageToken = null;
    p.walk = null;
    p.swingAt = p.actAt = Infinity;
  }
  petCastNow() {
    const p = this.pet;
    if (p && p.engaged && Number.isFinite(p.swingAt)) this.petActAt(Math.max(this.t, p.gcdEnd));
  }
  static petKind(sheet) { const pet = (sheet.classOptions || {}).pet; return PET_FAMILIES[pet] ? pet : null; }
  // The pet you can pick (Character tab): any family, or none (Lone Wolf counts only then).
  static PET_CHOICES = { option: 'pet', label: 'Pet', options: Object.entries(PET_FAMILIES).map(([k, f]) => [k, f.name]) };
  // Each ranged haste aura of yours (A_MOD_RANGED_HASTE) speeds the pet's focus by its haste while it lasts: Quick Shots
  // 1.3, Rapid Fire 1.4, Berserking 1.1; the quiver's haste and the pet's own Frenzy and Bestial Wrath do not (wowsims
  // 8f08858 pets.go speedPetFocusWith, EV-0072).
  petFocusSpeed() {
    let m = 1;
    if (this.aura('rapidFire')) m *= 1 + ABILITIES.rapidFire.haste;
    if (this.aura('quickShots')) m *= 1 + HAWK.quickShots;
    const r = this.racialActive();
    if (r && r.hasteMult) m *= r.hasteMult;
    return m;
  }
  petFocusAt(at) {
    const p = this.pet;
    p.focusAt = at;
    this.schedule(at, () => {
      if (this.over || p.focusAt !== at) return;
      p.focus = Math.min(PET.focus.max, p.focus + PET.focus.tick * (1 + (TALENT.bestialDiscipline.focus[this.tal.bestialDiscipline] || 0)) * this.petFocusSpeed());
      this.petFocusAt(at + PET.focus.every);
    });
  }

  petSwingAt(at) {
    const p = this.pet;
    p.swingAt = at;
    this.schedule(at, () => { if (!this.over && p.swingAt === at) this.petSwing(); });
  }
  petSwing() {
    const p = this.pet;
    const target = this.target;
    const s = PET.swing;
    const outcome = this.petRoll(true);
    // Faster Attack keeps the damage a second (less a swing); Hunter Pet Scaling's -17% auto attack damage (wowsims 9aa8ca9).
    const raw = s.avg * (1 + (this.rng() * 2 - 1) * s.spread) + this.petAp() / 14 * s.speed;
    p.chargeAp = 0; // the Boar's Charge, spent
    const mult = PET.autoAttack / (1 + this.petAttackSpeed());
    this.record('petMelee', `Melee (${p.name})`, this.petHit(raw, outcome, target, { mult }), outcome, target.i);
    this.petAfter(outcome);
    this.petSwingAt(this.t + s.speed / this.petHaste());
  }

  // The pet's abilities. Autocast decides in 0.81 s steps, two of them after a cast, and picks evenly among what it
  // can cast (wowsims 8f08858 pets.go castRandomReady, EV-0187). It holds a row that reaches more than one enemy
  // (cleave: Savage Rend, Swipe, Mine!...) while one enemy is up, and casts Dust Cloud only onto an enemy without the
  // pet's Dust Cloud (petAutocasts). One you ask for goes out at once. Walking in, the first that reaches from where it
  // stands (castFirstReady).
  petActAt(at) {
    const p = this.pet;
    p.actAt = at;
    this.schedule(at, () => { if (!this.over && p.actAt === at) this.petAct(); });
  }
  petAutocasts(ab) {
    if (ab.cleave && this.targets.filter((t) => !t.dead).length < 2) return false;
    return !ab.armor || !!this.petDustCloudTarget();
  }
  // Dust Cloud's enemy: the pet's target, or else another without the pet's Dust Cloud (wowsims 8f08858
  // registerDustCloud bare).
  petDustCloudTarget() {
    const bare = (t) => t && !t.dead && !(this.own(t).petDustCloudEnd > this.t);
    return bare(this.target) ? this.target : this.targets.find(bare) || null;
  }
  petCanCast(ab, dist) {
    const p = this.pet;
    return (p.cds[ab.id] || 0) <= this.t + 1e-9 && (dist == null || ab.range >= dist) && p.focus >= ab.cost; // dist: walking in
  }
  petAct() {
    const p = this.pet;
    if (this.t + 1e-9 < p.gcdEnd) { this.petActAt(p.gcdEnd); return; }
    const walking = !!p.walk;
    const dist = walking ? this.petDistance() : null;
    const queued = p.queued && p.abilities.find((ab) => ab.id === p.queued);
    if (queued && this.petCanCast(queued, dist)) {
      p.queued = null; this.petCast(queued); p.nextAutocast = this.t + 2 * PET_AUTOCAST_STEP; this.petActAt(p.gcdEnd); return;
    }
    if (walking) {
      for (const ab of p.abilities) {
        if (!p.autocast[ab.id] || !this.petAutocasts(ab) || !this.petCanCast(ab, dist)) continue;
        this.petCast(ab); this.petActAt(p.gcdEnd); return;
      }
      const next = p.abilities.map((ab) => p.cds[ab.id] || 0).filter((at) => at > this.t);
      this.petActAt(Math.min(p.focusAt + 1e-6, ...next));
      return;
    }
    const step = p.nextAutocast || 0;
    if (this.t + 1e-9 < step) { this.petActAt(step); return; }
    p.nextAutocast = this.t + PET_AUTOCAST_STEP;
    const ready = [];
    let cast = null;
    for (const ab of p.abilities) {
      if (!p.autocast[ab.id] || !this.petAutocasts(ab) || !this.petCanCast(ab, null)) continue;
      ready.push(ab);
    }
    if (ready.length) cast = ready[Math.floor(this.rng() * ready.length)];
    if (cast) { this.petCast(cast); p.nextAutocast += PET_AUTOCAST_STEP; }
    this.petActAt(p.nextAutocast);
  }
  petCast(ab) {
    const p = this.pet;
    const target = this.target;
    p.focus -= ab.cost;
    if (ab.cd) p.cds[ab.id] = this.t + ab.cd;
    p.gcdEnd = this.t + PET.gcd;
    if (!ab.school && !ab.buff) p.chargeAp = 0; // the Boar's Charge goes to the next melee ability (27685 proc flags), unused
    // Furious Howl, Trickster's Dance: an aura, no roll.
    if (ab.buff) {
      const before = this.petHaste();
      this.setAura(ab.buff, ab.duration);
      this.rescalePet(before);
      return;
    }
    // Dust Cloud: the target's armor lower (no roll, as wowsims), onto an enemy without the pet's.
    if (ab.armor) {
      const target = this.petDustCloudTarget() || this.target;
      this.own(target).petDustCloudEnd = this.t + ab.duration;
      target.minorArmor = Math.max(target.minorArmorEnd > this.t ? target.minorArmor : 0, ab.armor);
      target.minorArmorEnd = this.t + ab.duration;
      this.record(ab.id, ab.name, 0, 'hit', target.i);
      return;
    }
    const magic = !!ab.school;
    if (ab.dot) {
      // Savage Rend, Tendon Rip, Web, Scorpid Poison: ticks (a bleed or Nature: no armor) at the multipliers it was put on
      // with; each tick can crit as the pet does.
      const outcome = magic ? this.petSpellRoll() : this.petRoll(false);
      const landed = outcome !== 'miss' && outcome !== 'dodge';
      this.record(ab.id, ab.name, 0, landed ? 'hit' : outcome, target.i);
      if (landed) this.petBleed(ab, target);
      return;
    }
    // A strike: on the target, the next enemies of a chain (Swipe), or every enemy near (Thunderstomp, Demoralizing
    // Screech's hit is on the target).
    const hit = ab.radius && !ab.apReduction ? this.targets.filter((t) => !t.dead && this.geo.dist[t.i] <= ab.radius + MELEE_REACH)
      : [target, ...(ab.targets ? this.others(MELEE_REACH).slice(0, ab.targets - 1) : [])];
    for (const t of hit) {
      const outcome = magic ? this.petSpellRoll() : this.petRoll(false);
      // A physical roll lands on a whole number (spelldata/effect.go RollAt, wowsims ff8c769: pet Claw and Bite).
      const roll = ab.avg * (1 + (this.rng() * 2 - 1) * ab.spread);
      const raw = magic ? roll : Math.round(roll);
      this.record(ab.id, ab.name, this.petHit(raw, outcome, t, { magic }), outcome, t.i);
      if (!magic) this.petAfter(outcome);
    }
    // Demoralizing Screech: every enemy around the pet has less attack power.
    if (ab.apReduction) for (const t of this.targets.filter((x) => !x.dead && this.geo.dist[x.i] <= ab.radius + MELEE_REACH)) this.enc.addDemoShout(t, this.t, ab.duration, ab.apReduction);
  }
  // A Nature ability of the pet: a spell's roll (17% miss less your ranged hit, at 17/8 for spells), its crit at 150%.
  petSpellRoll() {
    if (this.rng() < Math.max(0, 0.17 - this.petHitPct() * 17 / 8 / 100)) return 'miss';
    return this.rng() < this.petCrit() / 100 ? 'crit' : 'hit';
  }
  petBleed(ab, target) {
    const own = this.own(target);
    const token = Symbol(ab.id);
    const stacks = ab.dot.maxStacks ? Math.min(ab.dot.maxStacks, (own[`${ab.id}End`] > this.t ? own[`${ab.id}Stacks`] || 0 : 0) + 1) : 1;
    own[ab.id] = token;
    own[`${ab.id}End`] = this.t + ab.dot.period * ab.dot.ticks;
    own[`${ab.id}Stacks`] = stacks;
    const magic = !!ab.school;
    const dmg = this.petHit(ab.dot.tick * stacks, 'hit', target, { bleed: true, magic });
    for (let k = 1; k <= ab.dot.ticks; k++) {
      this.schedule(this.t + ab.dot.period * k, () => {
        if (own[ab.id] !== token) return;
        const crit = this.rng() < Math.max(0, this.petCrit() / 100 - (magic ? 0 : PET_MELEE.critSuppression));
        this.record(ab.id, ab.name, crit ? dmg * (magic ? 1.5 : 2) : dmg, crit ? 'crit' : 'hit', target.i);
      });
    }
  }

  onStart() {
    super.onStart();
    this.meleeHaste = super.hasteMult();
    this.scheduleMelee('mh', this.t);
    if (this.meleeOffhand) this.scheduleMelee('oh', this.t + this.meleeSpeed('oh') / 2);
    this.startPet();
  }

  // ---- the hawks ------------------------------------------------------------------------------------------

  // The dive: 108 + 5% of ranged attack power after its flight (a second at least), a crit or a hit; Unleashed Fury
  // and Ferocity are flat modifiers of its effect 1 in the game files (their class masks reach it), so they add their
  // rank's number to the 108. Then, as the dive lands, a hawk for 18 s in the place of the one summoned longest ago,
  // swinging at once on a fresh swing timer (wowsims eba904f summon_hawk.go, EV-0127).
  summonHawk(target) {
    const ab = ABILITIES.summonHawk;
    const d = HAWKS.dive;
    const t = this.tal;
    const base = d.base + (TALENT.unleashedFury.dmg[t.unleashedFury] || 0) * 100 + (TALENT.ferocity.critPct[t.ferocity] || 0);
    const rap = this.rap(target);
    const mult = this.damageMult();
    this.schedule(this.t + Math.max(d.minTravel, (this.geo.dist[target.i] || 0) / d.travel), () => {
      const crit = this.rng() < Math.max(0, (this.critPct() + this.lowHealthCrit(target)) / 100 - RANGED.critSuppression);
      // Gift of Arthas's flat amount before armor (wowsims c9bbbd4).
      let dmg = ((base + d.rapCoef * rap) * mult + this.physDmgBonus(target)) * this.armorMult(target);
      if (crit) dmg *= 2;
      this.record('summonHawk', ab.name, dmg, crit ? 'crit' : 'hit', target.i);
      if (this.over) return;
      const i = this.nextHawk;
      this.nextHawk = (i + 1) % HAWKS.count;
      // Your damage done as it comes (Focused Fire, Improved Tracking), Unleashed Fury's. The Orc's Command leaves the
      // hawks out: they are guardians, with no Tamed Pet Passive (wowsims racials.go a5b7898 / efee2f9, EV-0270).
      const fury = 1 + (TALENT.unleashedFury.dmg[this.tal.unleashedFury] || 0);
      const hawk = { end: this.t + HAWKS.duration, mult: this.damageMult() * fury, swingAt: Infinity };
      this.hawks[i] = hawk;
      this.hawkSwingAt(hawk, this.t);
    });
  }
  hawkSwingAt(hawk, at) {
    hawk.swingAt = at;
    this.schedule(at, () => {
      if (this.over || hawk.swingAt !== at || this.t >= hawk.end || !this.hawks.includes(hawk)) return;
      this.hawkSwing(hawk);
    });
  }
  // A hawk's swing at your ranged speed: the creature's share plus 80% of your ranged attack power and the main-hand
  // weapon's (the logs were read with Unleashed Fury 5/5 and Focused Fire 2/2, which its own multiplier adds back),
  // your crit and Ferocity (wowsims 77a901a; the whole crit since e2ac76a). Its 80% takes your ranged attack power
  // against the creature type too (summon_hawk.go hawkAPShare, wowsims 47b9090, EV-0336).
  hawkSwing(hawk) {
    const target = this.target;
    const s = HAWKS.swing;
    const fury = (1 + TALENT.unleashedFury.dmg[5]) * (1 + TALENT.focusedFire.dmg[2]);
    const crit = HAWKS.critShare * this.critPct() + (TALENT.ferocity.critPct[this.tal.ferocity] || 0);
    const outcome = this.beastRoll(true, crit, this.petHitPct());
    let dmg = 0;
    if (outcome !== 'miss' && outcome !== 'dodge') {
      const raw = s.avg / fury * (1 + (this.rng() * 2 - 1) * s.spread) + HAWKS.apShare * (this.rap(null) + this.beastAp() + this.hawkWeaponAp()) / (HAWKS.apPerDps * fury) * s.speed;
      dmg = (raw * hawk.mult + this.physDmgBonus(target)) * this.armorMult(target); // flat before armor (wowsims c9bbbd4)
      if (outcome === 'glance') dmg *= this.glanceMult();
      if (outcome === 'crit') dmg *= 2;
    }
    this.record('hawkMelee', 'Melee (hawks)', dmg, outcome, target.i);
    this.hawkSwingAt(hawk, this.t + s.speed / this.hawkHaste());
  }
  // What the main-hand weapon adds to the attack power a hawk takes its 80% of: 14 a point of its own dps, 7 with no
  // main hand; the ranged weapon and the off hand add nothing (wowsims 46a3f90 hawkWeaponAP: WeaponFromMainHand().DPS()).
  hawkWeaponAp() {
    const w = this.meleeWeapon;
    if (!w || w === UNARMED || !w.speed) return HAWKS.weaponAp.unarmed;
    return HAWKS.weaponAp.perDps * ((w.min + w.max) / 2 / w.speed);
  }
  hawksUp() { return this.hawks.filter((h) => h && h.end > this.t).length; }
  // Your ranged speed without the racial (Berserking's does not reach them).
  hawkHaste() {
    const r = this.racialActive();
    return this.hasteMult() / (r && r.hasteMult ? r.hasteMult : 1);
  }
  rescaleSwings(hasteBefore) {
    // A ranged haste change leaves the next shot's release where it was and moves only the start of its aim (attack.go
    // rescaleRangedSwing): an aim not yet started starts later on a haste gain, and a haste loss cannot start one in
    // the past, so the release slips instead; an overdue aim keeps its start. A running aim keeps its length.
    const keep = this.mhNext;
    super.rescaleSwings(hasteBefore);
    this.mhNext = keep;
    if (!this.windupEnd && this.releaseAt && this.started) {
      const wOld = RANGED.windup / hasteBefore;
      const wNew = this.windup();
      const oldStart = this.releaseAt - wOld;
      this.releaseAt = oldStart >= this.t ? Math.max(this.releaseAt, this.t + wNew) : oldStart + wNew;
      const scheduled = this.mhNext === this.reloadEnd; // not held by a move or the range
      this.reloadEnd = this.releaseAt - wNew;
      if (scheduled) this.mhNext = Math.max(this.t, this.reloadEnd);
    }
    const melee = super.hasteMult();
    if (this.meleeHaste && Math.abs(melee - this.meleeHaste) > 1e-12) {
      const r = this.meleeHaste / melee;
      for (const hand of ['mh', 'oh']) {
        if (this.meleeTok[hand] && !this.meleeHeld[hand] && this.meleeAt[hand] > this.t) this.scheduleMelee(hand, this.t + (this.meleeAt[hand] - this.t) * r);
      }
      this.petInherit(melee / this.meleeHaste);
    }
    this.meleeHaste = melee;
    const ratio = hasteBefore / this.hasteMult();
    if (Math.abs(ratio - 1) < 1e-12 || !this.hawks) return;
    for (const h of this.hawks) if (h && h.end > this.t && h.swingAt > this.t) this.hawkSwingAt(h, this.t + (h.swingAt - this.t) * ratio);
  }

  // The review counts the time not shooting a special while the global cooldown is free.
  trackReview(newT) {
    if (newT <= this.t || !this.started) return;
    if (!this.casting) this.review.idle += Math.max(0, newT - Math.max(this.t, this.gcdEnd));
  }
}
