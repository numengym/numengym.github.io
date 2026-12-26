// The other twelve bosses of Hyjal Summit: what their fights need beyond Bandalar's (world/bandalar.js) and the classic
// bosses' (BruteEncounter). Which boss does what, when and how hard is data: world/hyjal-bosses.js, where the numbers'
// sources are. This file runs it:
//   phases: a boss that changes form, or hands over to another one, by the clock or at a share of its health;
//   mates: other bosses fought with the first, one health pool for them all (the Council of Thorns);
//   pack: adds that sleep out of reach until called; companions: models that are part of the scene but no target;
//   and, over the classic mechanics (cleave, patch, stomp, nova, fear) and Bandalar's roots and marks:
//     strike     a hit on the tank or on some raiders, with a dot, a pool on the ground or a burst when it ends
//     train      a channel that hits the whole raid tick after tick
//     pulse      damage to the whole raid (or whoever is near him) that never stops
//     summon     wakes adds of the pack
//     interrupt  a cast to kick; a raider does if you do not
//     tornado    whirlwinds drifting over the floor
//     shield     absorbs damage before his health does
//
// A mechanic's timing: first and every (seconds of the landing, from the pull; from the phase's start with `phase`), or
// times (each landing as logged, then every `every`), or at (shares of the boss's health). who: which of the bosses casts
// it (0 the first; an add's target number too): each has its own cast.
import { BruteEncounter } from './encounter.js';
import { BandalarEncounter } from './bandalar.js';
import { hyjalAdds } from './hyjal-bosses.js';
import { addFunnel, addMushroom, animateBody, makeBody, prepareForms, showForm } from './hyjal-bodies.js';

const RAID_SIZE = 20;
const FAR = -300;                 // where whoever is not in the fight stands: out of everyone's reach
const EDGE = 27;                  // where adds come in from, yards from the middle
const ROOTED = 0.5;               // how long a stunned boss's next swing is held off, seconds, renewed every frame
// What a fight in 'never ends' mode does with a phase that waits for the boss's health: it moves on after this long.
const UNTIMED_PHASE = 45;
// The kinds of this file's that the encounter list's (world/encounter.js) begin says nothing about.
const OWN_KINDS = new Set(['strike', 'train', 'summon', 'tornado', 'shield', 'gust', 'enrage', 'cast']);
// Your abilities that interrupt a cast (the damage event each gives).
const INTERRUPTS = new Set(['kick', 'pummel', 'shieldBash', 'earthShock', 'counterspell', 'feralCharge']);

// Their bodies for the arena (Arena.setScene): { boss, others, props }. props: { name: model } of the companions.
export function makeHyjalScene(def, makeBrute) {
  const boss = makeBody(def.body, makeBrute);
  prepareForms(boss, [...new Set((def.phases || []).map((p) => p.form).filter(Boolean))]);
  const mates = (def.mates || []).length;
  const others = hyjalAdds(def).map((g, i) => {
    const m = makeBody(g.body, makeBrute);
    if (i >= mates) { m.visible = false; m.position.set(0, 0, FAR); }
    return m;
  });
  const props = Object.fromEntries((def.companions || []).map((c) => [c.key, makeBody(c.body, makeBrute)]));
  return { boss, others, props };
}
export { animateBody };

export class HyjalEncounter extends BandalarEncounter {
  // opts: Bandalar's, and onPhase(): the boss's name or looks changed.
  constructor(fight, arena, onMessage, onAlert, def, opts = {}) {
    super(fight, arena, onMessage, onAlert, def, opts);
    this.onPhase = opts.onPhase || (() => {});
    this.health = fight.endMode === 'health';
    this.dots = [];      // on you and the raiders
    this.trains = [];    // channels still ticking
    this.calls = [];     // adds on their way: { group, n, at }
    this.span = {};      // how long the wait for each mechanic is, for the timers
    this.done = {};      // how many of its times or health marks each has used
    this.shield = null;  // { left, until, key }
    this.lastTaken = fight.targets.map(() => 0);
    this.pool = 0;
    this.phaseAt = 0;
    this.radius0 = arena.dummies[0].userData.radius;
    for (const [key, m] of Object.entries(this.mech)) { m.cast ??= 0; this.next[key] = m.phase ? Infinity : this.firstOf(m); this.span[key] = this.next[key]; }
    this.phases = def.phases || [];
    this.phase = this.phases[0] || null;
    if (this.phase) this.enter(0, 0);
    this.placeMates(0, true);
    this.placeCompanions(0);
    for (const s of this.slots) if (s.g.start) this.wake(s, { x: s.g.start[s.k][0], z: s.g.start[s.k][1] });
  }

