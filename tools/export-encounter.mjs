// Exports a Hyjal Summit boss of the trainer (js/world/hyjal-bosses.js) as data for wowsims, where the generic boss AI in
// tools/wowsims-encounter/gym_encounter_ai.go plays it.
//
//   node tools/export-encounter.mjs gloomlurker > tools/wowsims-encounter/gym_encounters/gloomlurker.json
//   node tools/export-encounter.mjs             (lists the bosses, and what each still needs before it can go over)
//
// Only what the AI plays is exported: hits on the tank, hits on the whole raid, and adds that come and die on a timer. A
// boss with anything else is refused with the list, so nothing goes missing without a word.
import { HYJAL_BOSSES } from '../js/world/hyjal-bosses.js';
import { BOSS_MELEE } from '../js/data/warrior.js';

// The game's ids, from wowsims' own files: NPCs assets/db_inputs/questie_db.json, spells assets/database/tooltips*.json.
// 990000 and up: made up here, because no file at hand has the real one.
const IDS = {
  gloomlurker: {
    npc: 250070, mob: 'MobTypeUnknown', // his creature type is in no file at hand
    spells: { gruesomeWail: 1271848, mournfulBlow: 1306438, beseech: 1315307 },
    adds: { horror: { npc: 990001, spell: 1271868 } },
  },
};
// Hyjal Summit's melee multiplier (wowsims ExpectedStatMod for map difficulty 6007). The trainer's blows have it in them;
// wowsims puts it on itself, so it comes off here.
const MELEE_MOD = 1.05;
const ADD_FIRST = 3; // when an add first acts after it came, unless it says (world/hyjal.js wake)
const MECH_FIELDS = new Set(['kind', 'name', 'times', 'first', 'every', 'cast', 'amount', 'school', 'on', 'adds', 'call', 'tip', 'quiet', 'color', 'knockback', 'delay']);

// What of the boss the AI cannot play.
function missing(def) {
  const out = [];
  for (const f of ['phases', 'mates', 'tankHealing']) if (def[f]) out.push(f);
  for (const [key, m] of Object.entries(def.mechanics)) {
    const known = m.kind === 'nova' || m.kind === 'summon' || (m.kind === 'strike' && ['tank', 'all'].includes(m.on));
    if (!known) out.push(`${key} (${m.kind}${m.on ? ` on ${m.on}` : ''})`);
    else {
      const extra = Object.keys(m).filter((f) => !MECH_FIELDS.has(f));
      if (typeof m.first === 'object' || typeof m.every === 'object') extra.push('timers by phase');
      if (extra.length) out.push(`${key} (${extra.join(', ')})`);
    }
  }
  for (const g of def.pack || []) if (!['stay', 'boss'].includes(g.role) || (g.does && g.does.count !== 'all') || g.burst) out.push(`add ${g.key} (${g.role}${g.does ? `, hits ${g.does.count}` : ''})`);
  return out;
}

function exportBoss(key) {
  const def = HYJAL_BOSSES[key];
  const ids = IDS[key];
  const gaps = missing(def);
  if (gaps.length) throw new Error(`${def.name}: the wowsims AI cannot play ${gaps.join('; ')}`);
  if (!ids) throw new Error(`${def.name}: add its NPC and spell ids to IDS first`);
  const notes = ['Measured from one kill on Warcraft Logs (21 December 2026), so the timers are the same every pull.',
    'Damage is before armor and resistances. Every hit lands: positions are not modelled, so nobody dodges one by moving.'];
  // wowsims has no positions, so its adds are always in reach; the trainer's come at random spots.
  if (def.pack) notes.push('In the sim a cleave always reaches the adds, which overstates it: in the raid they come at random spots.');
  const abilities = [];
  for (const [id, m] of Object.entries(def.mechanics)) {
    if (m.knockback) notes.push(`${m.name}: the knockback is left out.`);
    abilities.push({
      spellId: ids.spells[id], name: m.name, target: m.kind === 'summon' ? 'none' : m.on === 'tank' ? 'tank' : 'raid',
      school: m.school || 'physical', damage: m.amount || 0, castSeconds: m.cast || 0,
      // When it lands, from the pull; after the last one, every so often.
      landsAt: m.times || [m.first], thenEvery: m.every || 0,
      ...(m.adds ? { summons: m.adds, summonDelay: m.delay || 0 } : {}),
    });
  }
  return {
    format: 'numen-gym-encounter', version: 1, source: 'https://numengym.github.io', key, raid: def.raid, name: def.name, npcId: ids.npc,
    mobType: ids.mob, level: 63, mapDifficulty: 6007, health: def.health,
    melee: { minBaseDamage: Math.round(def.melee.min / MELEE_MOD), spread: BOSS_MELEE.spread, attackPower: Math.round(BOSS_MELEE.ap / MELEE_MOD * 10) / 10, swingSeconds: def.melee.speed },
    abilities,
    // lifeSeconds: how long the raid needs to kill it.
    adds: (def.pack || []).map((g) => ({
      key: g.key, name: g.name, npcId: ids.adds[g.key].npc, count: g.slots, health: g.health, lifeSeconds: g.kills,
      ...(g.does ? { pulse: { spellId: ids.adds[g.key].spell, name: g.does.name, school: g.does.school || 'physical', damage: g.does.amount, firstSeconds: g.first ?? ADD_FIRST, everySeconds: g.does.every } } : {}),
    })),
    notes,
  };
}

const key = process.argv[2];
if (!key) {
  for (const [k, def] of Object.entries(HYJAL_BOSSES)) { const gaps = missing(def); console.log(`${k}: ${gaps.length ? `needs ${gaps.join('; ')}` : IDS[k] ? 'ready' : 'needs its ids only'}`); }
} else if (!HYJAL_BOSSES[key]) {
  console.error(`No such boss: ${key}`); process.exit(1);
} else console.log(JSON.stringify(exportBoss(key), null, 2));
