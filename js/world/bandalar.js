// Bandalar, Summit Guardian: the first boss of Hyjal Summit, on the Rootspire (world/raid-rooms.js). His blows run on
// BruteEncounter; here are the ones no other boss has:
//   Force of Nature: a 10 sec channel that wakes seven Treants around the platform's edge. They are targets of their own
//   (asleep, out of reach, between two channels, as Onyxia's whelps are); the raid's off-tank, unseen, holds them and
//   brings them to his flank, where you can cleave them with him.
//   Entangling Roots: five raiders held where they stand until a healer dispels them.
//   Heaven's Wrath: three raiders marked, each going off a few seconds later on everyone within 10 yards.
//   Thorns Aura: every melee hit on him costs the striker.
// The numbers and where they come from: encounter.js BANDALAR_MECH.
import { BANDALAR_THORNS, BruteEncounter } from './encounter.js';
import { dressBoss } from './raid-bosses.js';

// A Treant (the logs at encounter.js BANDALAR_MECH). health: its maximum there. wakes: the first gets up this many
// seconds into the channel, then one every so many. raidKills: how long the raid (which you do not see) takes to kill
// one; in the logs they lasted 11 to 36 sec, 23 on average, and your damage comes on top here. APPROX: its run (they
// started hitting about 5 sec after they woke).
const TREANT = { health: 28634, speed: 6, raidKills: 25, wakes: [2.5, 1.3], look: { skin: 0x5a4026, scale: 1.7, shape: 'treant' } };
const TREANT_RING = 34;      // where they wake, yards from the middle
const RAID_SIZE = 20;        // who the roots pick from
// Hits that are not a melee strike, so Thorns Aura does not answer them: bleeds and shots.
const NOT_STRIKES = new Set(['rend', 'deepWounds', 'rupture', 'garrote', 'rake', 'rip', 'lacerate', 'pounce', 'autoShot', 'wand', 'shoot', 'petMelee']);
const SPELL_SCHOOLS = new Set(['fire', 'frost', 'arcane', 'nature', 'holy', 'shadow']);

// The Treants' bodies for the arena (Arena.setScene), hidden and out of everyone's reach until they wake.
export function makeTreants(n, makeBoss) {
  return Array.from({ length: n }, () => {
    const m = makeBoss();
    dressBoss(m, TREANT.look);
    m.userData.treant = true; // the arena animates it
    m.visible = false;
    m.position.set(0, 0, -300);
    return m;
  });
}

export class BandalarEncounter extends BruteEncounter {
  // opts (main.js newFight): bots() -> { tank, raiders }, flash(id, text) for the raid frames, onLand.
  constructor(fight, arena, onMessage, onAlert, def, opts = {}) {
    super(fight, arena, onMessage, onAlert, def);
    this.bots = opts.bots || (() => ({ tank: null, raiders: [] }));
    this.flash = opts.flash || (() => {});
    this.rnd = Math.random;
    this.marks = [];      // Heaven's Wrath: { who: 'me' | an NPC raider, at, circle }
    this.waking = [];     // Treants still to come out of this channel: { treant, at }
    this.rootsOff = 0;    // when your roots are dispelled
    this.rootKey = 'entanglingRoots';
    this.def = def;
    // Raid testing at a share of the boss's health takes the same share of the Treants'.
    const scale = fight.endMode === 'health' && def.health ? fight.o.health / def.health : 1;
    this.setupAdds(scale);
    // The off-tank holds the Treants with more threat than anyone makes: they never turn on you.
    const tank = this.bots().tank;
    if (tank && fight.o.tank) {
      const own = tank.threatOn.bind(tank);
      tank.threatOn = (i) => (i > 0 ? Math.max(own(i), 1e9) : own(i));
    }
    fight.on((ev) => this.onEvent(ev));
  }

  // His adds: the Treants, asleep. (The other Hyjal bosses have their own: world/hyjal.js.)
  setupAdds(scale) {
    const { targets } = this.f;
    this.treants = [];
    for (let i = 1; i < targets.length; i++) {
      Object.assign(targets[i], { add: true, maxHealth: Math.round(TREANT.health * scale), dead: true, taken: 0 });
      this.treants.push({ i, state: 'asleep', goneAt: 0 });
    }
  }