  // The mates share his health; the pack sleeps. Called by the constructor above ours.
  setupAdds(scale) {
    const { targets, o, endMode } = this.f;
    const { mates = [] } = this.def;
    this.full = endMode === 'health' ? o.health : this.def.health;
    this.mates = mates.map((g, k) => ({ i: k + 1, g }));
    for (const { i } of this.mates) if (targets[i]) Object.assign(targets[i], { add: true, maxHealth: this.full, dead: false, taken: 0 });
    this.slots = [];
    let i = 1 + mates.length;
    for (const g of this.def.pack || []) for (let k = 0; k < g.slots; k++, i++) {
      if (!targets[i]) continue;
      Object.assign(targets[i], { add: true, maxHealth: Math.round(g.health * scale), dead: true, taken: 0 });
      this.slots.push({ i, g, k, state: 'asleep' });
    }
  }

  // ---- timing ------------------------------------------------------------------------------------------------------

  // Each boss's own cast, read and written through this.casting by the classes above for whoever's turn it is (who).
  get casting() { return (this.casts && this.casts[this.who || 0]) || null; }
  set casting(c) { (this.casts ||= [])[this.who || 0] = c; }

  // When a mechanic first lands after the pull or the start of its phase (first may differ by phase: { key: sec }).
  firstOf(m) {
    if (m.times) return m.times[0];
    if (m.at) return Infinity;
    return m.first != null && typeof m.first === 'object' ? m.first[this.phase.key] ?? Infinity : m.first ?? Infinity;
  }
  // After a landing at `end`: its next logged time, or `every` seconds later, or never.
  schedule(key, m, end) {
    this.done[key] = (this.done[key] || 0) + (m.times ? 1 : 0);
    const base = m.phase ? this.phaseAt : 0;
    const listed = m.times && m.times[this.done[key]] != null ? Math.max(end + m.cast, base + m.times[this.done[key]]) : null;
    const every = m.every != null && typeof m.every === 'object' ? m.every[this.phase.key] : m.every;
    this.next[key] = listed ?? (every ? end + every : Infinity);
    this.span[key] = this.next[key] - end;
  }
  active(m) { return !m.phase || !!(this.phase && [].concat(m.phase).includes(this.phase.key)); }

  update() {
    const f = this.f;
    this.who = 0;
    if (!f.started || f.over) { if (f.over) this.a.root(0); return; }
    const t = f.t;
    const dt = Math.max(0, t - (this.lastT ?? t));
    this.lastT = t;
    this.upkeep(t);
    this.healTank(dt);
    this.sharePool();
    if (f.over) return;
    this.updatePhase(t);
    for (const [key, m] of Object.entries(this.mech)) {
      if (!this.active(m)) continue;
      if (m.kind === 'pulse') { this.pulse(key, m, t); continue; }
      // At a share of his health.
      if (m.at && !this.pending(key, m)) {
        const mark = m.at[this.done[key] || 0];
        if (mark != null && f.healthPct(0) <= mark && this.next[key] === Infinity) { this.next[key] = t + m.cast; this.span[key] = m.cast; }
      }
      this.who = m.who || 0;
      if (t >= this.next[key] - m.cast && !this.casting && !f.targets[this.who].dead && !(this.phase && this.phase.stunned && !this.who && m.kind !== 'summon')) this.begin(key, m);
    }
    for (this.who = 0; this.who < this.casts.length; this.who++) {
      // An add that dies mid-cast is done with it.
      if (this.who && f.targets[this.who].dead) this.casting = null;
      this.kick(t);
      this.resolve(t);
    }
    this.who = 0;
    this.moveZones(dt);
    this.burn(t);
    if (this.rootsOff && t >= this.rootsOff) { this.rootsOff = 0; this.a.root(0); f.dropAura(this.rootKey); }
    this.updateMarks(t);
    this.updateDots(t);
    this.updateTrains(t);
    for (const c of this.calls.filter((x) => t >= x.at)) this.arrive(c);
    this.calls = this.calls.filter((x) => t < x.at);
    this.updateAdds(t, dt);
    this.placeMates(dt);
    this.placeCompanions(t);
    if (this.phase && this.phase.stunned) this.holdSwing(t);
  }

  // The two bosses whose blows one tank cannot take alone (def.tankHealing, health a second): in the raid another tank
  // takes turns; here whoever holds him gets that much more healing.
  healTank(dt) {
    const who = this.def.tankHealing ? this.tankOf(0) : null;
    const f = who === 'me' ? this.f : who && who.f;
    if (f && !f.dead) f.heal(f.maxHealth * this.def.tankHealing * dt);
  }

  pending(key, m = this.mech[key]) { const c = this.casts && this.casts[m.who || 0]; return !!c && c.key === key; }

  // ---- health and phases ----------------------------------------------------------------------------------------------

