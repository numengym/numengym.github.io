// The class-independent core of a fight: one player's unit against the targets of an Encounter (engine/target.js),
// in real time, in seconds from the pull. It runs the clock and its events, auras and temporary stats, the
// attack table, white swings, item and enchant procs, damage, casts, damage taken and the fight's end. A class
// module extends it (classes/warrior/fight.js) with its resource, abilities and talents, through the hooks
// marked "class hook" below, which sit exactly where the class's rules apply.
// Formulas follow wowsims/forever: the attack table from sim/core/target.go and spell_outcome.go, racials
// from sim/core/racials.go, item effects from the wowsims spell store (js/data/db.js).
import { ARMOR_CONSTANT_63, BOSS_LEVEL, BOSS_ARMOR, BOSS_MELEE, PER_DEFENSE, PLAYER_LEVEL, RACIALS, RANGE, RATING, REFUND_ON_MISS, SPELL_DAMAGE_TAKEN_RAGE_MULT, STAT } from '../data/warrior.js';
import { WINDFURY } from '../data/buffs.js';
import { DB } from '../data/db.js';
import { CLASS_STATS } from '../data/class-stats.js';
import { POTION_ACTIONS } from '../data/potion-classes.js';
import { INSTANT_SWING_RESETS } from '../data/swing-resets.js';
import { THREAT_TALENTS } from '../data/threat-talents.js';
import { Encounter, SUNDER, raidOf } from './target.js';
import { areaMult, maskMatches, versusMult, worksOnTarget } from '../conditions.js';

// A party item's buff spell and the party buff (js/data/buffs.js) of its wowsims category (items_party.go).
const PARTY_BUFF_OF_SPELL = { 18264: 'headmastersCharge' };

export const GCD = 1.5;
const SWAP_LOCKOUT = 30; // seconds a use effect you just equipped waits (sim/core/item_swaps.go RegisterActive)
const DUAL_WIELD_MISS = 0.19;
// How much longer than its rows state a proc's buff lasts, by its spell: Felstriker 16551 (item 12590) counts its 3 s
// from the spell batch its proc would land in, so it ends one batch window (10 ms) past them (wowsims def7cb9,
// items_weapons.go ProcBuffDurationExtras, EV-0225). It goes up in the instant of the hit that procs it, so the Windfury
// Totem strike and extra attacks that hit sets off roll under it, as rollProcs already does (wowsims 94ad54b).
const PROC_DURATION_EXTRA = { 16551: 0.01 };
// The weapons' Fatal Wound (and Gut Ripper's Wound) strikes, which deal their second effect's percent more to a target
// at or below the health percent their third effect states (25%), from that phase's start: Pendulum of Doom 10373,
// Diabolic Skiver 18206 and Blackhand Doomsaw 16549 50%, Deathblow 1300185 and Vis'kag the Bloodletter 1305394 75%,
// Gut Ripper 18107 100% (wowsims items_weapons.go fatalWound, IsBelowExecuteHealth; Vis'kag since a70f885, Deathblow
// since 6278f41).
const FATAL_WOUNDS = new Set([10373, 18206, 16549, 1300185, 1305394, 18107]);
// Proc damage spells that deal their second effect's factor against the creature types their tooltip names (wowsims
// tools/database/overrides/spell_overrides.go VersusBonuses, core/versus.go VersusBonus.Against), every one of them in
// js/data/conditions-data.js SPELL_VERSUS against the fight's creature (js/conditions.js versusMult): Light in the Dark
// (Abysswalker Greathammer 280206, 1.5 procs per minute since wowsims 72f9978, EV-0286) 3 times against Undead and
// Demons; Rotcleaver 1306622 (Wyr'raendor 278217, 2 a minute) 3 times against Undead and Plants; Skyshatter 1307696 (Secare'alas 278461, 2.9 a minute since wowsims #1641) 3 times against Dragonkin and the
// Winged family (wowsims 68c379a / 93fef72, EV-0323: Winged gives no mob type). Those two proc since wowsims 72f9978 (weapon_procs.go, EV-0293). Logs confirm the threefold Light in the
// Dark in game (EV-0286, wowsims a84328d).
// Proc damage that deals its second effect's factor when you stand in front of the target (wowsims
// items_weapons.go fromTheFront, DamageProcExtras, by the player's InFrontOfTarget): Toofbreaker 286430's Toofbreak
// 1320269 twice, Amalgamation Splitter 280207's Split 1308463 3 times (EV-0299, 29e0d94).
const FRONT_DAMAGE = new Set([1320269, 1308463]);
// Riftbite (278665) procs Riftbite 1309191 (70 Arcane) at 4.2 procs per minute (db.js, wowsims c996fa7 weapon_procs.go,
// EV-0316), 3 times as much (its second effect) while the target hardcasts (wowsims 5da6f74 / eaa2695 items_weapons.go
// scaleProcDamage, Hardcast.Expires). Our targets never hardcast, as wowsims' default target does not, so it deals the 70.
// Blackthorne Boots (278501, equip 1306900 A_MOD_CRIT_CHANCE_VERSUS_TARGET_HEALTH, 6, misc2 25): 6% more crit chance,
// melee, ranged and spell, against a target below 25% health, from that phase's start (wowsims 59c58cf / 6b62387 /
// 0c3f5aa, items_armor.go, AttachStatsBelowHealth, isBelowHealth). Its heals' share is not modelled.
const LOW_HEALTH_CRIT = { id: 278501, critPct: 6, health: 0.25 };
// Legwraps of Gathering Flame (278970): the equip spell 1309241 (A_MOD_HEALING_DONE 44, A_MOD_DAMAGE_DONE 15, a 1 sec
// A_PERIODIC_DUMMY with 5) doubles the item's +44 healing and +15 spell damage when you have not moved for 5 sec (wowsims
// #1645, f2c6b7c, items_armor.go): up from the pull, a walk takes it off and it comes back 5 sec after you stop.
const GATHERING_FLAME = { id: 278970, still: 5, stats: { spellPower: 15, healing: 44 }, name: 'Legwraps of Gathering Flame', icon: 'inv_pants_11' };
// The explosives whose spell states the stun mechanic (12): the bombs and grenades (wowsims af3c761, sim/core/spelldata
// IsStun). Every target here is a level 63 raid target, which is stun-immune (sim/core/target.go), so they miss it
// whole, their damage included; dynamite and sapper charges hit it.
const STUN_EXPLOSIVES = new Set([4064, 4065, 4066, 4067, 4068, 4069, 12421, 12543, 12562, 13808, 15239, 19769, 19784, 1269161,
  1269192, 1269216, 1269272, 1269278, 1269330, 1269334]);
// The consumables whose damage lands on the user, beside the mana they give: Demonic Rune 16666 and Dark Rune 27869
// (wowsims consumable_potion.go registerSpellDataConsumable, selfDamage).
const SELF_DAMAGE = new Set([16666, 27869]);
// A direct hit with no defense type (a db spell with no dt) rolls no hit table and crits at the class base spell crit
// alone, for 200%: no gear, buff, talent or Intellect raises it (wowsims be6b284 / 875b7d8 / 6e927cc, #1728,
// shared_utils.go procDamageSpell, OutcomeBaseSpellCrit, EV-0324: Holy Water 17291, Spore Burst 5100, Cloak of
// Fire's 18374, the Runes on the user). An on-use item's own spell (Linken's Boomerang, Shard of the Fallen Star) keeps
// the table its school gives, which these item hits do not roll here. Storm Shot 1306765 (Featherstorm Longbow) has a
// magic defense type since build 71542 (wowsims 5605556 / 28332f2) and rolls the magic hit table like any other.
// The item proc damage over time with no defense type whose spell states Periodic Can Crit (Attr[8] 0x200, not Cannot
// Crit; the db carries no attributes): Siphon Health 18652 (Barovian Family Sword). The others in the db never crit.
const TICK_BASE_CRIT = new Set([18652]);
const baseSpellCrit = (sp, key) => sp.dt == null && !/^(trinket\d|weapon)$/.test(key);
const SCHOOL_OF_MASK = { 2: 'holy', 4: 'fire', 8: 'nature', 16: 'frost', 32: 'shadow', 64: 'arcane' }; // a spell's school (sc)
// The target debuffs whose uptime the results show (trackDebuffs): the target field holding each one's end.
const TRACKED_DEBUFFS = [
  { id: 'spellVuln', end: 'spellVulnEnd', name: 'Spell Vulnerability (Nightfall)', icon: 'spell_holy_elunesgrace' },
];
const RUN_SPEED = 7;            // yards a second, as the arena's run (a bot's walk)
export const EXECUTE_PHASE = 0.2;
// Health regen ticks every 2.02 s from the pull, HP5 x 2.02 / 5 each; no base health regenerates in combat but a
// Troll's share (sim/core/health.go healthRegenTickDuration, wowsims 9b54021 PR #655, EV-0158).
const HEALTH_REGEN_TICK = 2.02;
// Each class's out-of-combat health a tick per Spirit at level 60, the first 50 Spirit and above, before the 1.517
// every class reads in the logs (sim/core/health.go spiritHealthRegenRates, wowsims 64eacd6..8f641a3, EV-0158).
const SPIRIT_HEALTH_REGEN = {
  warrior: [5 / 8, 1 / 2], paladin: [5 / 19, 1 / 8], hunter: [5 / 25, 1 / 8], rogue: [5 / 14, 1 / 3],
  priest: [5 / 26, 1 / 24], shaman: [5 / 29, 1 / 14], mage: [5 / 42, 1 / 24], warlock: [5 / 39, 1 / 22], druid: [5 / 36, 1 / 16],
};
const SPIRIT_HEALTH_REGEN_SCALE = 1.517;
// Troll Regeneration 20555: regen +20% and 20% of it continues in combat: a 0.2 share of the out-of-combat Spirit tick
// goes on in combat on the HP5 tick, times 1.2 (sim/core/racials.go, PseudoStats HealthRegenInCombatShare and
// HealthRegenMultiplier since wowsims 1b5865c / bb96484, PR #1616; first 64eacd6 PR #1361).
const TROLL_COMBAT_REGEN_SHARE = 0.2;
const TROLL_HEALTH_REGEN_MULT = 1.2;
const TRAINING_HIT = 0.06;      // a "take a hit" drill hit, as a share of your maximum health (healed back over time)
const EXECUTE_ALWAYS_PCT = 0.15; // the dummies' health shown in an always-in-execute fight
const AGGRO_PULL = 1.1;         // another player takes a target over at 110% of the holder's threat (melee range)
const AGGRO_PULL_RANGED = 1.3;  // ... and at 130% from outside melee range
const PULL_GRACE = 2;           // seconds after the pull in which whoever starts with aggro (the tank) keeps it

let nextUid = 1; // each unit's id on the targets it shares (its own bleeds)

// One hand's attack table against a level 63 boss (sim/core/target.go newAttackTableHand).
export function attackTable(skillBonus) {
  const levelDiff = BOSS_LEVEL - PLAYER_LEVEL;
  const skillDiff = levelDiff * 5 - skillBonus;
  const baseSkillDiff = levelDiff * 5 - Math.min(skillBonus, 0);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  return {
    miss: skillDiff > 10 ? 0.05 + skillDiff * 0.002 : 0.05 + skillDiff * 0.001,
    dodge: 0.05 + skillDiff * 0.001,
    parry: baseSkillDiff > 10 ? 0.05 + baseSkillDiff * 0.006 : 0.05 + baseSkillDiff * 0.001,
    block: Math.min(0.05, 0.05 + skillDiff * 0.001),
    glance: clamp(0.1 + baseSkillDiff * 0.02, 0, 1),
    glanceMin: clamp(1.3 - 0.05 * skillDiff, 0.01, 0.91),
    glanceMax: clamp(1.2 - 0.03 * skillDiff, 0.2, 0.99),
    critSuppression: baseSkillDiff > 0 ? baseSkillDiff * 0.002 : baseSkillDiff * 0.0004,
  };
}

// The auras that give a stat against one creature type (their misc value: conditions.js maskMatches).
const VERSUS_AURAS = { A_MOD_MELEE_ATTACK_POWER_VERSUS: 'ap', A_MOD_RANGED_ATTACK_POWER_VERSUS: 'rap', A_MOD_FLAT_SPELL_DAMAGE_VERSUS: 'spellPower' };

// Stats an item effect states (wowsims Stat enum) as the engine's temporary stat names.
function statsFromEnum(sparse) {
  const out = {};
  const map = { [STAT.str]: 'str', [STAT.agi]: 'agi', [STAT.ap]: 'ap', [STAT.hit]: 'hitRating', [STAT.crit]: 'critRating', [STAT.haste]: 'hasteRating', [STAT.arpen]: 'arpen',
    [STAT.int]: 'int', [STAT.spi]: 'spi', [STAT.spellDmg]: 'spellPower', [STAT.mp5]: 'mp5', [STAT.hp5]: 'hp5' };
  for (const [k, v] of Object.entries(sparse || {})) if (map[k]) out[map[k]] = (out[map[k]] || 0) + v;
  return out;
}

export class Unit {
  // The class's actions and aura names (a class module sets them): { id: { name, cost, cd, gcd, item, ... } }.
  static ABILITIES = {};
  static AURA_NAMES = {};
  // Spells the game flags Cooldown On Event (Attributes[0] 0x2000000): { buff: ability }. Their cooldown starts again
  // when the buff ends or is used up, and they cannot be cast while it is up (wowsims 7f061eb, sim/core/cast.go
  // startCooldownsWhenBuffEnds, EV-0346). The cast still starts it too, as wowsims' payAndStartCooldowns does.
  static COOLDOWN_ON_EVENT = {};