  // Thorns Aura on your melee hits on him.
  onEvent(ev) {
    const f = this.f;
    if (ev.type !== 'damage' || ev.target !== 0 || !f.started || f.over || !(ev.amount > 0)) return;
    const id = String(ev.key).replace(/Dot$/, '');
    const ab = f.A[id];
    if (NOT_STRIKES.has(id) || String(ev.key).endsWith('Dot') || (ab && (ab.shot || ab.petSpell || ab.petCommand))) return;
    if (ab && !ab.melee && !ab.weapon && SPELL_SCHOOLS.has(ab.school)) return;
    if (!f.inMelee(0)) return;
    f.takeDamage(BANDALAR_THORNS.amount, { school: BANDALAR_THORNS.school, name: BANDALAR_THORNS.name });
  }

  update() {
    super.update();
    const f = this.f;
    if (!f.started || f.over) { if (f.over) this.a.root(0); return; }
    const t = f.t;
    const dt = Math.max(0, t - (this.lastT ?? t));
    this.lastT = t;
    if (this.rootsOff && t >= this.rootsOff) { this.rootsOff = 0; this.a.root(0); f.dropAura(this.rootKey); }
    this.updateMarks(t);
    this.updateTreants(t, dt);
  }

  begin(key, m) {
    super.begin(key, m);
    if (!this.casting || this.casting.key !== key || m.kind !== 'summon') return;
    // They wake one after the other from a little into the channel to its end, evenly around the edge.
    const free = this.treants.filter((tr) => tr.state !== 'awake'); // one still falling gets up again
    this.waking = free.map((treant, k) => ({ treant, at: this.f.t + TREANT.wakes[0] + TREANT.wakes[1] * k }));
    this.a.dummies[0].userData.anim.cheer = 1;
    this.notify(key, 'cast', 'Force of Nature: Treants wake around the platform!');
  }

  resolve(t) {
    const c = this.casting;
    super.resolve(t);
    if (!c || this.casting) return;
    const m = this.mech[c.key];
    if (m.kind === 'summon') this.a.dummies[0].userData.anim.cheer = 0;
    if (m.kind === 'roots') this.root(c.key, m, t);
    if (m.kind === 'mark') this.mark(c.key, m, t);
  }

  // The raiders in the fight, without the NPC tank: the marks pass it by (APPROX: in the logs they can take the tank).
  raiders() { return (this.bots().raiders || []).filter((b) => !b.dead && b.model); }
  pick(list, n) { return [...list].sort(() => this.rnd() - 0.5).slice(0, n); }

  // Entangling Roots: you are one of the five as often as in a raid of twenty, tank or not (the logs' tanks were).
  root(key, m, t) {
    const f = this.f;
    if (f.dead || this.rnd() >= m.count / RAID_SIZE) return;
    const held = Math.min(m.duration, m.dispel[0] + this.rnd() * (m.dispel[1] - m.dispel[0]));
    this.rootsOff = t + held;
    this.a.root(m.duration);
    f.setAura('entanglingRoots', m.duration, 0, { ...this.info[key] });
    this.notify(key, 'cast', 'Entangling Roots: you are rooted until someone dispels you');
  }

  // Heaven's Wrath: you and two of the NPC raiders; while you hold him, you only as often as in a raid of twenty (one
  // of the logs' twelve marks was on the tank).
  mark(key, m, t) {
    const f = this.f;
    const me = !f.dead && (!(f.o.tank && f.hasAggro(0)) || this.rnd() < m.count / RAID_SIZE);
    const who = [...(me ? ['me'] : []), ...this.pick(this.raiders(), m.count - (me ? 1 : 0))];
    this.marks = who.map((w, k) => {
      const at = this.posOf(w);
      // A raider who is awake runs out, each their own way; one who is not goes off where they stand.
      if (w !== 'me' && this.rnd() < w.skill) {
        const a = Math.atan2(at.x, at.z) + (k - 1) * 0.5;
        w.outTo = { x: Math.sin(a) * 30, z: Math.cos(a) * 30 };
      }
      return { who: w, at: t + m.fuse, m, circle: this.a.groundCircle(at.x, at.z, m.radius, m.fuse, 'warn') };
    });
    if (me) {
      f.setAura(key, m.fuse, 0, { ...this.info[key] });
      this.notify(key, 'cast', "Heaven's Wrath on you: get 10 yards away from everyone!");
    }
  }

  posOf(who) { return who === 'me' ? this.a.playerPos() : who.model.position; }