  // Fought to the death, everything dealt to him and his mates comes off one pool: more of it while he is weak
  // (phase.takes), none while a shield holds. By the clock the mates' health falls with his.
  sharePool() {
    const { targets } = this.f;
    if (!this.health) {
      for (const { i } of this.mates) if (!targets[i].dead) targets[i].taken = (1 - Math.max(0.01, this.f.healthPct(0))) * this.full;
      return;
    }
    let dealt = 0;
    for (const i of [0, ...this.mates.map((m) => m.i)]) {
      const own = targets[i].taken - this.lastTaken[i];
      dealt += i === 0 ? own * ((this.phase && this.phase.takes) ?? 1) : own;
    }
    if (this.shield) {
      const soaked = Math.min(this.shield.left, dealt);
      this.shield.left -= soaked;
      dealt -= soaked;
      if (this.shield.left <= 0 || this.f.t >= this.shield.until) this.shield = null;
    }
    this.pool = Math.max(0, this.pool + dealt);
    for (const i of [0, ...this.mates.map((m) => m.i)]) { targets[i].taken = this.pool; this.lastTaken[i] = this.pool; }
    if (this.pool >= this.full) { for (const { i } of this.mates) this.f.woundTarget(i, 0); this.f.woundTarget(0, 0); }
  }

  updatePhase(t) {
    const p = this.phase;
    if (!p) return;
    const f = this.f;
    const lasted = t - this.phaseAt;
    const over = p.lasts ? lasted >= p.lasts
      : p.clears ? !this.slots.some((s) => s.g.key === p.clears && s.state === 'awake')
        : p.until != null && (f.endMode === 'never' ? lasted >= UNTIMED_PHASE : f.healthPct(0) <= p.until);
    if (!over) return;
    const k = p.next ? this.phases.findIndex((x) => x.key === p.next) : this.phases.indexOf(p) + 1;
    if (this.phases[k]) this.enter(k, t);
  }

  // Into phase k: its form, its blows, its mechanics' clocks from now, and everything left of the last one's stops.
  enter(k, t) {
    const p = this.phases[k];
    const f = this.f;
    const boss = this.a.dummies[0];
    this.phase = p;
    this.phaseAt = t;
    this.who = 0;
    const c = this.casting;
    if (c && !(this.mech[c.key] && this.active(this.mech[c.key]))) this.casting = null;
    for (const [key, m] of Object.entries(this.mech)) {
      if (!m.phase) continue;
      const on = this.active(m);
      // A mechanic of several phases in a row keeps its clock from one to the next.
      if (on && m.keeps && Number.isFinite(this.next[key])) continue;
      if (m.times) this.done[key] = 0;
      this.next[key] = on ? t + this.firstOf(m) : Infinity;
      this.span[key] = this.next[key] - t;
    }
    if (p.form) {
      showForm(boss, p.form);
      // His ground marks to his new size.
      if (boss.userData.marks) boss.userData.marks.scale.setScalar(boss.userData.radius / this.radius0);
      if (t > 0) this.a.fx.ring(boss.position.x, boss.position.z, 0.5, 6, p.color || 0xb8ff8a, 0.8);
    }
    this.setMelee();
    if (t > 0 && p.say) this.say(p.say);
    if (t > 0) this.onPhase();
  }
  // His blows in this phase, harder once he is enraged, on you and on the NPC tank.
  setMelee() {
    const melee = (this.phase && this.phase.melee) || this.def.melee;
    const { tank } = this.bots();
    for (const x of [this.f, tank && tank.f]) if (x && x.bossMelee && melee) Object.assign(x.bossMelee, { min: melee.min * (this.harder || 1), speed: melee.speed });
  }
  // What he is called now, for his frame.
  titleOf(i) { return i === 0 ? (this.phase && this.phase.title) || this.def.frame || this.def.name : null; }

  // He does not swing while he is stunned.
  holdSwing(t) {
    const { tank } = this.bots();
    for (const x of [this.f, tank && tank.f]) if (x && x.bossAt) x.bossAt[0] = Math.max(x.bossAt[0], t + ROOTED);
  }

  // ---- the casts ------------------------------------------------------------------------------------------------------

  begin(key, m) {
    BruteEncounter.prototype.begin.call(this, key, m);
    const c = this.casting;
    if (!c || c.key !== key) return;
    const caster = this.a.dummies[this.who];
    if (m.cast > 0 && caster && caster.userData.anim) caster.userData.anim.cheer = 1;
    if (m.kind === 'interrupt') {
      // A raider kicks it late in the cast, unless you do or nobody is awake.
      c.kickAt = this.rnd() < m.raidKick ? c.start + m.cast * (0.7 + this.rnd() * 0.25) : Infinity;
      this.notify(key, 'cast', `${m.name} - interrupt it!`);
    } else if (OWN_KINDS.has(m.kind) && !m.quiet && (m.cast > 0 || (m.call && !m.tip))) this.notify(key, 'cast', null);
    if (m.spots) this.spots(m, c); // the same circle under other raiders
  }

  // More of a patch's circles, under raiders you do not see: where they stand, or anywhere near him.
  spots(m, c) {
    const others = this.pick(this.raiders(), m.spots).map((b) => ({ x: b.model.position.x, z: b.model.position.z }));
    while (others.length < m.spots) { const a = this.rnd() * Math.PI * 2; const r = 6 + this.rnd() * 14; others.push({ x: Math.sin(a) * r, z: Math.cos(a) * r }); }
    c.spots = others;
    for (const s of others) this.a.groundCircle(s.x, s.z, m.radius, m.cast, 'warn');
  }