  // sheet: character sheet from character.js.
  // opts: { duration, targets, queueWindow, end, execute, health, moveEvery, moveFor, hitEvery, ... }
  //   end: 'time' (default: over after `duration`, the dummies' health falls evenly as in the DPS sim),
  //        'health' (each dummy has `health`; over when they are all dead) or 'never' (over when you end it);
  //   execute: 'last20' (default: below 20% health), 'always' or 'never';
  //   moveEvery / moveFor: you have to get out of melee every moveEvery s for moveFor s (0 = never);
  //   hitEvery: you take a hit every hitEvery s (0 = never);
  //   tank: the targets swing at whoever has their aggro (alone: you), as the wowsims Raid Target does;
  //   hps: your healers' healing per second while the targets hit back;
  //   group: other players share the targets (their threat comes in through setOthersThreat);
  //   firstAggro: in a group, you start with aggro (the tank, or the host without one), as the one who pulls.
  // encounter: the shared targets and raid debuffs (engine/target.js); a fight of its own when left out.
  // The power a spell-school hit or a heal adds rolls within +/- variance/2 of itself, apart from the base's own roll
  // (wowsims 9f3117c, PR #1423: core/spell_result.go BonusRoll, EV-0267). An effect with variance 0 does not roll.
  bonusRoll(variance) { return variance ? 1 + (this.rng() - 0.5) * variance : 1; }

  constructor(sheet, opts, rng = Math.random, encounter = null) {
    this.c = sheet;
    this.baseSheet = sheet; // the gear's own sheet, with the swap set's (swapWeapons)
    this.swapped = false;
    this.swapCds = {};      // the use effect of a weapon you took off: its cooldown, by item
    // The swap button goes the same way for every class, before the class's own press and checks.
    const { press, blocker, cast, completeCast } = this;
    this.press = (id, ...rest) => (id === 'swapWeapons' ? this.pressSwap() : press.call(this, id, ...rest));
    this.blocker = (id, ...rest) => (id === 'swapWeapons' ? this.swapBlocker() : blocker.call(this, id, ...rest));
    // Whatever a cast sets off in the same moment says so in the log (emit): its procs, rage and auras.
    if (cast) this.cast = (id, ...rest) => this.because(id, () => cast.call(this, id, ...rest));
    this.completeCast = (c, ...rest) => this.because(c.id, () => completeCast.call(this, c, ...rest));
    this.cause = null;
    this.via = null;
    this.o = opts;
    // Where the fight is and what the target is (js/conditions.js); a fight started without them has a creature at most.
    this.cond = opts.conditions || { areas: [], creature: opts.creature || null, family: null };
    this.rng = rng;
    this.uid = nextUid++;
    this.enc = encounter || new Encounter({ targets: opts.targets, raid: raidOf(sheet), rng });
    // How the bosses swing: the Raid Target, but for a boss whose own swing is known (encounter.js `melee`).
    this.bossMelee = { ...BOSS_MELEE, ...(opts.bossMelee || {}) };
    this.racial = RACIALS[sheet.race] || {};
    this.cs = CLASS_STATS[sheet.classId] || CLASS_STATS.warrior; // the class's stat conversions
    this.threatTalents = THREAT_TALENTS[sheet.classId] || null; // talents that lower some schools' threat
    this.dual = !!sheet.oh;
    this.tables = { mh: attackTable(sheet.mh.skill || 0), oh: attackTable(sheet.oh ? sheet.oh.skill || 0 : 0) };

    this.t = 0;
    this.started = false;
    this.over = false;
    this.gcdEnd = 0;
    this.cds = {};
    this.catCds = {};
    this.used = {};
    this.procIcd = {};
    this.auras = {};
    this.hasExternals = false; // another player's cooldown has been on you this fight (group play)
    this.absorb = 0;           // a shield on you (Power Word: Shield) and when it runs out
    this.absorbEnd = 0;
    this.events = [];
    this.pending = null; // ability pressed inside the spell queue window
    this.casting = null; // { id, start, end, resets } while a cast (Slam) runs
    this.lastMhSwing = -Infinity; // time of the last main-hand swing (the APL's autoTimeSinceLast)
    this.mhNext = 0;
    this.ohNext = 0.1;
    this.targets = this.enc.targets; // shared with everyone in the encounter
    this.primary = 0;
    // Where the player stands, set by the 3D arena every frame. Without an arena everyone is in melee
    // range behind the targets, the way wowsims sims by default.
    // angle: from each target's front to you (behind it, π, until the arena places you), for its cone attacks.
    this.geo = { dist: this.targets.map(() => 0), inFront: this.targets.map(() => false), angle: this.targets.map(() => Math.PI), facing: true, moving: false };
    this.stillSince = -Infinity; // when you last stopped moving (GATHERING_FLAME)
    this.stillToken = 0;
    this.meter = {};
    this.total = 0;
    this.listeners = [];
    this.review = { parried: 0, outOfRange: 0, damageTaken: 0, hitsTaken: {} };
    this.maxHealth = sheet.health || 4000;
    this.health = this.maxHealth;
    this.dead = false;
    // Your threat on each target, by ability for the threat meter. Who each target attacks: 'me', 'other' (another
    // player in the group) or null (without `tank` a tank somewhere holds them).
    this.threat = this.targets.map(() => 0);
    this.threatMeter = {};
    this.threatTotal = 0;
    this.othersThreat = this.targets.map(() => 0);
    this.holder = this.targets.map(() => Unit.firstHolder(opts));
    this.bossAt = this.targets.map(() => Infinity); // each target's next swing (tank fights)
    // Everything the results view needs (like the wowsims Results tab).
    this.stats = {
      casts: [],          // { t, id }
      dmgBuckets: [],     // damage per second of fight time
      auras: {},          // id -> { name, icon, procs, uptime, since, intervals }
      debuffs: {},        // on your target, whoever applied them (trackDebuffs): id -> { name, icon, procs, uptime, intervals }
      damageTakenBy: {},  // source -> damage
      execStart: null,    // when the execute phase began (the timeline's shading)
    };
  }

  get A() { return this.constructor.ABILITIES; }

  on(fn) { this.listeners.push(fn); }
  // Every event an ability sets off carries it (by), and the proc it came through (via: 'wf', 'extra'), for the results'
  // attribution (log-analysis.js). A cast also says who it was on and how long your own DoT of it still had to run.
  emit(ev) {
    ev.t = this.t;
    if (ev.type === 'cast') {
      ev.on = this.primary;
      const left = this.dotLeft(ev.id);
      if (left > 0) ev.dotLeft = Math.round(left * 100) / 100;
    } else {
      if (this.cause) ev.by = this.cause;
      if (this.via) ev.via = this.via;
    }
    for (const fn of this.listeners) fn(ev);
  }
  because(id, fn) {
    const was = this.cause;
    this.cause = id;
    try { return fn(); } finally { this.cause = was; }
  }
  // What your DoT of this ability on your target will still have to run when a cast of it lands.
  dotLeft(id) {
    if (!this.target) return 0;
    const own = this.own(this.target);
    const end = own[`${id}End`] ?? own[`${id}DotEnd`];
    return end ? end - this.t - this.castTime(id) : 0;
  }

  setGeometry(geo) {
    const wasMoving = !!(this.geo && this.geo.moving);
    this.geo = geo;
    if (this.casting && geo.moving) this.cancelCast(); // a cast stops when you move
    if (!!geo.moving !== wasMoving) this.gatheringFlameMoved(!!geo.moving);
  }
  // Legwraps of Gathering Flame (GATHERING_FLAME): a walk takes the doubled half off, a stop brings it back 5 sec later.
  hasGatheringFlame() { return (this.c.itemIds || []).includes(GATHERING_FLAME.id); }
  gatheringFlameMoved(moving) {
    if (!this.hasGatheringFlame()) return;
    this.stillToken++;
    if (moving) { this.dropAura('gatheringFlame'); return; }
    this.stillSince = this.t;
    if (this.started) this.gatherFlameAt(this.t + GATHERING_FLAME.still);
  }
  gatherFlameAt(at) {
    const token = this.stillToken;
    const up = () => {
      if (token !== this.stillToken || this.geo.moving || this.aura('gatheringFlame')) return;
      this.setAura('gatheringFlame', Infinity, 0, { stats: GATHERING_FLAME.stats, name: GATHERING_FLAME.name, icon: GATHERING_FLAME.icon });
    };
    if (at <= this.t) up(); else this.schedule(at, up);
  }
  setPrimary(i) { if (i >= 0 && i < this.targets.length) { this.primary = i; this.targetless = false; this.emit({ type: 'target', i }); } }
  // Escape: no target, so no swings, until you pick one again (a click, Tab, an attack).
  clearTarget() { this.targetless = true; }
  get target() { return this.targets[this.primary]; }

  // Melee reach on target i (engine/reach.js, from the arena; a fight without a scene, a bot's, takes 5 yards).
  meleeReach(i = this.primary) { return (this.geo.reach && this.geo.reach[i]) ?? RANGE.melee; }
  inMelee(i = this.primary) { return this.geo.dist[i] <= this.meleeReach(i); }
  canMelee(i = this.primary) { return this.inMelee(i) && this.geo.facing; }

  // ---- state queries -------------------------------------------------------------------

  aura(id) { const a = this.auras[id]; return a && a.end > this.t ? a : null; }
  cdLeft(id) {
    const ab = this.A[id];
    let end = this.cds[id] || 0;
    if (ab && ab.stanceCd) end = Math.max(end, this.cds.stance || 0);
    const use = ab && ab.item && this.c.uses[ab.item];
    if (use && use.cat) end = Math.max(end, this.catCds[use.cat] || 0);
    return Math.max(0, end - this.t);
  }
  gcdLeft() { return Math.max(0, this.gcdEnd - this.t); }

  // How the fight ends and when the execute phase is: see the constructor.
  get endMode() { return this.o.end || 'time'; }
  get timed() { return this.endMode === 'time'; }
  // The time the fight is over at by the clock (Infinity when it ends some other way).
  get endTime() { return this.timed ? this.o.duration : Infinity; }

  // A target's health (0..1), dt seconds from now. Timed fights: falls evenly with the clock. Health pools:
  // from the damage taken, at the current DPS for dt. Always-in-execute and infinite fights: fixed.
  healthPct(i = this.primary, dt = 0) {
    // An add (a boss's whelp) has its own small health pool, whatever the fight's.
    const add = this.targets[i];
    if (add && add.add) return Math.max(0, 1 - add.taken / add.maxHealth);
    const ex = this.o.execute || 'last20';
    if (ex === 'always') return EXECUTE_ALWAYS_PCT;
    if (this.endMode === 'never') return 1;
    if (this.endMode === 'health') {
      const t = this.targets[i] || this.target;
      return Math.max(0, 1 - (t.taken + this.dps() / this.mainTargets().length * dt) / this.o.health);
    }
    return Math.max(0, 1 - (this.t + dt) / this.o.duration);
  }
  // Target i's execute phase (the primary target's by default): each target keeps its own (wowsims target_health.go).
  executePhase(dt = 0, i = this.primary) {
    if ((this.o.execute || 'last20') === 'never') return false;
    return this.started && this.healthPct(i, dt) <= EXECUTE_PHASE;
  }
  // Seconds of fight left, dt seconds from now: by the clock, the dummies' health at your DPS so far, or
  // Infinity when you end the fight yourself.
  timeLeft(dt = 0) {
    if (this.timed) return Math.max(0, this.o.duration - this.t - dt);
    if (this.endMode === 'never') return Infinity;
    const left = this.mainTargets().reduce((s, t) => s + Math.max(0, this.o.health - t.taken), 0);
    const dps = Math.max(this.dps(), 300);
    return Math.max(0, left / dps - dt);
  }
  dps() { return this.t > 0 ? this.total / this.t : 0; }
  // The fight's own targets (the dummies or the boss), without the adds that come and go.
  mainTargets() { return this.targets.filter((t) => !t.add); }

  // The move window around time t ({ start, end }) when you have to be out of melee, or null.
  moveWindow(t = this.t) {
    const every = this.o.moveEvery || 0;
    const len = this.o.moveFor || 0;
    if (!every || !len || t < every) return null;
    const start = Math.floor(t / every) * every;
    return t < start + len ? { start, end: start + len } : null;
  }
  racialActive() { return this.racial.active && this.aura('racial') ? this.racial.active : null; }

  // Sum of the temporary stats from active item, consumable and potion auras.
  tempStats() {
    const out = { str: 0, agi: 0, ap: 0, hitRating: 0, critRating: 0, hasteRating: 0, arpen: 0, critPct: 0, dmgPct: 0, int: 0, spi: 0, spellPower: 0, mp5: 0, hp5: 0 };
    let hasteMult = 1;
    for (const a of Object.values(this.auras)) {
      if (!a.stats || a.end <= this.t) continue;
      const n = a.stacks || 1;
      for (const [k, v] of Object.entries(a.stats)) {
        if (k === 'hastePct') hasteMult *= 1 + (v * n) / 100;
        else out[k] = (out[k] || 0) + v * n;
      }
    }
    out.hasteMult = hasteMult;
    return out;
  }

  ap() {
    const tmp = this.tempStats();
    let ap = this.c.ap + tmp.ap + (tmp.str * this.cs.apPerStr + tmp.agi * this.cs.apPerAgi) * this.c.statMult;
    ap += Math.max(this.shoutAp(), this.c.externalShout || 0); // shouts do not stack
    const r = this.racialActive();
    if (r && r.apMult) ap *= r.apMult;
    return ap;
  }