  // The marks follow whoever carries them, then go off on everyone near.
  updateMarks(t) {
    for (const k of this.marks) {
      const p = this.posOf(k.who);
      if (k.circle) k.circle.mesh.position.set(p.x, this.a.groundY(p.x, p.z) + 0.06, p.z);
      if (t < k.at) continue;
      k.done = true;
      if (k.who !== 'me') k.who.outTo = null;
      if (k.who === 'me' ? this.f.dead : k.who.dead) continue; // the dead do not go off
      const m = k.m;
      this.a.fx.ring(p.x, p.z, 0.5, m.radius, 0x8aff7a, 0.6);
      const near = (q) => Math.hypot(q.x - p.x, q.z - p.z) <= m.radius;
      if (!this.f.dead && near(this.a.playerPos())) {
        this.f.takeDamage(m.amount, { school: m.school, name: m.name });
        if (k.who !== 'me') this.notify('heavensWrath', 'hit', `${k.who.name}'s Heaven's Wrath hit you: stay away from the marked`);
      }
      for (const b of this.raiders()) {
        if (!near(b.model.position)) continue;
        const took = b.f.takeDamage(m.amount, { school: m.school, name: m.name });
        if (took > 0) this.flash(b.id, `-${Math.round(took)}`);
      }
    }
    this.marks = this.marks.filter((k) => !k.done);
  }

  // Waking, running to his flank, wearing down and falling.
  updateTreants(t, dt) {
    const f = this.f;
    const a = this.a;
    const boss = a.dummies[0];
    for (const w of this.waking.filter((x) => t >= x.at)) this.wake(w.treant);
    this.waking = this.waking.filter((x) => t < x.at);
    // None of them swings at the NPC tank or at you: the off-tank has them.
    const { tank } = this.bots();
    for (const at of [f.bossAt, tank && tank.f && tank.f.bossAt]) if (at) for (let i = 1; i < at.length; i++) at[i] = Infinity;
    for (const tr of this.treants) {
      if (tr.state === 'asleep') continue;
      const d = a.dummies[tr.i];
      const tgt = f.targets[tr.i];
      if (!d) continue;
      if (tr.state === 'awake' && tgt.dead) {
        tr.state = 'dying';
        tr.goneAt = t + 6; // it falls and sinks away (arena.killTarget)
      }
      if (tr.state === 'dying') {
        if (t >= tr.goneAt) { tr.state = 'asleep'; d.visible = false; d.position.set(0, 0, -300); }
        continue;
      }
      // In an arc on his left side, out of Wild Slash's way and in reach of a cleave.
      const angle = boss.rotation.y + Math.PI * (0.34 + (0.34 * (tr.i - 1)) / Math.max(1, this.treants.length - 1));
      const r = boss.userData.radius + d.userData.radius + 1 + (tr.i % 2) * 1.6;
      const dx = boss.position.x + Math.sin(angle) * r - d.position.x;
      const dz = boss.position.z + Math.cos(angle) * r - d.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.2) {
        const step = Math.min(dist, TREANT.speed * dt);
        d.position.x += (dx / dist) * step;
        d.position.z += (dz / dist) * step;
        d.position.y = a.groundY(d.position.x, d.position.z);
        d.rotation.y = Math.atan2(dx, dz);
        d.userData.walks = true; // its legs (arena.animateNpcs)
      } else {
        d.userData.walks = false;
        f.woundTarget(tr.i, (tgt.maxHealth / TREANT.raidKills) * dt); // the raid's share, once they are gathered
        if (this.rnd() < dt / 2) d.userData.anim.mh = 1;
      }
      a.followMarks(d);
    }
  }

  wake(tr) {
    const f = this.f;
    const d = this.a.dummies[tr.i];
    if (!d) return;
    const angle = ((tr.i - 1) / this.treants.length) * Math.PI * 2 + 0.3;
    Object.assign(f.targets[tr.i], { dead: false, taken: 0, own: {} });
    tr.state = 'awake';
    this.a.reviveTarget(tr.i); // it may have fallen after the last channel
    d.visible = true;
    d.position.set(Math.sin(angle) * TREANT_RING, 0, Math.cos(angle) * TREANT_RING);
    if (d.userData.marks) d.userData.marks.visible = true;
    this.a.fx.ring(d.position.x, d.position.z, 0.5, 3, 0x8aff7a, 0.8);
  }

  // ---- for the HUD ---------------------------------------------------------------------------------------------

  castOf(i) { return i === 0 ? this.casting : null; } // the Treants cast nothing
  // Within a marked raider's reach (the raid pack's "move!").
  inFire() {
    const p = this.a.playerPos();
    return this.marks.some((k) => k.who !== 'me' && Math.hypot(this.posOf(k.who).x - p.x, this.posOf(k.who).z - p.z) <= k.m.radius);
  }
}