  // Interrupted, by a raider in time or by you (onEvent).
  kick(t) {
    const c = this.casting;
    if (c && c.kickAt <= t) this.interrupted(c, false);
  }
  interrupted(c, you) {
    const m = this.mech[c.key];
    this.casting = null;
    this.schedule(c.key, m, this.f.t);
    this.say(you ? `You interrupted ${m.name}` : `${m.name} interrupted`);
  }
  onEvent(ev) {
    if (ev.type !== 'damage' || !INTERRUPTS.has(String(ev.key)) || ev.target > this.mates.length || ['miss', 'dodge', 'parry'].includes(ev.outcome)) return;
    this.who = ev.target;
    const c = this.casting;
    if (c && this.mech[c.key] && this.mech[c.key].kind === 'interrupt') this.interrupted(c, true);
    this.who = 0;
  }

  resolve(t) {
    const c = this.casting;
    if (!c || t < c.end) return;
    if (c.channel) { this.casting = null; return; }
    const m = this.mech[c.key];
    BruteEncounter.prototype.resolve.call(this, t);
    if (m.at) this.done[c.key] = (this.done[c.key] || 0) + 1;
    this.schedule(c.key, m, c.end);
    this.land(c, m, t);
  }

  land(c, m, t) {
    const { key } = c;
    const boss = this.a.dummies[this.who];
    if (m.kind === 'patch' && c.spots) for (const s of c.spots) this.zone(s, m, m);
    if (m.kind === 'nova' && m.knockback) this.a.knockback(m.knockback);
    if (m.kind === 'strike') this.strike(key, m, t);
    if (m.kind === 'gust') { this.a.knockback(m.knockback); this.a.shake(0.4); this.a.fx.ring(boss.position.x, boss.position.z, 1, 30, 0xd8f0ff, 0.7); }
    if (m.kind === 'enrage') { this.harder = m.harder; this.setMelee(); }
    if (m.kind === 'interrupt') { if (m.heal) this.heal(m); if (m.amount) this.hitRaid(m); if (m.stops && this.f.cancelCast) this.f.cancelCast(m.name); }
    if (m.kind === 'train') {
      this.trains.push({ key, m, left: m.ticks, next: t + (m.delay ?? m.tick) });
      if (m.channel) this.casting = { key, name: m.name, start: t, end: t + m.channel, channel: true };
    }
    if (m.kind === 'summon') this.call(m, t);
    if (m.kind === 'shield') { this.shield = { key, left: m.absorb * (this.health ? this.full / this.def.health : 1), until: t + m.duration }; this.a.fx.ring(boss.position.x, boss.position.z, 1, 5, m.color || 0xc8b0ff, 1); }
    if (m.kind === 'tornado') this.tornadoes(m, t);
    // kind 'cast' is a cast bar and nothing else: what comes of it is the next phase.
  }

  // ---- who gets hit ----------------------------------------------------------------------------------------------------
  // A victim is 'me', an NPC (the tank or a raider), or null: somebody of the raid that is not here.

  posOf(who) {
    if (who === 'me') return this.a.playerPos();
    if (who && who.model) return who.model.position;
    const at = this.a.tank || this.a.dummies[0];
    return at.position;
  }
  tankOf(i = 0) {
    const f = this.f;
    if (i === 0 && f.o.tank && f.hasAggro(0) && !f.dead) return 'me';
    const { tank } = this.bots();
    return i === 0 && tank && !tank.dead ? tank : null;
  }
  // `count` of the raid's twenty, at random: you and each NPC as often as anyone (m.you: your own chance, to practise it).
  victims(m) {
    const chance = m.count / RAID_SIZE;
    const f = this.f;
    if (m.on === 'furthest') {
      const far = (p) => Math.hypot(p.x - this.a.dummies[0].position.x, p.z - this.a.dummies[0].position.z);
      const all = [...(f.dead ? [] : ['me']), ...this.raiders()];
      return all.sort((a, b) => far(this.posOf(b)) - far(this.posOf(a))).slice(0, 1);
    }
    return [...(!f.dead && this.rnd() < (m.you ?? chance) ? ['me'] : []), ...this.raiders().filter(() => this.rnd() < chance)];
  }
  hurt(who, amount, m, periodic = false) {
    if (!who) return;
    const f = who === 'me' ? this.f : who.f;
    if (who !== 'me' && who.dead) return;
    // A bleed goes through armor, its first hit as well (the log's Serrated Barb, Rake and Rip; the others it calls
    // bleeds do not, and are not marked as one).
    const bleed = m.bleed && f.armorTakenMult ? 1 / f.armorTakenMult() : 1;
    const took = f.takeDamage(amount * bleed, { school: m.school || 'physical', name: m.name, periodic });
    if (who !== 'me' && took > 0) this.flash(who.id, `-${Math.round(took)}`);
  }
  hitRaid(m, amount = m.amount, periodic = false) {
    const { tank } = this.bots();
    for (const who of ['me', tank, ...this.raiders()]) this.hurt(who, amount, m, periodic);
  }
  // Everyone within `radius` of p but `not`.
  splash(p, radius, amount, m, not = undefined) {
    for (const who of [...(this.f.dead ? [] : ['me']), ...this.raiders()]) {
      const q = this.posOf(who);
      if (who !== not && Math.hypot(q.x - p.x, q.z - p.z) <= radius) this.hurt(who, amount, m);
    }
  }