  critPct() {
    const tmp = this.tempStats();
    let crit = this.c.critPct + this.stanceCrit();
    crit += tmp.agi * this.cs.critPerAgi * this.c.statMult + tmp.critRating / RATING.crit + tmp.critPct;
    crit = this.addCritBonus(crit);
    const r = this.racialActive();
    if (r && r.critPct) crit += r.critPct;
    return crit;
  }
  // Your crit against one target: critPct() and your mark's crit on it (A_MOD_CRIT_CHANCE_FOR_CASTER).
  critPctOn(target) {
    const own = target && this.own(target);
    return this.critPct() + (own && own.markCritEnd > this.t ? own.markCrit || 0 : 0) + this.lowHealthCrit(target);
  }
  // Blackthorne Boots' crit against a target below 25% health (LOW_HEALTH_CRIT); the spell crit chances add it too.
  lowHealthCrit(target = this.target) {
    if (!(this.c.itemIds || []).includes(LOW_HEALTH_CRIT.id) || (this.o.execute || 'last20') === 'never' || !this.started) return 0;
    return this.healthPct(target ? target.i : this.primary) <= LOW_HEALTH_CRIT.health ? LOW_HEALTH_CRIT.critPct : 0;
  }

  hasteMult() {
    const tmp = this.tempStats();
    let h = (1 + (this.c.hastePct + tmp.hasteRating / RATING.haste) / 100) * tmp.hasteMult * (this.c.attackSpeedMult || 1);
    h = this.applyHasteBonus(h);
    const r = this.racialActive();
    if (r && r.hasteMult) h *= r.hasteMult;
    return h;
  }

  damageMult() {
    let m = (1 + this.tempStats().dmgPct / 100) * (this.c.versusDamageMult || 1);
    return this.applyDamageBonus(m);
  }

  // ---- class hooks: neutral here, set by the class module ---------------------------------

  shoutAp() { return 0; }                 // AP from your own shout (another's counts as externalShout)
  stanceCrit() { return 0; }
  addCritBonus(crit) { return crit; }      // talents and buffs, added in order
  applyHasteBonus(h) { return h; }
  applyDamageBonus(m) { return m; }
  applyArmorIgnore(armor) { return armor; }
  addHitBonus(hand, hit) { return hit; }
  offhandMult() { return 1; }              // off-hand damage on top of the 50% (Dual Wield Specialization)
  critMultiplier(yellow) { return yellow ? 1 + 1 : 2; } // abilities' crits (Impale)
  castTimeBonus() { return 0; }
  gcdBonus() { return 0; }
  cooldownBonus(id, cd) { return cd; }
  castResets() { return true; }            // a cast holds the swings and restarts them (Slam without Improved Slam)
  completeCast() {}                        // what a cast does when it lands
  onCastLanded() {}                        // before that: a cooldown that starts with the landing (wowsims core/cast.go)
  onAbsorbGone() {}                        // a shield on you was used up
  costOnCancel(id) { return this.cost(id); } // what a cast you moved out of gives back
  damageTakenMult() { return 1; }
  onDamageTaken() {}                       // rage and procs from a hit taken
  onStruck() {}                            // a target's swing landed on you (a damage shield hits back; fullBlock: none)
  onAuraCancelled() {}                     // you took an aura off (cancelAura)
  bonusMiss() { return 0; }                // more chance for an attacker's swings at you to miss (Elune's Grace, Scorpid Sting)
  onAvoid() {}                             // a target's swing you missed, dodged, parried or blocked (Revenge)
  bonusDefense() { return 0; }             // defense skill, dodge, parry and block % from talents and auras
  bonusDodge() { return 0; }
  bonusParry() { return 0; }
  bonusBlock() { return 0; }
  threatMult() { return 1; }               // stance and talents
  threatOf(key, amount) { return amount; } // the threat of an ability's damage before threatMult (Heroic Strike's flat threat)
  onStart() {}                             // the pull: class periodic effects
  replaceSwing() { return false; }         // a queued "next melee" ability (Heroic Strike) takes the swing
  onWhiteHit() {}                          // a landed white swing (rage)
  swingRage() {}                           // the rage a landed main-hand swing gives (hand, outcome)
  onWindfuryHit(outcome) { this.swingRage('mh', outcome); } // a landed Windfury Totem strike: rage as a main-hand swing
  beforeProcs() {}                         // a melee result, before item procs (Overpower window on a dodge)
  afterProcs() {}                          // a melee result, after item procs (Flurry, Deep Wounds, extra attacks)
  onSwing() {}                             // a main-hand swing or queued attack landed
  afterDeal() {}                           // damage dealt to a target (Sweeping Strikes)
  onAuraExpired() {}
  trackReview() {}                         // the class's review counters between t and newT
  sampleResource() {}
  gain() {}                                // the class's resource: refunds, energize effects
  // An item's energize effect: power type misc (0 mana, 1 rage in tenths, 3 energy). Rage by default.
  energize(misc, amount, source) { if (misc === 1) this.gain(amount / 10, source); }
  spend() {}

  // ---- casts (Slam) ----------------------------------------------------------------------------

  gcdFor(id) { return GCD - this.gcdBonus(id); }
  castTime(id) {
    const ab = this.A[id];
    return ab && ab.castTime ? ab.castTime - this.castTimeBonus(id) : 0;
  }
  cooldownFor(id) {
    const ab = this.A[id];
    return this.cooldownBonus(id, ab.cd || 0);
  }
  castLeft() { return this.casting ? Math.max(0, this.casting.end - this.t) : 0; }

  // Starts a cast. A cast that resets the swings holds them for the cast and restarts the timers after it: a full
  // main-hand swing and half an off-hand one (restartSwings).
  beginCast(id) {
    const c = { id, start: this.t, end: this.t + this.castTime(id), resets: this.castResets(id), mh0: this.mhNext, oh0: this.ohNext };
    this.casting = c;
    if (c.resets) {
      this.mhNext = Math.max(this.mhNext, c.end);
      if (this.dual) this.ohNext = Math.max(this.ohNext, c.end);
    }
    this.emit({ type: 'castStart', id, end: c.end });
    this.schedule(c.end, () => this.finishCast(c));
  }

  finishCast(c) {
    if (this.casting !== c) return; // cancelled
    if (this.t < c.end - 1e-9) return; // pushed back: it lands later
    this.casting = null;
    this.onCastLanded(c);
    this.lastCastDone = { id: c.id, at: this.t };
    if (c.resets) this.restartSwings();
    this.emit({ type: 'castEnd', id: c.id });
    this.completeCast(c);
  }

  // A cast that restarts the swing timer starts a full main-hand swing and half an off-hand one (wowsims d9dd5fd
  // attack.go restartMeleeSwings, EV-0334: the off hand waits half a swing, not a full one). Before the pull wowsims
  // restarts them too; the trainer's pre-pull clock stands still at 0, so a pre-pull cast leaves them be.
  restartSwings() {
    if (Number.isFinite(this.mhNext)) this.mhNext = this.t + this.c.mh.speed / this.hasteMult();
    if (this.dual) this.ohNext = this.t + this.c.oh.speed / this.hasteMult() / 2;
  }
  // An instant cast whose spell states SpellInterrupts.InterruptFlags 0x8, without Attributes[6] 0x2000000, restarts
  // the swing timer (wowsims d9dd5fd SpellFlagInstantResetsSwing, EV-0334): Barkskin, the healing potions.
  instantRestartsSwing(spellId) {
    if (this.started && INSTANT_SWING_RESETS.has(spellId)) this.restartSwings();
  }

  // Moving stops a cast: its cost comes back and its cooldown does not start.
  cancelCast(reason = 'Interrupted') {
    const c = this.casting;
    if (!c) return;
    this.casting = null;
    this.gain(this.costOnCancel(c.id), 'refund');
    this.cds[c.id] = 0;
    if (c.resets) { this.mhNext = Math.max(this.t, c.mh0); this.ohNext = Math.max(this.t, c.oh0); } // the held swings go on
    this.emit({ type: 'castEnd', id: c.id, cancelled: true });
    this.emit({ type: 'error', reason });
  }

  // ---- damage taken (boss fights, drills) ----------------------------------------------------

  // Physical damage you take is reduced by your armor, against a level 63 attacker.
  armorTakenMult() {
    const armor = this.c.armor + this.bonusArmor() + (this.tempStats().potionArmor || 0); // Greater Stoneshield Potion
    return 1 - Math.min(0.75, armor / (armor + ARMOR_CONSTANT_63));
  }
  // Armor and resistances from the class's own buffs (a paladin's Devotion and resistance auras).
  bonusArmor() { return 0; }
  resistance(school) { return 0; }
  // A spell's average share resisted: resistance / (5 x the attacker's level 63) x 75%, at most 75% (wowsims f4b6410,
  // spell_resistances.go averageResist, EV-0352).
  resistTakenMult(school) { return 1 - Math.min(0.75, 0.75 * this.resistance(school) / (5 * 63)); }

  // A hit on the player. Physical damage is reduced by armor, a spell's by your resistance. Returns the damage taken.
  // periodic: a tick (its rage counts double, as a spell school's does). swing: a mob's melee auto attack (a whelp's
  // bite, the training hit); any other physical hit is a special (Cleave, Tail Sweep).
  // self: damage you deal to yourself (a Goblin Sapper Charge's hit on you). resist: false for a spell your resistance
  // does not touch (a Rune's damage to you, which has no defense type).
  takeDamage(amount, { school = 'physical', name = 'Boss', periodic = false, swing = false, self = false, resist = true } = {}) {
    if (this.over || this.dead) return 0;
    const armorMult = school === 'physical' ? this.armorTakenMult() : resist ? this.resistTakenMult(school) : 1;
    // The rage a hit gives reads it after your damage taken multipliers, before armor and resistances (wowsims
    // b3784e4, sim/core/rage.go); a physical special's reads the damage that lands, after armor (wowsims 77c8d27,
    // EV-0118: max(0, PostOutcomeDamage), before absorbs).
    const taken = this.damageTakenMult();
    const special = school === 'physical' && !periodic && !swing;
    const dmg = amount * armorMult * taken;
    return this.suffer(dmg, special ? Math.max(0, dmg) : amount * taken, { name, school, periodic, special, self });
  }