  strike(key, m, t) {
    const list = m.on === 'tank' ? [this.tankOf(this.who)] : m.on === 'all' ? ['me', this.bots().tank, ...this.raiders()].filter(Boolean) : this.victims(m);
    if (!this.who && !m.quiet) this.a.bossSwing(m.on === 'tank');
    // grows: harder in this phase, up to so many times (stacks), each time or every growsEvery times.
    if (m.grows) this.landed = this.stacked === this.phaseAt ? this.landed + 1 : 1;
    this.stacked = m.grows ? this.phaseAt : this.stacked;
    const amount = (m.amount || 0) * (m.grows ? Math.min(m.grows, Math.ceil(this.landed / (m.growsEvery || 1))) : 1);
    for (const who of list) {
      if (amount) this.hurt(who, amount, m);
      if (m.fear) { if (who === 'me') this.a.fear(m.fear); else who.fearedUntil = who.f.t + m.fear; }
      const p = this.posOf(who);
      if (m.splash) { this.splash(p, m.splash.radius, m.splash.amount, m, who); this.a.fx.ring(p.x, p.z, 0.3, m.splash.radius, m.color || 0xffb040, 0.5); }
      if (m.zone) this.zone(p, m, m.zone);
      if (m.dot) this.addDot(who, key, m, m.dot, t);
      if (who === 'me' && m.on !== 'all') {
        if (m.knockback) this.a.knockback(m.knockback);
        if (!m.quiet) this.notify(key, m.tip ? 'you' : 'hit', m.tip ? `${m.name} on you: ${m.tip}` : `${m.name} hit you`);
      }
    }
  }

  // Damage over time. d: { amount, tick, duration, dispel: [from, to] (a healer takes it off after so long), roots, wash
  // (standing at the edge of the room takes it off), near (yards around its carrier where it also hurts, nearAmount), burst: { radius, amount }
  // and zone when it ends }.
  addDot(who, key, m, d, t) {
    const lasts = d.dispel ? Math.min(d.duration, d.dispel[0] + this.rnd() * (d.dispel[1] - d.dispel[0])) : d.duration;
    // Yours at the edge of the water is up to you; an NPC gets there in its own time.
    const end = t + (d.wash ? (who === 'me' ? d.duration : d.wash[0] + this.rnd() * (d.wash[1] - d.wash[0])) : lasts);
    this.dots = this.dots.filter((x) => !(x.who === who && x.key === key));
    this.dots.push({ who, key, m, d, end, next: t + d.tick });
    if (who !== 'me') return;
    this.f.setAura(key, d.duration, 0, { ...this.info[key] });
    if (d.roots) this.a.root(end - t);
  }
  updateDots(t) {
    for (const x of this.dots) {
      const { who, d, m } = x;
      const p = this.posOf(who);
      while (x.next <= Math.min(t, x.end) + 1e-6) {
        x.next += d.tick;
        if (d.amount) this.hurt(who, d.amount, m, true);
        if (d.near) this.splash(p, d.near, d.nearAmount ?? d.amount, m, who);
      }
      if (d.wash && who === 'me' && Math.hypot(p.x, p.z) >= this.def.waterAt) x.end = Math.min(x.end, t);
      if (t < x.end) continue;
      x.over = true;
      if (who === 'me') { this.f.dropAura(x.key); if (d.roots) this.a.root(0); }
      if (d.burst) { this.a.fx.ring(p.x, p.z, 0.5, d.burst.radius, m.color || 0xc8b0ff, 0.6); this.splash(p, d.burst.radius, d.burst.amount, { ...m, name: d.burst.name || m.name }); if (this.a.shake) this.a.shake(0.15); }
      if (d.zone) this.zone(p, m, d.zone);
    }
    this.dots = this.dots.filter((x) => !x.over);
  }

  // Something left on the ground. z: { radius, duration, tick, amount, name }.
  zone(p, m, z) {
    const t = this.f.t;
    this.patches.push({ x: p.x, z: p.z, radius: z.radius, m: { ...z, name: z.name || m.name, school: z.school || m.school, amount: z.amount ?? m.amount, tick: z.tick ?? 1 },
      end: t + z.duration, nextTick: t + (m.kind === 'patch' ? 0 : 1), effect: this.a.groundCircle(p.x, p.z, z.radius, z.duration, 'fire', z.color ?? m.color ?? null) });
  }
  // Whirlwinds let go in front of him, fanned out, drifting on until they fade.
  tornadoes(m, t) {
    const b = this.a.dummies[this.who];
    for (let k = 0; k < m.count; k++) {
      const a = b.rotation.y + (k - (m.count - 1) / 2) * m.fan;
      const from = { x: b.position.x + Math.sin(a) * 4, z: b.position.z + Math.cos(a) * 4 };
      this.zone(from, m, m);
      const w = this.patches[this.patches.length - 1];
      Object.assign(w, { vx: Math.sin(a) * m.speed, vz: Math.cos(a) * m.speed, whirl: true, nextTick: t + 0.5 });
      if (w.effect && w.effect.mesh) addFunnel(w.effect.mesh, m.radius, m.color);
    }
  }
  moveZones(dt) {
    for (const w of this.patches) {
      if (!w.whirl) continue;
      w.x += w.vx * dt;
      w.z += w.vz * dt;
      // It throws whoever it touches, once a second.
      const p = this.a.playerPos();
      if (w.m.toss && !this.f.dead && this.f.t >= (this.tossed || 0) && Math.hypot(p.x - w.x, p.z - w.z) <= w.radius) {
        this.tossed = this.f.t + 1.5;
        this.a.knockback(w.m.toss);
        this.say(`${w.m.name} threw you: keep out of its way`);
      }
      if (w.effect && w.effect.mesh) w.effect.mesh.position.set(w.x, this.a.groundY(w.x, w.z) + 0.06, w.z);
    }
  }

  updateTrains(t) {
    for (const x of this.trains) while (x.left > 0 && t >= x.next) {
      x.left--;
      x.next += x.m.tick;
      const b = this.a.dummies[x.m.who || 0];
      if (!x.m.on) this.a.fx.ring(b.position.x, b.position.z, 1, 28, x.m.color || 0xffb040, 0.7);
      if (x.m.on === 'zone') { this.spray(x.m); continue; }
      if (x.m.on === 'mushroom') { this.sprout(x.m, t); continue; }
      // count: so many of the raid each time, not all of it.
      if (x.m.count) for (const who of this.victims(x.m)) this.hurt(who, x.m.amount, x.m, true);
      else this.hitRaid(x.m, x.m.amount, true);
      if (x.m.knockback) this.a.knockback(x.m.knockback);
    }
    this.trains = this.trains.filter((x) => x.left > 0);
  }
  // A channel that rains on the ground instead: a circle where you stand or near you, to walk out of.
  spray(m) {
    const p = this.a.playerPos();
    const a = this.rnd() * Math.PI * 2;
    const r = this.rnd() * 5;
    this.zone({ x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r }, m, m.zone);
  }
  // Mushrooms where people stand: you and another raider, each bursting a few seconds later.
  sprout(m, t) {
    const { radius, fuse, amount } = m.mushroom;
    const near = this.pick(this.raiders(), 1)[0];
    for (const at of [this.a.playerPos(), near ? near.model.position : null]) {
      if (!at) continue;
      const p = { x: at.x + (this.rnd() - 0.5) * 2, z: at.z + (this.rnd() - 0.5) * 2 };
      const effect = this.a.groundCircle(p.x, p.z, radius, fuse, 'warn');
      if (effect && effect.mesh) addMushroom(effect.mesh);
      this.f.schedule(t + fuse, () => {
        if (this.f.over) return;
        this.a.fx.ring(p.x, p.z, 0.3, radius, 0x9adf5a, 0.4);
        // Only you can be caught by one: the raiders keep moving.
        const q = this.a.playerPos();
        if (Math.hypot(q.x - p.x, q.z - p.z) <= radius) this.hurt('me', amount, m);
      });
    }
  }
  pulse(key, m, t) {
    if (this.next[key] === Infinity || t < this.next[key]) return;
    this.next[key] = Math.max(t, this.next[key] + m.tick);
    if (m.near) { const { position: p, userData: u } = this.a.dummies[0]; this.splash(p, m.near + u.radius, m.amount, m); } else this.hitRaid(m, m.amount, true);
  }

  // His heal, or his share of it, back into the pool.
  heal(m) {
    if (this.health) { this.pool = Math.max(0, this.pool - m.heal * this.full); for (const i of [0, ...this.mates.map((x) => x.i)]) { this.f.targets[i].taken = this.pool; this.lastTaken[i] = this.pool; } }
    this.say(`${m.name} heals them!`);
  }

  // ---- adds --------------------------------------------------------------------------------------------------------------

  call(m, t) {
    const n = m.counts ? m.counts[Math.min(this.calledOf(m), m.counts.length - 1)] : null;
    for (const [group, count] of Object.entries(m.adds)) this.calls.push({ group, n: n ?? count, at: t + (m.delay || 0), m });
  }
  // How often it has been cast before.
  calledOf(m) { this.called ||= new Map(); const k = this.called.get(m) || 0; this.called.set(m, k + 1); return k; }