  // Damage dmg (after mitigation; raw before it, which the rage from it counts) taken from `name`.
  // special: a physical hit that is not a melee auto attack (takeDamage).
  suffer(dmg, raw, { name, school = 'physical', outcome = 'hit', periodic = false, special = false, self = false }) {
    if (this.over || this.dead) return 0; // nothing lands on the dead
    // Immune (a mage's Ice Block, immuneUntil; Blessing of Protection against physical hits): nothing lands.
    const shielded = this.hasExternals && school === 'physical' && this.externalOn('physImmune');
    if (this.immuneUntil > this.t || shielded) { this.emit({ type: 'hurt', amount: 0, name, school, outcome: 'immune' }); return 0; }
    if (this.hasExternals) dmg *= this.externalMult('dmgTaken'); // Pain Suppression
    // A shield on you (a priest's Power Word: Shield) takes the damage first.
    if (this.absorb > 0 && this.absorbEnd > this.t) {
      const took = Math.min(this.absorb, dmg);
      this.absorb -= took;
      dmg -= took;
      if (this.absorb <= 0) this.onAbsorbGone();
      if (dmg <= 0) { this.emit({ type: 'hurt', amount: 0, name, school, outcome: 'absorb' }); return 0; }
    }
    this.health -= dmg;
    this.review.damageTaken += dmg;
    this.stats.damageTakenBy[name] = (this.stats.damageTakenBy[name] || 0) + dmg;
    this.review.hitsTaken[name] = (this.review.hitsTaken[name] || 0) + 1;
    this.emit({ type: 'hurt', amount: Math.round(dmg), name, school, outcome });
    // The rage it gives (raw): a school other than physical, a periodic tick, or a physical hit that is not a melee auto
    // attack gives twice a melee swing's (wowsims 1eb92e0, 77c8d27 sim/core/rage.go SpellDamageTakenRageMultiplier).
    this.onDamageTaken(periodic || special || school !== 'physical' ? raw * SPELL_DAMAGE_TAKEN_RAGE_MULT : raw, dmg, outcome, school, periodic, self);
    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
      this.emit({ type: 'death', name });
      this.dropThreat();
      // A soulstone or a druid's Rebirth can bring you back (resWait, from main.js): the fight goes on without you for
      // that long, then ends for you.
      const wait = this.resWait ? this.resWait() : 0;
      if (wait > 0) this.schedule(this.t + wait, () => { if (this.dead) this.end(); });
      else this.end();
    } else if (dmg > 0 && this.casting) this.pushBack(this.casting);
    return dmg;
  }

  // Spell pushback: a hit while you cast delays the cast, 1 sec for the first hit and 0.2 sec less for each after, down
  // to 0.2 sec; a hit while you channel cuts 25% of the channel's full length off it. pushbackResist(c): the share the
  // class's talents and auras take off (wowsims/forever spell modifier 9, "pushback": they add up, to all of it at most); a
  // priest's Focused Casting (Martyrdom) takes it all.
  pushBack(c) {
    if (c.end <= this.t) return;
    const resist = this.aura('focusedCasting') ? 1 : Math.min(1, this.pushbackResist(c));
    if (resist >= 1) return;
    if (c.channel) {
      const full = (c.full ||= c.end - c.start); // the channel's whole length, kept from the first hit
      const cut = Math.min(c.end - this.t, full * 0.25 * (1 - resist));
      c.end -= cut;
      this.emit({ type: 'pushback', id: c.id, end: c.end, amount: -cut, channel: true });
      this.schedule(c.end, () => {
        if (this.casting !== c) return;
        this.casting = null;
        if (this.onChannelCancelled) this.onChannelCancelled(c);
        this.emit({ type: 'castEnd', id: c.id });
      });
      return;
    }
    // A hardcast: the first push moves it 1.0 sec, each later one 0.2 sec less down to 0.2 sec (0.8, 0.6, 0.4, then 0.2
    // for every hit after), and no push leaves more than the full cast time to go (wowsims 5e8798f sim/core/cast.go
    // Hardcast.pushBack, SpellPushbackFirst / SpellPushbackStep, EV-0240).
    const castTime = (c.castTime ||= c.end - c.start); // the full cast time, kept from the first hit
    const step = Math.max(0.2, 1 - 0.2 * (c.pushes || 0));
    c.pushes = (c.pushes || 0) + 1;
    const d = Math.min(step, this.t + castTime - c.end) * (1 - resist);
    if (d <= 0) return;
    c.end += d;
    if (c.resets) { // the held swings wait out the pushed cast (wowsims attack.go: held while Hardcast.Expires is ahead)
      this.mhNext = Math.max(this.mhNext, c.end);
      if (this.dual) this.ohNext = Math.max(this.ohNext, c.end);
    }
    this.schedule(c.end, () => this.finishCast(c));
    this.emit({ type: 'pushback', id: c.id, end: c.end, amount: d });
  }
  pushbackResist() { return 0; }

  // Back from the dead (a soulstone, a Rebirth) with this health and mana.
  revive(health, mana = 0, by = null) {
    if (!this.dead || this.over) return false;
    this.dead = false;
    this.health = Math.min(this.maxHealth, health);
    if (mana && this.maxMana) this.addMana(mana, 'Resurrection');
    if (Number.isFinite(this.mhNext)) this.mhNext = Math.max(this.mhNext, this.t + 1);
    this.emit({ type: 'revive', by });
    return true;
  }

  // ---- the targets hit back (tank fights) ---------------------------------------------------------

  // Your defense skill above 300 and avoidance against a level 63 boss, as fractions (sim/core/unit.go
  // GetTotal*ChanceAsDefender): each defense point adds 0.04% to miss, dodge, parry and block.
  defenseSkill() { return (this.c.defense || 0) + this.bonusDefense(); }
  // In the middle of your own cast or channel (the wand's Shoot aside) you dodge, parry and block nothing (wowsims
  // d9e6ce9, sim/core/unit.go avoidsNothing, EV-0358).
  avoidance(attacker = null) {
    const def = this.defenseSkill() * PER_DEFENSE / 100;
    const ld = BOSS_MELEE.levelDelta;
    const open = !!this.casting && this.casting.id !== 'wand';
    return {
      miss: Math.max(0, 0.05 + ld + def + this.bonusMiss(attacker)),
      dodge: open ? 0 : Math.max(0, ld + ((this.c.dodgePct || 0) + this.bonusDodge()) / 100 + def),
      parry: open ? 0 : Math.max(0, 0.05 + ld + ((this.c.parryPct || 0) + this.bonusParry()) / 100 + def),
      block: this.c.shield && !open ? Math.max(0, 0.05 + ld + ((this.c.blockPct || 0) + this.bonusBlock()) / 100 + def) : 0,
      crit: Math.max(0, BOSS_MELEE.critPct / 100 - def),
      crush: BOSS_MELEE.crush,
    };
  }
  blockValue() { return this.c.blockValue || 0; }

  // Seconds between target i's swings: 3 s unless the boss has its own (bossMelee), slower under Thunder Clap.
  bossSpeed(i) { return this.bossMelee.speed / (1 - this.enc.attackSlow(this.targets[i], this.t)); }

  // Target i swings at whoever has its aggro. At you: one roll over miss, dodge, parry, block, crit and crushing
  // blow (sim/core/spell_outcome.go outcomeEnemyMeleeWhite), armor before the crit and the block.
  bossSwing(i) {
    const target = this.targets[i];
    this.bossAt[i] = this.t + this.bossSpeed(i);
    if (target.dead) { this.bossAt[i] = Infinity; return; }
    if (!this.hasAggro(i) || this.dead) { this.emit({ type: 'bossSwing', target: i, me: false }); return; }
    // Out of its reach it waits for you, as your own swings do.
    if (this.geo.dist[i] > this.meleeReach(i)) { this.bossAt[i] = this.t + 0.1; return; }
    const B = this.bossMelee;
    const av = this.avoidance(target);
    const r = this.rng();
    let acc = av.miss;
    let outcome = 'hit';
    if (r < acc) outcome = 'miss';
    else if (r < (acc += av.dodge)) outcome = 'dodge';
    else if (r < (acc += av.parry)) outcome = 'parry';
    else if (r < (acc += av.block)) outcome = 'block';
    else if (r < (acc += av.crit)) outcome = 'crit';
    else if (r < (acc += av.crush)) outcome = 'crush';
    this.emit({ type: 'bossSwing', target: i, me: true, outcome });
    if (outcome === 'miss' || outcome === 'dodge' || outcome === 'parry') {
      if (outcome === 'parry') this.parryHaste();
      this.review.avoided = (this.review.avoided || 0) + 1;
      this.emit({ type: 'hurt', amount: 0, name: 'Melee', school: 'physical', outcome });
      this.onAvoid(outcome, target);
      return;
    }
    const ap = Math.max(0, B.ap - this.enc.apReduction(target, this.t));
    // Curse of Weakness: a flat amount less per hit.
    const raw = Math.max(0, B.min * (1 + B.spread * this.rng() + ap * B.apCoef) - (target.weaknessEnd > this.t ? target.weakness : 0));
    const mult = outcome === 'crit' ? 2 : outcome === 'crush' ? 1.5 : 1;
    const taken = this.damageTakenMult();
    let dmg = raw * this.armorTakenMult() * taken * mult;
    if (outcome === 'block') {
      const blocked = Math.min(dmg, this.blockValue());
      dmg -= blocked;
      this.review.blocked = (this.review.blocked || 0) + blocked;
    }
    // Rage: after the damage taken multipliers, before armor and block; a hit blocked in full gives none (one whose
    // remainder a shield absorbs still does: wowsims 144ca58 sim/core/rage.go).
    const fullBlock = outcome === 'block' && dmg <= 0;
    this.suffer(dmg, fullBlock ? 0 : raw * mult * taken, { name: 'Melee', outcome });
    // fullBlock: a damage shield reflects nothing on it (wowsims bc84459, 6c1ca47 buffs/generated_support.go).
    if (!this.dead) this.onStruck(outcome, target, fullBlock);
    if (outcome === 'block') this.onAvoid(outcome, target);
  }

  // Parry haste (sim/core/attack.go applyParryHaste): your next swing comes up to 40% of its time sooner, but not
  // sooner than 20% of it.
  parryHaste() {
    const speed = this.c.mh.speed / this.hasteMult();
    const left = this.mhNext - this.t;
    if (left > speed * 0.2) this.mhNext -= Math.min(speed * 0.4, left - speed * 0.2);
  }

  // ---- threat and aggro ----------------------------------------------------------------------------

  tps() { return this.t > 0 ? this.threatTotal / this.t : 0; }

  // Threat on target i: `raw` (the ability's, see threatOf) times your threat multiplier, on the meter under `key`.
  addThreat(key, name, i, raw) {
    const amount = raw * this.threatMult() * this.talentThreatMult(key);
    if (!(amount > 0) || !this.targets[i]) return;
    this.threat[i] += amount;
    this.threatTotal += amount;
    const m = this.threatMeter[key] || (this.threatMeter[key] = { name, threat: 0 });
    m.threat += amount;
    this.updateAggro(i);
  }

  // Your talents that lower the threat of a school (data/threat-talents.js: Burning Soul, Frost Channeling, Silent
  // Resolve, Subtlety, Natural Grace, Spirit Weapons, Suppression), for what `key` is.
  talentThreatMult(key) {
    const tt = this.threatTalents;
    if (!tt || !this.tal) return 1;
    const ab = this.A && this.A[key];
    const school = (ab && ab.school) || 'physical';
    let m = 1;
    for (const [talent, t] of Object.entries(tt)) {
      const rank = this.tal[talent] || 0;
      if (rank && (!t.schools || t.schools.includes(school))) m *= 1 + t.pct * Math.min(rank, t.max) / t.max;
    }
    return m;
  }

  hasAggro(i) { return this.holder[i] === 'me'; }

  // Who has the targets at the pull: alone, you; in a group, whoever pulls (opts.firstAggro), so every player's
  // browser starts with the same holder.
  static firstHolder(opts) {
    if (!opts.tank) return null;
    if (!opts.group) return 'me';
    return opts.firstAggro ? 'me' : 'other';
  }

  // In a group: the highest threat anyone else has on target i.
  setOthersThreat(i, threat) {
    this.othersThreat[i] = threat;
    this.updateAggro(i);
  }

  // Whoever has a target keeps it until someone else has 110% of their threat in melee range (130% from further off),
  // and for the first 2 s after the pull. Taking it is announced to the others (an 'aggro' event the group passes on, see lostAggro),
  // so everyone's browser agrees on who is hit.
  updateAggro(i) {
    if (!this.o.tank || !this.o.group || this.t < PULL_GRACE) return; // alone the targets attack you
    const mine = this.threat[i];
    const other = this.othersThreat[i];
    const was = this.holder[i];
    if (was === 'me' && other > mine * AGGRO_PULL) this.holder[i] = 'other';
    else if (was !== 'me' && mine > other * (this.inMelee(i) ? AGGRO_PULL : AGGRO_PULL_RANGED)) this.holder[i] = 'me';
    if (this.holder[i] !== was) this.emit({ type: 'aggro', target: i, me: this.holder[i] === 'me' });
  }

  // Dying (or Vanish) wipes your threat: what you held turns to whoever is next on its table, and you start again
  // from nothing.
  dropThreat() {
    this.targets.forEach((t, i) => {
      this.threat[i] = 0;
      if (this.o.tank && this.o.group && this.holder[i] === 'me') this.lostAggro(i);
    });
  }

  // Another player taunted target i: it attacks them now.
  lostAggro(i) {
    if (this.holder[i] !== 'me') { this.holder[i] = 'other'; return; }
    this.holder[i] = 'other';
    this.emit({ type: 'aggro', target: i, me: false });
  }

  // Taunt: target i attacks you, and your threat rises to the highest anyone has on it.
  taunt(i) {
    const lift = Math.max(0, this.othersThreat[i] - this.threat[i]);
    this.threat[i] += lift;
    this.threatTotal += lift;
    const m = this.threatMeter.taunt || (this.threatMeter.taunt = { name: 'Taunt', threat: 0 });
    m.threat += lift;
    const was = this.holder[i];
    this.holder[i] = 'me';
    if (was !== 'me') this.emit({ type: 'aggro', target: i, me: true });
  }

  // /cancelaura: takes an aura of yours off; whether it was up.
  cancelAura(id) {
    if (!this.aura(id)) return false;
    this.dropAura(id);
    this.onAuraCancelled(id);
    return true;
  }

  heal(amount) {
    if (this.dead) return;
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  // A shield on you: it takes damage before your health until it is used up or runs out.
  addAbsorb(amount, duration) {
    this.absorb = amount;
    this.absorbEnd = this.t + duration;
  }
  absorbLeft() { return this.absorb > 0 && this.absorbEnd > this.t ? this.absorb : 0; }

  // Group play: another player's cooldown on you, an aura with `ext` (main.js puts it up as ext:<id>; the values in
  // data/raid-cooldowns.js). hasExternals: one has been put up this fight, so the checks are skipped otherwise.
  externalMult(field) {
    let m = 1;
    for (const a of Object.values(this.auras)) if (a.ext && a.ext[field] && a.end > this.t) m *= 1 + a.ext[field];
    return m;
  }
  externalOn(field) { return Object.values(this.auras).some((a) => a.ext && a.ext[field] && a.end > this.t); }
  // A heal of your own (Drain Life, Desperate Prayer): shown on you and in the log.
  selfHeal(amount) {
    if (this.dead || !(amount > 0)) return;
    this.heal(amount);
    this.emit({ type: 'heal', amount: Math.round(amount) });
  }

  // Flat physical damage per hit: the raid's Gift of Arthas on the target plus your own gear's bonus.
  physDmgBonus(target = this.target) { return this.enc.raid.physDmgTaken + (this.c.physDmgBonus || 0) + this.enc.physDmgTaken(target, this.t); }
  // Your own state on a target (your bleeds), on the shared encounter.
  own(target) { return this.enc.own(target, this.uid); }

  // A target's armor after the debuffs on it (the encounter's) and your own armor penetration.
  armorMult(target) {
    const removed = this.enc.armorRemoved(target, this.t) + (this.c.arpen || 0) + this.tempStats().arpen;
    let armor = Math.max(0, BOSS_ARMOR - removed);
    armor = this.applyArmorIgnore(armor);
    const reduction = Math.min(0.75, armor / (armor + 400 + 85 * PLAYER_LEVEL));
    return 1 - reduction;
  }

  // Seconds until an ability is off its GCD, cooldown and any cast in progress.
  readyIn(id) {
    const ab = this.A[id];
    return Math.max(ab.gcd ? this.gcdLeft() : 0, this.cdLeft(id), this.casting ? this.castLeft() + 0.001 : 0);
  }

  // ---- time --------------------------------------------------------------------------------

  start() {
    if (this.started) return;
    this.started = true;
    if (this.hasGatheringFlame() && !this.geo.moving) this.gatherFlameAt(this.stillSince + GATHERING_FLAME.still);
    this.onStart();
    // "Take a hit every N s": the hits (and what they give the class); your healers bring the health back meanwhile.
    if (this.o.hitEvery > 0) {
      this.every(this.o.hitEvery, () => this.takeDamage(this.maxHealth * TRAINING_HIT, { name: 'Training hit', swing: true }));
      this.every(1, () => this.heal(this.maxHealth * TRAINING_HIT / this.o.hitEvery));
    }
    // The targets hit back: their first swings at random within one swing (sim/core/target.go Enable), and your
    // healers heal you every second.
    if (this.o.tank) {
      this.bossAt = this.targets.map(() => this.t + this.rng() * this.bossMelee.speed);
      if (this.o.hps > 0) this.every(1, () => this.heal(this.o.hps));
    }
    // HP5 from gear, elixirs and item effects, and the in-combat share of the Spirit regen, capped at all of it (a
    // Troll's, Eluvi'tor's), times the health regen multiplier (a Troll's) (sim/core/health.go RunTask, regenPerTick,
    // wowsims 1b5865c): a tick heals only below full health.
    const spiritRate = SPIRIT_HEALTH_REGEN[this.c.classId || 'warrior'];
    const troll = this.c.race === 'RaceTroll';
    this.every(HEALTH_REGEN_TICK, () => {
      const temp = this.tempStats();
      let amount = ((this.c.hp5 || 0) + temp.hp5) * HEALTH_REGEN_TICK / 5;
      const share = Math.min((troll ? TROLL_COMBAT_REGEN_SHARE : 0) + (temp.regenInCombat || 0), 1);
      if (spiritRate && share > 0) {
        const spi = (this.c.spi || 0) + temp.spi, scale = share * SPIRIT_HEALTH_REGEN_SCALE * (troll ? TROLL_HEALTH_REGEN_MULT : 1);
        amount += scale * (spiritRate[0] * Math.min(spi, 50) + spiritRate[1] * Math.max(spi - 50, 0));
      }
      if (amount > 0 && this.health < this.maxHealth) this.heal(amount);
    });
    this.emit({ type: 'start' });
    this.scheduleHelpSunders();
  }

  // "Help stack": other warriors in the raid spend their first global cooldowns sundering the main target until it
  // has 5 stacks. Each application lasts 30 s from the last one, so keeping it up is up to you.
  scheduleHelpSunders() {
    const sunder = this.c.sunder || {};
    if (sunder.mode !== 'help') return;
    const warriors = Math.max(1, sunder.warriors || 1);
    const target = this.targets[0];
    for (let gcd = 0; gcd < 5; gcd++) {
      this.schedule(0.3 + gcd * GCD, () => {
        for (let w = 0; w < warriors && !(target.sunderEnd > this.t && target.sunder >= SUNDER.maxStacks); w++) {
          if (!this.enc.addSunder(target, this.t)) break; // none land under Expose Armor (wowsims 7780b14)
          this.emit({ type: 'raidSunder', warrior: w + 2, stacks: target.sunder });
        }
      });
    }
  }

  schedule(at, fn) {
    this.events.push({ at, fn });
  }

  every(interval, fn) {
    const tick = () => { fn(); this.schedule(this.t + interval, tick); };
    this.schedule(this.t + interval, tick);
  }

  // A bot's walk (an APL move): towards `to` yards from the target at run speed (7 yards a second, faster or slower
  // with the class's moveSpeedMult), moving while it walks. advance takes the steps.
  walkTo(to, recheck = false) { this.walk = { to, recheck }; }
  stopWalk() {
    if (!this.walk) return;
    this.walk = null;
    this.setGeometry({ ...this.geo, moving: false });
  }
  walkStep(dt) {
    const w = this.walk;
    const left = w.to - this.geo.dist[this.primary];
    const step = RUN_SPEED * (this.moveSpeedMult ? this.moveSpeedMult() : 1) * dt;
    // Within the APL's 0.05 yards of 'already there' (js/apl.js move) it lands exactly on the spot: a rechecked walk
    // stopped a hair short (5.005 yards for a melee range of 5) would leave you out of melee reach with no move left to
    // finish it, and the melee rotation stood there for the rest of the fight.
    const arrived = Math.abs(left) <= step + 0.05;
    if (arrived) this.walk = null;
    const delta = arrived ? left : Math.sign(left) * step;
    this.setGeometry({ ...this.geo, dist: this.geo.dist.map((d) => Math.max(0, d + delta)), moving: !arrived });
  }

  // Runs the fight forward to time `to`, processing swings and events in order.
  advance(to) {
    if (!this.started || this.over) return;
    to = Math.min(to, this.endTime);
    if (this.walk && to > this.t) this.walkStep(to - this.t);
    for (;;) {
      let next = this.mhNext;
      let kind = 'mh';
      if (this.dual && this.ohNext < next) { next = this.ohNext; kind = 'oh'; }
      let evIdx = -1;
      for (let i = 0; i < this.events.length; i++) {
        if (this.events[i].at < next) { next = this.events[i].at; kind = 'ev'; evIdx = i; }
      }
      let bossIdx = -1;
      for (let i = 0; i < this.bossAt.length; i++) {
        if (this.bossAt[i] < next) { next = this.bossAt[i]; kind = 'boss'; bossIdx = i; }
      }
      if (this.pending && this.pending.at <= next) { next = this.pending.at; kind = 'pending'; }
      if (next > to) break;

      this.trackReview(next);
      this.t = next;
      // The dead do not swing (they may yet be brought back).
      if ((kind === 'mh' || kind === 'oh') && this.dead) this[`${kind}Next`] = this.t + 1;
      else if (kind === 'mh') this.swing('mh');
      else if (kind === 'oh') this.swing('oh');
      else if (kind === 'boss') this.bossSwing(bossIdx);
      else if (kind === 'pending') {
        const { id, clip } = this.pending;
        this.pending = null;
        const reason = this.blocker(id, clip && this.clips(id)); // a press made to clip a channel (caster.js clips)
        if (!reason) this.cast(id); else this.emit({ type: 'error', reason });
      } else {
        const ev = this.events.splice(evIdx, 1)[0];
        ev.fn();
      }
      if (this.over) return; // the last dummy died (or you did)
      this.trackDebuffs();
    }
    this.trackReview(to);
    this.t = to;
    this.trackDebuffs();
    this.sampleResource();
    if (this.t >= this.endTime) this.end();
  }

  // You end the fight (infinite health, or any fight early).
  stop() { if (this.started && !this.over) this.end(); }

  end() {
    if (this.over) return;
    this.over = true;
    for (const [id, a] of Object.entries(this.stats.auras)) if (a.since != null) this.closeAura(id, this.t);
    // The debuffs end with the fight.
    for (const d of Object.values(this.stats.debuffs)) {
      d.intervals = d.intervals.map(([s, e]) => [s, Math.min(e, this.t)]).filter(([s, e]) => e > s);
      d.uptime = d.intervals.reduce((sum, [s, e]) => sum + e - s, 0);
    }
    this.emit({ type: 'end' });
  }

  // Debuffs on your target and how long they were up, whoever applied them (you, the raid's NPCs, the group): the
  // results' Debuffs table and timeline. Sampled as the fight advances; an interval runs to the debuff's end, and a
  // refresh that pushes the end out counts as another application.
  trackDebuffs() {
    const t = this.target;
    if (!t) return;
    for (const d of TRACKED_DEBUFFS) {
      const end = t[d.end] || 0;
      if (!(end > this.t)) continue;
      const info = this.stats.debuffs[d.id] || (this.stats.debuffs[d.id] = { name: d.name, icon: d.icon, procs: 0, uptime: 0, intervals: [] });
      const last = info.intervals[info.intervals.length - 1];
      if (last && last[1] >= this.t - 1e-6) {
        if (end > last[1] + 1e-6) { last[1] = end; info.procs++; }
      } else {
        info.intervals.push([this.t, end]);
        info.procs++;
      }
    }
  }

  // Aura uptime bookkeeping for the results.
  openAura(id, a) {
    const info = this.stats.auras[id] || (this.stats.auras[id] = { name: a.name || id, icon: a.icon, procs: 0, uptime: 0, since: null, intervals: [] });
    info.procs++;
    if (info.since == null) info.since = Math.max(0, this.t);
  }

  closeAura(id, at) {
    const info = this.stats.auras[id];
    if (!info || info.since == null) return;
    const end = Math.min(at, this.endTime);
    if (end > info.since) {
      info.uptime += end - info.since;
      info.intervals.push([info.since, end]);
    }
    info.since = null;
    this.emit({ type: 'auraEnd', id, name: info.name });
  }

  // ---- auras -------------------------------------------------------------------------------

  // Starts or refreshes an aura. extra: { stats, stacks, maxStacks, name, icon } for item auras.
  setAura(id, duration, stacks = 0, extra = null) {
    const hasteBefore = this.hasteMult();
    const prev = this.aura(id);
    const a = { end: this.t + duration, stacks, duration, ...(extra || {}) };
    if (extra && extra.maxStacks) a.stacks = Math.min(extra.maxStacks, (prev ? prev.stacks : 0) + 1);
    this.auras[id] = a;
    if (!prev && this.stats.auras[id] && this.stats.auras[id].since != null) this.closeAura(id, this.t);
    this.openAura(id, { name: (extra && extra.name) || this.constructor.AURA_NAMES[id] || id, icon: extra && extra.icon });
    this.rescaleSwings(hasteBefore);
    if (Number.isFinite(a.end)) {
      const end = a.end;
      this.schedule(end, () => this.expire(id, end));
    }
    this.emit({ type: 'aura', id });
  }

  expire(id, end) {
    const a = this.auras[id];
    if (!a || a.end !== end) return;
    a.end = Infinity;
    const hasteBefore = this.hasteMult();
    delete this.auras[id];
    this.rescaleSwings(hasteBefore);
    this.closeAura(id, end);
    this.cooldownOnEvent(id);
    this.onAuraExpired(id);
  }

  dropAura(id) {
    const a = this.auras[id];
    if (!a) return;
    a.end = Infinity;
    const hasteBefore = this.hasteMult();
    delete this.auras[id];
    this.rescaleSwings(hasteBefore);
    this.closeAura(id, this.t);
    this.cooldownOnEvent(id);
  }

  cooldownOnEvent(auraId) {
    const id = this.constructor.COOLDOWN_ON_EVENT[auraId];
    if (id && this.A[id] && this.A[id].cd) this.cds[id] = this.t + this.cooldownFor(id);
  }
  // The refusal for a Cooldown On Event spell cast while its buff is up.
  cooldownOnEventActive(id) {
    return Object.entries(this.constructor.COOLDOWN_ON_EVENT).some(([aura, ab]) => ab === id && this.aura(aura));
  }

  // A haste change speeds up or slows down the swings already in progress.
  rescaleSwings(hasteBefore) {
    const after = this.hasteMult();
    if (Math.abs(after - hasteBefore) < 1e-12) return;
    const ratio = hasteBefore / after;
    if (this.mhNext > this.t) this.mhNext = this.t + (this.mhNext - this.t) * ratio;
    if (this.dual && this.ohNext > this.t) this.ohNext = this.t + (this.ohNext - this.t) * ratio;
  }

  // ---- item effects (wowsims spell store) --------------------------------------------------

  // Applies an item, enchant or consumable effect: fx = { b: spell id, d: duration ms, s: stats }.
  applyEffect(fx, key, label, icon, parentEnd = null) {
    const sp = DB.spells[fx.b];
    const name = label || (sp && sp.n);
    const durMs = fx.d > 0 ? fx.d : sp && sp.d > 0 ? sp.d : 0;
    // Some effects are stronger, or last longer, in an area (Second Wind twice in Mountainous ones: conditions.js).
    const area = areaMult(this.cond, fx.b);
    const duration = parentEnd != null ? parentEnd - this.t : (durMs / 1000 + (PROC_DURATION_EXTRA[fx.b] || 0)) * area.duration;
    // Attack power and spell damage a buff gives against one creature type, which its row states in auras of their own
    // (Potion of Beast Slaying, Argent Avenger, Draconic Infused Emblem's other half).
    const versusStats = {};
    for (const e of (sp && sp.fx) || []) {
      const stat = VERSUS_AURAS[e.a];
      if (stat && maskMatches(this.cond, e.m)) versusStats[stat] = (versusStats[stat] || 0) + (e.bp || 0);
    }

    if (fx.s && Object.keys(fx.s).length) {
      const stats = statsFromEnum(fx.s);
      // The item effect entry carries the buff's stats alone; a single (not stacking) buff's melee speed comes from its
      // row (Ragehammer's Enrage 12686: 102 attack power and 6% melee attack speed; wowsims shared_utils.go
      // spellDataProcAura AttachHastePseudoStats, 75bda6a / PR #1198).
      if (sp && !fx.max) {
        for (const e of sp.fx) {
          if (e.t === 'E_APPLY_AURA' && e.a && e.a.startsWith('A_MOD_MELEE_HASTE')) stats.hastePct = (stats.hastePct || 0) + (e.bp || 0);
        }
      }
      // A buff's share of the out-of-combat Spirit health regen that goes on in combat (Eluvi'tor 284042's Shen'dorei
      // Spirit 1321504, A_MOD_REGEN_DURING_COMBAT 100; wowsims 1b5865c parse_effects_table.go, items_weapons.go): a
      // negative one (Health Funnel on the pet) is left unparsed there too.
      if (sp) {
        for (const e of sp.fx) {
          if (e.t === 'E_APPLY_AURA' && e.a === 'A_MOD_REGEN_DURING_COMBAT' && e.bp > 0) stats.regenInCombat = (stats.regenInCombat || 0) + e.bp / 100;
        }
      }
      for (const [k, v] of Object.entries(versusStats)) stats[k] = (stats[k] || 0) + v;
      if (area.amount !== 1) for (const k of Object.keys(stats)) stats[k] *= area.amount;
      this.setAura(key, duration, 0, { stats, name, icon, maxStacks: fx.max });
      return;
    }
    if (!sp) return;

    const stats = { ...versusStats };
    let damageDone = false;
    for (const e of sp.fx) {
      const bp = e.bp || 0;
      if (e.t === 'E_APPLY_AURA') {
        switch (e.a) {
          case 'A_MOD_STAT':
            if (!e.m || e.m === -1) stats.str = (stats.str || 0) + bp;
            if (e.m === 1 || e.m === -1) stats.agi = (stats.agi || 0) + bp;
            break;
          case 'A_MOD_ATTACK_POWER': stats.ap = (stats.ap || 0) + bp; break;
          case 'A_MOD_MELEE_HASTE':
          case 'A_MOD_MELEE_HASTE_2':
          case 'A_MOD_MELEE_HASTE_3': stats.hastePct = (stats.hastePct || 0) + bp; break;
          case 'A_MOD_CRIT_PCT': stats.critPct = (stats.critPct || 0) + bp; break;
          // Melee hit chance (Felstriker 16551, 100% hit and crit for 3 sec at 0.5 ppm (db.js), wowsims 1d66546 / 023691f):
          // wowsims' statBuff PhysicalHitPercent (spelldata parse_effects_table.go), so it removes misses alone.
          case 'A_MOD_HIT_CHANCE': stats.hitPct = (stats.hitPct || 0) + bp; break;
          case 'A_MOD_DAMAGE_PERCENT_DONE': if ((e.m || 0) & 1) stats.dmgPct = (stats.dmgPct || 0) + bp; break;
          // A mark on the target: more crit for your attacks against it alone (Blackhand's Breadth 1318944; wowsims
          // items_trinkets.go 8d89991, AttackTable.BonusCritPercent). Its doubling against Orcs and Ogres never applies here.
          case 'A_MOD_CRIT_CHANCE_FOR_CASTER':
            if (this.target) Object.assign(this.own(this.target), { markCrit: bp, markCritEnd: this.t + duration });
            break;
          // A debuff on the target: more magic damage taken (Nightfall's Spell Vulnerability, magic schools 126).
          case 'A_MOD_DAMAGE_PERCENT_TAKEN':
            if (bp > 0 && ((e.m || 0) & 126)) this.addSpellVuln(this.target, duration, bp / 100);
            break;
          case 'A_MOD_ARMOR_NO_MODS':
          case 'A_MOD_RESISTANCE':
            // Weapon armor debuffs (minor armor reduction group, engine/target.js): Annihilator's Armor Shatter and
            // Bashguuder's / Rivenspike's Puncture Armor 17315, stacking to 3 with the raid wielder's.
            if (bp < 0 && ((e.m || 0) & 1) && fx.b === 16928) this.addShatter(this.target, duration);
            if (bp < 0 && ((e.m || 0) & 1) && fx.b === 17315) this.addPuncture(this.target, duration);
            break;
          // Flat physical damage taken on the target (Lacerations 10370, physical school mask 1).
          case 'A_MOD_DAMAGE_TAKEN':
            if (bp > 0 && ((e.m || 0) & 1) && this.target) this.addLacerations(this.target, duration, sp.ms || 1, bp);
            break;
          // A proc's damage over time on the target (Amalgamation Splitter's Split 1308463, 14 Shadow a second for 5 sec
          // at 2.25 ppm since wowsims #1641, c3941d0 / 29e0d94; Pyromancer's Baton's Ablaze 1320925): its duration over the effect's
          // period in ticks of the effect's damage (wowsims spelldata DotConfig). A new proc on a ticking one starts it
          // over (Dot.Apply). One with no defense type lands with no hit roll, and its ticks crit at the class base
          // spell crit alone, for 150%, only where the spell states Periodic Can Crit (TICK_BASE_CRIT; wowsims
          // 284f7d3 / 7ae4b43, #1732, shared_utils.go NoDefenseTypeTickOutcome, OutcomeTickBaseSpellCrit, EV-0326).
          case 'A_PERIODIC_DAMAGE': {
            const target = this.target;
            if (!target || !(bp > 0) || !(durMs > 0)) break;
            const period = (e.p || 1000) / 1000;
            const ticks = Math.floor(durMs / 1000 / period + 1e-9);
            const front = FRONT_DAMAGE.has(fx.b) && this.geo.inFront[target.i] ? sp.fx[1].bp || 1 : 1;
            const tickCrits = sp.dt == null && TICK_BASE_CRIT.has(fx.b);
            const own = this.own(target);
            const dots = own.procDots || (own.procDots = {});
            const id = {};
            dots[fx.b] = id;
            for (let i = 1; i <= ticks; i++) {
              this.schedule(this.t + i * period, () => {
                if (dots[fx.b] !== id) return;
                const crit = tickCrits && this.rng() < (this.cs.spellCrit || 0) / 100;
                const dmg = (crit ? 1.5 : 1) * bp * front * (sp.sc === 1 ? this.armorMult(target) * this.damageMult() : this.spellVulnMult(target));
                this.record('proc:' + fx.b, name, dmg, crit ? 'crit' : 'hit', target.i, icon);
              });
            }
            break;
          }
          case 'A_PERIODIC_TRIGGER_SPELL': {
            const end = this.t + duration;
            const period = (e.p || 1000) / 1000;
            for (let t = this.t + period; t <= end + 1e-9; t += period) {
              this.schedule(t, () => this.applyEffect({ b: e.tr }, key + ':stack', label, icon, end));
            }
            break;
          }
          default: break;
        }
      } else if (e.t === 'E_APPLY_AREA_AURA_PARTY' && e.a === 'A_MOD_STAT' && e.m === 3) {
        // A party item's use puts the party buff's own copy on the wearer (Headmaster's Charge 13937: 18264, 20
        // Intellect; wowsims sim/common/forever/items_party.go registerPartyItemUse). It joins the party buff's
        // category, so with that buff ticked in the settings the wearer's copy adds nothing.
        if (!(PARTY_BUFF_OF_SPELL[fx.b] && (this.c.partyBuffs || []).includes(PARTY_BUFF_OF_SPELL[fx.b]))) stats.int = (stats.int || 0) + bp;
      } else if (e.t === 'E_TRIGGER_SPELL' && e.tr) {
        this.applyEffect({ b: e.tr }, key + ':stack', label, icon, this.t + duration);
      } else if (e.t === 'E_ADD_EXTRA_ATTACKS') {
        for (let i = 0; i < Math.max(1, bp); i++) this.mainHandAttack({ extra: true, source: name });
      } else if (e.t === 'E_SCHOOL_DAMAGE' && !damageDone) {
        damageDone = true; // further damage effects are side or self effects (Goblin Sapper Charge)
        // A spell with a spell power coefficient (an oil's) adds that share of your spell power in its school, rolled
        // apart from the base (BonusVariance, wowsims 9f3117c).
        const amount = bp * (1 + (this.rng() - 0.5) * (e.v || 0)) + (e.spc ? e.spc * this.procSpellPower(SCHOOL_OF_MASK[sp.sc]) * this.bonusRoll(e.v || 0) : 0);
        // An explosive is thrown at the target: it hits it, and the others within 10 yards of you (a caster stands
        // further off than the blast).
        const crits = baseSpellCrit(sp, key);
        const critRoll = () => crits && this.rng() < (this.cs.spellCrit || 0) / 100;
        if (SELF_DAMAGE.has(fx.b)) {
          // With no defense type, the Runes' damage to their user meets no resistance (wowsims f3967b1 / f091222,
          // consumable_explosives.go registerCasterDamageSpell, SpellFlagNoPartialResist, EV-0352).
          this.takeDamage(critRoll() ? amount * 2 : amount, { school: SCHOOL_OF_MASK[sp.sc] || 'physical', name, self: true, resist: sp.dt != null });
          continue;
        }
        const targets = key === 'explosive' ? this.targets.filter((t) => t.i === this.primary || this.geo.dist[t.i] <= 10) : [this.target];
        for (const target of targets) {
          if (key === 'explosive' && STUN_EXPLOSIVES.has(fx.b)) { this.record('proc:' + fx.b, name, 0, 'miss', target.i, icon); continue; }
          const crit = critRoll();
          let dmg = (crit ? 2 : 1) * (sp.sc === 1 ? amount * this.armorMult(target) * this.damageMult() : amount * this.spellVulnMult(target));
          if (FATAL_WOUNDS.has(fx.b) && (this.o.execute || 'last20') !== 'never' && this.started
            && this.healthPct(target.i) <= (sp.fx[2].bp || 0) / 100) dmg *= 1 + (sp.fx[1].bp || 0) / 100;
          dmg *= versusMult(this.cond, fx.b);
          if (sp.sc !== 1) dmg *= this.c.versusDamageMult || 1; // a physical hit has it in damageMult
          if (FRONT_DAMAGE.has(fx.b) && this.geo.inFront[target.i]) dmg *= sp.fx[1].bp || 1;
          this.record('proc:' + fx.b, name, dmg, crit ? 'crit' : 'hit', target.i, icon);
        }
      } else if (e.t === 'E_ENERGIZE') {
        this.energize(e.m || 0, bp * (1 + (this.rng() - 0.5) * (e.v || 0)), name);
      }
    }
    if (Object.keys(stats).length && duration > 0) {
      this.setAura(key, duration, 0, { stats, name, icon, maxStacks: sp.ms || 0 });
    }
  }

  // Spell power for a proc's spell, whatever the class: spell damage from gear and buffs, and the school's own.
  procSpellPower(school) {
    return (this.c.spellPower || 0) + ((this.c.schoolPower || {})[school] || 0) + this.tempStats().spellPower;
  }

  addSpellVuln(target, duration, pct) {
    this.enc.addSpellVuln(target, this.t, duration, pct);
    this.emit({ type: 'spellVuln', target: target.i, duration, pct }); // for the others in a group
  }
  // The magic damage a target takes more of, for anyone's spells: Spell Vulnerability while it lasts.
  spellVulnMult(target) {
    const t = typeof target === 'number' ? this.targets[target] : target || this.target;
    return t && t.spellVulnEnd > this.t ? 1 + (t.spellVuln || 0) : 1;
  }

  addShatter(target, duration) {
    this.enc.addShatter(target, this.t, duration);
    this.emit({ type: 'shatter', target: target.i, duration }); // for the others in a group
  }

  addPuncture(target, duration) {
    this.enc.addWeaponDebuff(target, this.t, 'puncture', duration, 3);
    this.emit({ type: 'puncture', target: target.i, duration });
  }

  // Lacerations (Mutilator 12469's 10370): the target takes `bp` more physical damage per stack, up to 5, from everyone
  // (wowsims A_MOD_DAMAGE_TAKEN, BonusPhysicalDamageTaken, 5829ef6).
  addLacerations(target, duration, max, bp) {
    this.enc.addLacerations(target, this.t, duration, max, bp);
    this.emit({ type: 'lacerations', target: target.i, duration, max, bp });
  }

  // The factor a white swing's equip procs per minute are cut by: WeaponSpeedMultiplier, faster and lighter swings
  // (Seal of the Crusader, paladin fight.js; Juju Flurry is not in the fight).
  whiteSwingProcCut() { return 1; }

  // Item, enchant and racial procs on a landed melee hit with `hand`. noWeaponProcs: an ability that is no weapon hit,
  // one whose row requires a shield (Shield Slam, Shield Bash) or has magic or no DefenseType (Sweeping Strikes' copied
  // hit), casts no weapon proc (a weapon's chance on hit, an enchant's, an oil's); equip procs still hear it (wowsims
  // core/aura_helpers.go canProcFrom, 87a3086 / f0fb975).
  // chain: the hit is a main-hand white swing (an extra attack's too; not a form's paw), so a weapon proc's melee strike
  // it casts is heard by the weapon procs once more: the main hand's own chance on hit, enchant and oil roll again, and
  // the strike that roll casts rolls nothing; a strike cast off anything else rolls nothing (wowsims 35b669d / 26f6d4c,
  // R-0040: shared_utils.go procDamageHandler). strikeOnly: that second roll, which equip procs never hear (a proc).
  // whiteSwing: the hit is a white swing (an extra attack's too, not Windfury Totem's strike, a special), whose equip
  // procs rated in procs per minute have 1/whiteSwingProcCut() of their chance: a set bonus's, a talent's, an item's
  // equip effect; a weapon's chance on hit, an enchant and an oil keep all of it (wowsims 59be952 / c50c3f2,
  // core/procs.go newAuraProcManager whiteSwingProc, EV-0062).
  rollProcs(hand, extra, target, noWeaponProcs = false, chain = false, strikeOnly = false, whiteSwing = false) {
    this.c.procs.forEach((p, n) => {
      const i = p.key ?? n; // a swap set's proc goes by its own number (character.js)
      if (p.hand !== 'any' && p.hand !== hand) return;
      if (p.spellHit) return; // a landed spell's, the caster fight's (caster.js rollSpellHitProcs)
      if (noWeaponProcs && p.weapon) return;
      if (strikeOnly && !p.weapon) return;
      // A spell that works on some creature types alone rolls on them alone (wowsims 6d68519 / e4b24c9 shared_utils.go
      // TargetCreatureTypes): Demonslaying's Smite Demon 13907 on demons (EV-0277). A training dummy is none of them.
      if (!worksOnTarget(this.cond, p.fx.b)) return;
      if (p.icd && (this.procIcd[i] || 0) > this.t) return;
      const sp = DB.spells[p.fx.b];
      if (extra && sp && sp.fx.some((e) => e.t === 'E_ADD_EXTRA_ATTACKS')) return;
      const speed = (hand === 'oh' && this.c.oh ? this.c.oh : this.c.mh).speed;
      const chance = p.chance || (p.ppm * speed) / 60 / (whiteSwing && !p.weapon ? this.whiteSwingProcCut() : 1);
      if (this.rng() >= chance) return;
      if (p.icd) this.procIcd[i] = this.t + p.icd;
      const label = p.hand === 'any' ? p.name : `${p.name} (${p.hand.toUpperCase()})`;
      // A strike that deals no damage rolls the special hit table, no crit; its debuff lands where that does (a block
      // lands) (wowsims dd2ddf5 attachDebuffStrike: 12.2% of Lacerations miss or are avoided, EV-0145).
      if (p.debuffStrike) {
        const outcome = this.rollYellow(hand, target);
        if (!this.landed(outcome)) { this.record(`proc${i}`, label, 0, outcome, target.i, p.icon); return; }
      }
      this.applyEffect(p.fx, `proc${i}`, label, p.icon);
      if (chain && p.strike && target && !target.dead) this.rollProcs('mh', false, target, false, false, true);
    });
    // Touch of the Grave (Undead): a shadow drain of 4% of maximum health (1260198).
    const tog = this.racial.touchOfTheGrave;
    if (tog && (this.procIcd.tog || 0) <= this.t && this.rng() < tog.chance) {
      this.procIcd.tog = this.t + tog.icd;
      this.record('touchOfTheGrave', 'Touch of the Grave', tog.healthPct * this.c.health, 'hit', target.i);
    }
  }

  // ---- item swap (sim/core/item_swaps.go) ------------------------------------------------------

  swapBlocker() {
    if (!this.baseSheet.swap) return 'No swap set: pick your swap weapons on the Character tab';
    if (this.over) return 'The fight is over';
    if (this.casting) return 'Ability is not ready yet';
    return null;
  }
  pressSwap() {
    const reason = this.swapBlocker();
    if (reason) return { ok: false, reason };
    this.swapWeapons();
    return { ok: true };
  }

  // Off the global cooldown but it starts one, and the swings start over; before the pull it costs neither. The stats
  // and weapons change at once, the buffs of what you took off end with it, and a use effect you put on is locked for
  // 30 seconds (or what is left of its own cooldown). A swap before the pull is made prepullAt seconds before it (an
  // APL's doAtValue; yours by hand counts as 30 seconds before, as the Enhancement APL swaps, wowsims f4b05de), so its
  // lockout runs from then. The fight's sheet changes by the difference between the two
  // gear sheets, over what the class added to it; state.sheet is never touched.
  swapWeapons(prepullAt = -SWAP_LOCKOUT) {
    const main = this.baseSheet;
    const set = main.swap.sheet;
    const [from, to] = this.swapped ? [set, main] : [main, set];
    this.pullSheet ||= this.c;
    const keep = new Set(to.procs.map((p, i) => p.key ?? i));
    from.procs.forEach((p, i) => {
      const k = p.key ?? i;
      if (keep.has(k)) return;
      this.dropAura(`proc${k}`);
      this.dropAura(`proc${k}:stack`);
    });
    const [before, after] = [from.uses.weapon, to.uses.weapon];
    if ((before && before.id) !== (after && after.id)) {
      if (before) {
        this.dropAura('weapon');
        this.dropAura('weapon:stack');
        this.swapCds[before.id] = this.cds.weapon || 0;
      }
      const lockFrom = this.started ? this.t : this.t + Math.min(0, prepullAt);
      this.cds.weapon = after ? Math.max(this.swapCds[after.id] || 0, lockFrom + SWAP_LOCKOUT) : 0;
    }
    const delta = {};
    for (const [k, v] of Object.entries(to)) if (typeof v === 'number' && v !== from[k]) delta[k] = v - (from[k] || 0);
    const c = this.c = { ...this.c };
    for (const [k, v] of Object.entries(delta)) c[k] = (c[k] || 0) + v;
    c.schoolPower = Object.fromEntries(Object.entries(c.schoolPower || {}).map(([k, v]) => [k, v + (to.schoolPower[k] || 0) - (from.schoolPower[k] || 0)]));
    for (const k of ['ranged', 'shield', 'procs', 'uses', 'itemIds', 'sets', 'poisons', 'bsT2']) c[k] = to[k];
    this.swapped = !this.swapped;
    // Before the pull the current health and mana move with their maximum, both ways (the player tops up before the
    // pull); from the pull on a change in the maximum only caps the current amount (wowsims R-0060, sim/core/unit.go
    // followMaxResource, wowsims efeeb61 / 90c41ce).
    const hasMana = typeof this.maxMana === 'number';
    const [health0, maxHealth0] = [this.health, this.maxHealth];
    const [mana0, maxMana0] = hasMana ? [this.mana, this.maxMana] : [0, 0];
    this.maxHealth += delta.health || 0;
    this.equipWeapons(to);
    this.onItemSwap(delta, to, from);
    this.health = Math.min(this.maxHealth, this.started ? health0 : Math.max(0, health0 + this.maxHealth - maxHealth0));
    if (hasMana && !this.started) this.mana = mana0 + this.maxMana - maxMana0;
    if (this.started) {
      this.resetSwings();
      this.gcdEnd = Math.max(this.gcdEnd, this.t + GCD);
    }
    if (this.swapped) this.setAura('itemSwap', Infinity, 0, { name: `Swapped to ${to.mh.name}`, icon: to.mh.icon });
    else this.dropAura('itemSwap');
    this.stats.casts.push({ t: this.t, id: 'swapWeapons' });
    this.emit({ type: 'cast', id: 'swapWeapons' });
    this.emit({ type: 'itemSwap', swapped: this.swapped });
  }

  // The weapons in your hands after a swap, and their attack tables.
  equipWeapons(to) {
    this.c.mh = to.mh;
    this.c.oh = this.dualWields ? to.oh : null;
    this.dual = this.dualWields && !!to.oh;
    this.tables = { mh: attackTable(to.mh.skill || 0), oh: attackTable(to.oh ? to.oh.skill || 0 : 0) };
  }
  get dualWields() { return true; }        // a caster, a paladin, a shaman or a form has one weapon's swings at most
  onItemSwap() {}                          // what the class worked out from the sheet at the start: (differences, new gear sheet, old one)
  // The swing timers start over at the new weapon's speed (attack.go StopMeleeUntil).
  resetSwings() {
    if (Number.isFinite(this.mhNext)) this.mhNext = this.t + this.c.mh.speed / this.hasteMult();
    if (this.dual) this.ohNext = this.t + this.c.oh.speed / this.hasteMult();
  }

  useItem(id) {
    const use = this.c.uses[this.A[id].item];
    if (use.cd) this.cds[id] = this.t + use.cd;
    if (use.cat && use.ccd) this.catCds[use.cat] = this.t + use.ccd;
    this.used[id] = true;
    // One potion a fight, whichever of the three picks.
    if (use.oncePerFight) for (const k of POTION_ACTIONS) this.used[k] = true;
    // A consumable's spell (wowsims registers them from their rows, consumable_potion.go) may restart the swing timer.
    if (use.consumable) this.instantRestartsSwing(use.fx.b);
    this.applyEffect(use.fx, id, use.name, use.icon);
    if (use.consumable) this.consumableEffect(use, id);
  }

  // What a consumable's spell does beside applyEffect's stats, damage and flat mana or energy: spell damage and healing
  // for its duration (Spellblasting and Mender's Potions), armor (Greater Stoneshield), health at once (healing potions,
  // healthstones) and a share of your mana (Restored Mana Potion). A shield against one school is not simulated.
  consumableEffect(use, key) {
    const sp = DB.spells[use.fx.b];
    if (!sp) return;
    const stats = {};
    for (const e of sp.fx || []) {
      if (e.t === 'E_HEAL') this.selfHeal(e.bp * (1 + (this.rng() - 0.5) * (e.v || 0)));
      else if (e.t === 'E_HEAL_PCT') this.selfHeal(this.maxHealth * e.bp / 100);
      else if (e.t === 'E_ENERGIZE_PCT' && this.maxMana) this.energize(0, this.maxMana * e.bp / 100, use.name);
      else if (e.a === 'A_MOD_DAMAGE_DONE' && (e.m || 0) & 126) stats.spellPower = e.bp;
      else if (e.a === 'A_MOD_HEALING_DONE') stats.healing = e.bp;
      else if (e.a === 'A_MOD_ARMOR_NO_MODS' && e.bp > 0) stats.potionArmor = e.bp;
    }
    if (Object.keys(stats).length && sp.d > 0) this.setAura(key, sp.d / 1000, 0, { stats, name: use.name, icon: use.icon });
  }

  // ---- attacks -----------------------------------------------------------------------------

  weapon(hand) { return hand === 'mh' ? this.c.mh : this.c.oh; }
  dualWieldMiss() { return this.dual; }

  weaponDamage(hand, normalized, bonusAp = 0) {
    const w = this.weapon(hand);
    const base = w.min + this.rng() * (w.max - w.min) + (w.flat || 0);
    return base + ((this.ap() + bonusAp) / 14) * (normalized ? w.norm : w.speed);
  }

  hitPct(hand) {
    const tmp = this.tempStats();
    let hit = this.c.hitPct + tmp.hitRating / RATING.hit + (tmp.hitPct || 0);
    return this.addHitBonus(hand, hit);
  }

  // A target in the middle of its own cast or channel, or stunned, dodges, parries and blocks nothing (wowsims d9e6ce9 /
  // a6e979a, sim/core/unit.go avoidsNothing, EV-0358). The world's encounters mark it (world/encounter.js markAvoidance).
  avoidsNothing(target) { return !!target && (!!target.casting || !!target.stunned); }
  dodgeChance(hand, target) { return this.avoidsNothing(target) ? 0 : Math.max(0, this.tables[hand].dodge - this.c.expertisePct / 100); }

  // Parry and block only happen when you stand in front of the target (sim/core/spell_outcome.go).
  parryChance(hand, target) { return this.geo.inFront[target.i] && !this.avoidsNothing(target) ? Math.max(0, this.tables[hand].parry - this.c.expertisePct / 100) : 0; }
  blockChance(hand, target) { return this.geo.inFront[target.i] && !this.avoidsNothing(target) ? this.tables[hand].block : 0; }

  // White swing outcome: one roll over miss, dodge, parry, glance, block, crit, hit.
  rollWhite(hand, target) {
    const tb = this.tables[hand];
    let miss = tb.miss - this.hitPct(hand) / 100;
    // Dual wielding adds 19% miss to every white swing. In Forever a queued Heroic Strike / Cleave does not
    // remove it from the off hand (that is Classic); wowsims' queue aura never sets DisableDWMissPenalty.
    if (this.dualWieldMiss()) miss += DUAL_WIELD_MISS;
    miss = Math.max(0, miss);
    const r = this.rng();
    let acc = miss;
    if (r < acc) return 'miss';
    acc += this.dodgeChance(hand, target);
    if (r < acc) return 'dodge';
    acc += this.parryChance(hand, target);
    if (r < acc) return 'parry';
    acc += tb.glance;
    if (r < acc) return 'glance';
    acc += this.blockChance(hand, target);
    if (r < acc) return 'block';
    acc += Math.max(0, this.critPctOn(target) / 100 - tb.critSuppression);
    if (r < acc) return 'crit';
    return 'hit';
  }

  // Special attack outcome: miss, dodge, parry and block on one roll, then a separate crit roll.
  // unavoidable: it cannot be dodged, parried or blocked (Counterattack); only the miss and the crit roll.
  rollYellow(hand, target, bonusCrit = 0, unavoidable = false) {
    const tb = this.tables[hand];
    const r = this.rng();
    let acc = Math.max(0, tb.miss - this.hitPct(hand) / 100);
    if (r < acc) return 'miss';
    if (unavoidable) {
      const crit = Math.max(0, (this.critPctOn(target) + bonusCrit) / 100 - tb.critSuppression);
      return this.rng() < crit ? 'crit' : 'hit';
    }
    acc += this.dodgeChance(hand, target);
    if (r < acc) return 'dodge';
    acc += this.parryChance(hand, target);
    if (r < acc) return 'parry';
    acc += this.blockChance(hand, target);
    if (r < acc) return 'block';
    const crit = Math.max(0, (this.critPctOn(target) + bonusCrit) / 100 - tb.critSuppression);
    return this.rng() < crit ? 'crit' : 'hit';
  }

  landed(outcome) { return outcome !== 'miss' && outcome !== 'dodge' && outcome !== 'parry'; }

  // ---- a bow, crossbow, gun or thrown weapon's shot (data/ranged-shots.js) ------------------------------------
  // Why the shot cannot go: not the weapon for it, too close or too far, facing away, or moving with a cast.
  rangedBlocker(id) {
    const ab = this.A[id];
    const w = this.c.ranged;
    if (!w || w.kind !== ab.ranged) return `Requires a ${ab.ranged === 'thrown' ? 'thrown weapon' : ab.ranged}`;
    const d = this.geo.dist[this.primary];
    if (d < ab.minRange) return 'Target is too close';
    if (d > ab.range) return 'Out of range';
    if (!this.geo.facing) return 'You are facing the wrong way!';
    if (ab.castTime && this.geo.moving) return "Can't do that while moving";
    return null;
  }
  // A shot is taken: the ranged weapon's timer (its speed) holds every shot.
  startRangedTimer() {
    for (const [id, ab] of Object.entries(this.A)) if (ab.ranged) this.cds[id] = this.t + this.c.ranged.speed;
  }
  // The shot: a ranged attack's miss, dodge and block (never a parry) on one roll, then a crit roll; the weapon's
  // damage with ranged attack power (14 a point of damage per second).
  rangedShot(id) {
    const ab = this.A[id];
    const w = this.c.ranged;
    const target = this.target;
    if (!w || !target || target.dead) return;
    const tb = this.tables.mh;
    const r = this.rng();
    let acc = Math.max(0, tb.miss - this.hitPct('mh') / 100);
    let outcome = 'hit';
    if (r < acc) outcome = 'miss';
    else if (r < (acc += this.dodgeChance('mh', target))) outcome = 'dodge';
    else if (r < (acc += this.blockChance('mh', target))) outcome = 'block';
    else if (this.rng() < Math.max(0, this.critPctOn(target) / 100 - tb.critSuppression)) outcome = 'crit';
    const raw = w.min + this.rng() * (w.max - w.min) + ((this.c.rap || 0) / 14) * w.speed;
    this.deal(id, ab.name, raw, outcome, target, { yellow: true });
  }

  record(key, name, amount, outcome, target = 0, icon = null) {
    if (amount > 0 && this.hasExternals) amount *= this.externalMult('dmgDone'); // Power Infusion from another player
    const m = this.meter[key] || (this.meter[key] = { name, icon, damage: 0, count: 0, crits: 0, misses: 0, dodges: 0, parries: 0, glances: 0 });
    m.damage += amount;
    m.count++;
    if (outcome === 'crit') m.crits++;
    if (outcome === 'miss') m.misses++;
    if (outcome === 'dodge') m.dodges++;
    if (outcome === 'parry') { m.parries++; this.review.parried++; }
    if (outcome === 'glance') m.glances++;
    if (outcome === 'block') m.blocks = (m.blocks || 0) + 1;
    if (amount > 0) {
      if (outcome === 'crit') { m.critDamage = (m.critDamage || 0) + amount; } else { m.hitDamage = (m.hitDamage || 0) + amount; m.hits = (m.hits || 0) + 1; }
    }
    const b = Math.floor(this.t);
    this.stats.dmgBuckets[b] = (this.stats.dmgBuckets[b] || 0) + amount;
    if (this.stats.execStart == null && this.started && this.executePhase()) this.stats.execStart = this.t;
    this.total += amount;
    this.emit({ type: 'damage', key, name, amount: Math.round(amount), outcome, target });
    if (this.landed(outcome)) this.addThreat(key, name, target, this.threatOf(key, amount));
    // The target parried you: parry haste brings its next swing at you closer.
    if (outcome === 'parry' && this.o.tank && this.hasAggro(target)) {
      const speed = this.bossSpeed(target);
      const left = this.bossAt[target] - this.t;
      if (left > speed * 0.2) this.bossAt[target] -= Math.min(speed * 0.4, left - speed * 0.2);
    }
    if (amount > 0 && (this.endMode === 'health' || (this.targets[target] && this.targets[target].add))) this.woundTarget(target, amount);
  }

  // Health-pool fights: a dummy dies at `health` damage; your target moves on to a living one, and the fight
  // is over when they are all dead.
  woundTarget(i, amount) {
    const t = this.targets[i];
    if (!t || t.dead) return;
    const max = t.add ? t.maxHealth : this.o.health;
    t.taken += amount;
    if (t.taken < max) return;
    t.taken = max;
    t.dead = true;
    this.emit({ type: 'targetDied', i });
    // Over when the fight's own targets are dead (an add dying is not the end); your target moves on.
    if (this.endMode === 'health' && !this.mainTargets().some((x) => !x.dead)) { this.end(); return; }
    const alive = this.targets.find((x) => !x.dead);
    if (!alive) return;
    if (i === this.primary) this.setPrimary(alive.i);
  }

  // Applies multipliers and records a physical hit on a target. A block is a hit that cannot crit; the
  // dummy has no block value, so it takes off no damage.
  deal(key, name, raw, outcome, target, { yellow = false, hand = 'mh' } = {}) {
    if (!this.landed(outcome)) { this.record(key, name, 0, outcome, target.i); return 0; }
    let dmg = raw + this.physDmgBonus(target);
    dmg *= this.damageMult() * this.armorMult(target);
    if (hand === 'oh') dmg *= 0.5 * this.offhandMult();
    if (outcome === 'glance') {
      const tb = this.tables[hand];
      dmg *= tb.glanceMin + this.rng() * (tb.glanceMax - tb.glanceMin);
    }
    if (outcome === 'crit') dmg *= this.critMultiplier(yellow);
    const r = this.racialActive();
    if (yellow && r && r.damagePct && r.abilities.includes(key)) dmg *= 1 + r.damagePct / 100;
    this.record(key, name, dmg, outcome, target.i);
    if (dmg > 0) this.afterDeal(key, dmg / this.armorMult(target), target);
    return dmg;
  }

  // Procs every melee result can trigger: the class's rules around the item and enchant procs. In Cat, Bear or Dire Bear
  // Form only the paw's white swings (an extra attack's too) cast weapon procs: a form special, a Windfury Totem strike
  // and a weapon proc's own strike cast none, while equip procs still hear them (wowsims 5e332bb, #1640, R-0064:
  // aura_helpers.go canProcFrom on FeralCombatEnabled; the game's behaviour, reported as a bug).
  afterMelee(outcome, target, ctx = {}) {
    const { hand = 'mh', extra = false } = ctx;
    const noWeaponProcs = !!ctx.noWeaponProcs || (this.pawSwings && !ctx.white);
    this.beforeProcs(outcome, target, ctx);
    if (this.landed(outcome)) this.rollProcs(hand, extra, target, noWeaponProcs, !!ctx.white && hand === 'mh' && !ctx.windfury && !this.pawSwings, false, !!ctx.white && !ctx.windfury);
    // Judgement of Wisdom on the target (a raid debuff): half your melee hits restore mana.
    if (this.c.jow && this.landed(outcome) && this.rng() < 0.5) this.energize(0, this.c.jow, 'Judgement of Wisdom');
    this.afterProcs(outcome, target, ctx);
  }

  swing(hand) {
    // No target (Escape): no swings until you take one again.
    if (this.targetless) {
      if (hand === 'mh') this.mhNext = this.t + 0.1; else this.ohNext = this.t + 0.1;
      return;
    }
    // Out of range or facing away: the swing waits and goes off as soon as you are back.
    if (!this.canMelee()) {
      if (hand === 'mh') this.mhNext = this.t + 0.1; else this.ohNext = this.t + 0.1;
      this.review.outOfRange += hand === 'mh' ? 0.1 : 0;
      return;
    }
    if (hand === 'mh') { this.lastMhSwing = this.t; this.mainHandAttack({}); } else {
      this.whiteSwing('oh', 0);
      this.ohNext = this.t + this.c.oh.speed / this.hasteMult();
    }
  }

  // A main-hand attack: the timed swing or an extra attack. A queued "next melee" ability (the class's) replaces it.
  mainHandAttack({ extra = false, bonusAp = 0, source = '' }) {
    if (this.replaceSwing(extra)) {
      this.mhNext = this.t + this.c.mh.speed / this.hasteMult();
      return;
    }
    this.whiteSwing('mh', bonusAp, extra, source);
    this.mhNext = this.t + this.c.mh.speed / this.hasteMult();
  }

  // bonusAp: attack power the swing alone adds.
  whiteSwing(hand, bonusAp, extra = false, source = '') {
    const target = this.target;
    const outcome = this.rollWhite(hand, target);
    const key = bonusAp ? 'windfury' : extra ? 'extra' : hand;
    const name = bonusAp ? 'Windfury Attack' : extra ? `Extra attack (${source})` : hand === 'mh' ? 'Main Hand' : 'Off Hand';
    const raw = this.landed(outcome) ? this.weaponDamage(hand, false, bonusAp) : 0;
    const via = this.via;
    if (bonusAp) this.via = 'wf';
    else if (extra) this.via = via || 'extra';
    this.deal(key, name, raw, outcome, target, { hand });
    if (this.landed(outcome)) this.onWhiteHit(hand, outcome);
    this.afterMelee(outcome, target, { white: true, hand, extra: extra || !!bonusAp, windfury: !!bonusAp, source });
    if (hand === 'mh') this.onSwing(outcome, target);
    this.via = via;
    if (hand === 'mh' && this.landed(outcome)) this.maybeWindfury();
    return outcome;
  }

  // Windfury Totem (a shaman in the raid), as wowsims 8f415b4 (WINDFURY in data/buffs.js): a landed main-hand auto or
  // main-hand melee ability rolls it, each target's hit of one that cleaves on its own; Windfury Weapon's hits and hits made
  // with the shield never do (wowsims 36c70c7/caf7578, drivers.go NewWindfuryTotemProcTrigger, EV-0008). Since hotfix push 114060
  // (wowsims 91aeeee, core/buffs/drivers.go newWindfuryTotemStrike) the proc casts one main-hand strike, 10610, in the
  // instant of the hit that fired it: no extra swing, no attack power aura with charges, no swing timer reset.
  windfuryTotemAp() { return this.c.windfuryAp || 0; }
  maybeWindfury() {
    const ap = this.windfuryTotemAp();
    if (!ap) return;
    if ((this.wfReady || 0) > this.t || this.rng() >= WINDFURY.chance) return;
    this.wfReady = this.t + WINDFURY.icd;
    this.wfAp = ap;
    this.emit({ type: 'windfuryProc' });
    this.windfuryAttack();
  }
  // The strike: the main hand's weapon damage with the raid aura's attack power (10612's dummy, 246) added, on the
  // special table (miss, dodge, parry, crit; no glancing blow). Not a proc (10610 Attributes[3] Not a Proc), so it
  // sets off weapon and item procs like an ability's hit; it requires a main hand but lands inside the 100 ms cooldown
  // it has just started, so it never rolls the totem again. A landed strike gives rage as a main-hand swing does
  // (SpellFlagCountsAsSwing). Item extra attacks (Hand of Justice, Thrash Blade), Hack and Slash and Weaponmaster roll off
  // it like any hit, and a paladin's swing seals hear it as a swing (wowsims 0e8c4a7); Maelstrom Weapon never does. It
  // counts as a main-hand swing for the talents that hear melee swings (wowsims e99451f, EV-0136): Unbridled Wrath,
  // Reckless Swings and Flurry's charges, Quick Strikes, Reckoning's stored attacks (spent, none swung); not Unsealed Wrath.
  windfuryAttack() {
    const target = this.target;
    if (!target || target.dead) return;
    const outcome = this.rollYellow('mh', target);
    const via = this.via;
    this.via = 'wf';
    this.deal('windfury', 'Windfury Totem (Attack)', this.landed(outcome) ? this.weaponDamage('mh', false, this.wfAp) : 0, outcome, target, { yellow: true });
    if (this.landed(outcome)) this.onWindfuryHit(outcome, target);
    this.afterMelee(outcome, target, { hand: 'mh', yellow: true, windfury: true, id: 'windfury' });
    this.via = via;
    return outcome;
  }

  // A chain from the primary target: each jump to the nearest target not yet hit within `reach` yards of the last one
  // (the world's target-to-target distances; without them, the difference of their distances from you).
  chain(count, reach, from = this.target) {
    const g = this.geo;
    const apart = (a, b) => (g.between ? g.between[a][b] : Math.abs(g.dist[a] - g.dist[b]));
    const hit = [from];
    while (hit.length < count) {
      const last = hit[hit.length - 1].i;
      const next = this.targets.filter((t) => !t.dead && !hit.includes(t) && apart(last, t.i) <= reach)
        .sort((a, b) => apart(last, a.i) - apart(last, b.i))[0];
      if (!next) break;
      hit.push(next);
    }
    return hit;
  }

  // Targets other than the primary that a cleaving attack reaches, nearest first.
  others(range) {
    return this.targets.filter((t) => t.i !== this.primary && !t.dead && this.geo.dist[t.i] <= range)
      .sort((a, b) => this.geo.dist[a.i] - this.geo.dist[b.i]);
  }

  // A yellow main-hand strike on the primary target. Returns the outcome. withShield: a hit made with the shield
  // (Shield Slam, Shield Bash), which never rolls Windfury Totem (wowsims 36c70c7/caf7578, Spell.StrikesWithShield, EV-0008).
  strike(id, name, raw, { bonusCrit = 0, refund = 0, noWeaponProcs = false, withShield = false } = {}) {
    const target = this.target;
    const outcome = this.rollYellow('mh', target, bonusCrit);
    this.deal(id, name, this.landed(outcome) ? raw() : 0, outcome, target, { yellow: true });
    this.afterMelee(outcome, target, { noWeaponProcs });
    if (!this.landed(outcome) && refund) this.gain(refund * REFUND_ON_MISS, 'refund');
    if (this.landed(outcome) && !withShield) this.maybeWindfury();
    return outcome;
  }
}