  arrive({ group, n, m }) {
    const free = this.slots.filter((s) => s.g.key === group && s.state !== 'awake').slice(0, n);
    // Whoever they hold: you among them as often as anyone, or as often as the mechanic says.
    const held = free.length && free[0].g.role === 'hold' ? this.victims({ count: n, you: m.you }).slice(0, free.length) : [];
    const turn = this.rnd() * Math.PI * 2;
    free.forEach((s, k) => {
      const { role } = s.g;
      if (role === 'hold') {
        const who = held[k];
        const a = turn + k * 1.3;
        const p = who ? this.posOf(who) : { x: Math.sin(a) * 14, z: Math.cos(a) * 14 };
        this.wake(s, p, who);
        return;
      }
      const a = turn + (k / free.length) * Math.PI * 2;
      const r = role === 'stay' ? 13 : EDGE;
      this.wake(s, { x: Math.sin(a) * r, z: Math.cos(a) * r });
    });
  }

  wake(s, p, who = null) {
    const d = this.a.dummies[s.i];
    if (!d) return;
    const t = this.f.t || 0;
    Object.assign(this.f.targets[s.i], { dead: false, taken: 0, own: {} });
    Object.assign(s, { state: 'awake', at: t, next: t + (s.g.first ?? 3), who, prey: null });
    this.a.reviveTarget(s.i);
    d.visible = true;
    d.position.set(p.x, this.a.groundY(p.x, p.z), p.z);
    if (d.userData.marks) d.userData.marks.visible = true;
    this.a.followMarks(d);
    this.a.fx.ring(p.x, p.z, 0.4, 3, s.g.color || 0x8aff7a, 0.7);
    if (who === 'me') {
      this.a.root(s.g.lasts || 60);
      this.f.setAura(s.g.key, s.g.lasts || 60, 0, { ...this.info[s.g.info] });
      this.notify(s.g.info, 'you', `${s.g.name} holds you: kill it`);
    }
    if (s.g.role === 'chase') {
      const all = [...(this.f.dead ? [] : ['me']), ...this.raiders()];
      s.prey = this.rnd() < (s.g.you ?? 1 / RAID_SIZE) && !this.f.dead ? 'me' : this.pick(all.filter((x) => x !== 'me'), 1)[0] || null;
      if (s.prey === 'me') { this.f.setAura(s.g.key, 20, 0, { ...this.info[s.g.info] }); this.notify(s.g.info, 'you', `${s.g.name} is after you: run!`); }
    }
  }
  // Gone without being killed (it reached whom it was after).
  spend(s) { this.f.woundTarget(s.i, this.f.targets[s.i].maxHealth); }

  updateAdds(t, dt) {
    const f = this.f;
    const a = this.a;
    // None of them, nor the mates, swings at you or at the NPC tank: the other tanks have them.
    const { tank } = this.bots();
    for (const at of [f.bossAt, tank && tank.f && tank.f.bossAt]) if (at) for (let i = 1; i < at.length; i++) at[i] = Infinity;
    for (const s of this.slots) {
      if (s.state === 'asleep') continue;
      const d = a.dummies[s.i];
      const tgt = f.targets[s.i];
      if (!d) continue;
      if (s.state === 'awake' && tgt.dead) {
        s.state = 'dying';
        s.goneAt = t + 6; // it falls and sinks away (arena.killTarget)
        if (s.who === 'me') { a.root(0); f.dropAura(s.g.key); }
        if (s.prey === 'me') f.dropAura(s.g.key);
      }
      if (s.state === 'dying') {
        if (t >= s.goneAt) { s.state = 'asleep'; d.visible = false; d.position.set(0, 0, FAR); }
        continue;
      }
      this.moveAdd(s, d, tgt, t, dt);
      if (s.state === 'awake' && !tgt.dead) this.addActs(s, d, t);
      a.followMarks(d);
    }
  }

  moveAdd(s, d, tgt, t, dt) {
    const { g } = s;
    const boss = this.a.dummies[0];
    let to = null;
    let reach = 0.2;
    if (g.role === 'boss') {
      // In an arc on his left, out of a cleave's way and in reach of yours.
      const angle = boss.rotation.y + Math.PI * (0.3 + 0.12 * (s.i % 4));
      const r = boss.userData.radius + d.userData.radius + 1 + (s.i % 2) * 1.4;
      to = { x: boss.position.x + Math.sin(angle) * r, z: boss.position.z + Math.cos(angle) * r };
    } else if (g.role === 'walk') { to = boss.position; reach = boss.userData.radius + 0.6; } else if (g.role === 'chase') { to = s.prey ? this.posOf(s.prey) : boss.position; reach = 1.6; }
    let there = true;
    if (to) {
      const dx = to.x - d.position.x;
      const dz = to.z - d.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach) {
        there = false;
        const step = Math.min(dist, g.speed * dt);
        d.position.set(d.position.x + (dx / dist) * step, 0, d.position.z + (dz / dist) * step);
        d.position.y = this.a.groundY(d.position.x, d.position.z);
        d.rotation.y = Math.atan2(dx, dz);
      }
    }
    d.userData.walks = !there;
    if (!there && g.role === 'boss') return;
    // The raid's share of killing it; those it runs to are shot on the way.
    this.f.woundTarget(s.i, (tgt.maxHealth / g.kills) * dt);
    if (tgt.dead) return;
    if (there && g.role === 'walk') { this.spend(s); if (g.reached) this.trains.push({ key: g.info, m: { ...g.reached, color: g.color }, left: g.reached.ticks, next: t + 1 }); }
    if (there && g.role === 'chase' && s.prey) { const p = d.position; this.spend(s); this.a.fx.ring(p.x, p.z, 0.4, g.burst.radius, g.color || 0x8affb0, 0.5); this.splash(p, g.burst.radius, g.burst.amount, g.burst); }
    if (there && g.role === 'boss') { d.rotation.y = Math.atan2(boss.position.x - d.position.x, boss.position.z - d.position.z); if (this.rnd() < dt / 2) d.userData.anim.mh = 1; }
  }

  // What an add does while it lives: g.does: { every, amount, count (of the raid; 'all'; 'held') }.
  addActs(s, d, t) {
    const x = s.g.does;
    if (!x || t < s.next) return;
    s.next = t + x.every;
    if (d.userData.anim) d.userData.anim[x.count === 'held' ? 'none' : 'cheer'] = 1;
    if (x.count === 'all') this.hitRaid(x, x.amount, true);
    else if (x.count === 'held') this.hurt(s.who, x.amount, x, true);
    else for (const who of this.victims(x)) this.hurt(who, x.amount, x);
  }

  // The other bosses of the fight at his sides, each a few yards off, facing whoever holds him.
  placeMates(dt, now = false) {
    const boss = this.a.dummies[0];
    for (const { i, g } of this.mates) {
      const d = this.a.dummies[i];
      if (!d || this.f.targets[i].dead) continue;
      const a = boss.rotation.y + g.angle;
      const r = boss.userData.radius + g.dist;
      const dx = boss.position.x + Math.sin(a) * r - d.position.x;
      const dz = boss.position.z + Math.cos(a) * r - d.position.z;
      const dist = Math.hypot(dx, dz);
      const step = now ? dist : Math.min(dist, 5 * dt);
      if (dist > 0.05) d.position.set(d.position.x + (dx / dist) * step, 0, d.position.z + (dz / dist) * step);
      d.position.y = this.a.groundY(d.position.x, d.position.z);
      const at = this.posOf(this.tankOf(0));
      d.rotation.y = Math.atan2(at.x - d.position.x, at.z - d.position.z);
      d.userData.walks = !now && dist > 0.6;
      if (g.melee && dt && this.rnd() < dt / 2.4) d.userData.anim.mh = 1;
      this.a.followMarks(d);
    }
  }

  // The companions: in their place, circling overhead, or not here in this phase.
  placeCompanions(t) {
    const props = this.a.props || {};
    for (const c of this.def.companions || []) {
      const m = props[c.key];
      if (!m) continue;
      m.visible = !c.phase || !!(this.phase && [].concat(c.phase).includes(this.phase.key));
      if (!m.visible) continue;
      const a = c.circle ? t * 0.35 : 0;
      const x = c.circle ? Math.sin(a) * c.circle : c.at[0];
      const z = c.circle ? Math.cos(a) * c.circle : c.at[1];
      m.position.set(x, this.a.groundY(x, z) + (c.up || 0), z);
      m.rotation.y = c.circle ? a + Math.PI / 2 : c.faces ?? Math.atan2(-x, -z);
    }
  }

  // ---- for the HUD ------------------------------------------------------------------------------------------------------

  castOf(i) { return (this.casts && this.casts[i]) || null; }
  // The soonest eight.
  timers() {
    const t = this.f.t;
    return Object.entries(this.mech).filter(([key, m]) => m.kind !== 'pulse' && !m.quiet && (this.pending(key, m) || Number.isFinite(this.next[key]))).map(([key, m]) => {
      const c = this.pending(key, m) ? this.castOf(m.who || 0) : null;
      return c ? { key, left: Math.max(0, c.end - t), total: c.end - c.start } : { key, left: Math.max(0, this.next[key] - t), total: this.span[key] };
    }).sort((x, y) => x.left - y.left).slice(0, 8);
  }
  inFire() { return BruteEncounter.prototype.inFire.call(this) || super.inFire(); }
  // The skull: the add to kill first; else the boss the raid is on.
  markOf(i) {
    if (this.f.over) return null;
    const first = this.slots.find((s) => s.g.skull && s.state === 'awake' && !this.f.targets[s.i].dead);
    if (first) return first.i === i ? 'skull' : null;
    return this.def.skull === i ? 'skull' : null;
  }
  // His shield, on the target frames.
  targetAuras(i) {
    if (i || !this.shield || this.shield.until <= this.f.t) return [];
    return [{ ...this.info[this.shield.key], left: this.shield.until - this.f.t, n: 0, tt: '' }];
  }
}
