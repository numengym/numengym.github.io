// Numen Logs (logs.html): the fight reports, rankings and parses of Numen Gym, laid out like Warcraft Logs.
//   #/                 reports: yours (this browser's history.js), and the newest uploads when a server is set
//   #report/<id>       one report: who, what, kill or wipe, the parse, the raid and gear, and the deep dive (the
//                      game's results tabs: damage, threat, auras, casts, resources, timeline, damage taken, log)
//   #rankings/<boss>   the parses of a real encounter (a classic boss at full health, killed), by spec
//   #rankings/dummies?<bracket>  the training dummies' parses, each fight only against its bracket's (the same
//                      length and number of targets: main.js dummyBracket)
// Real encounters are uploaded by the game when a server is set (remote.js); without one the rankings are yours.
import { renderResults } from '../results.js';
import { parseTier } from '../score.js';
import { iconUrl } from '../data/warrior.js';
import { CLASS_COLORS } from '../raid-frames.js';
import { ENCOUNTERS } from '../world/encounter.js';
import { classOf } from '../classes/index.js';
import { deleteReport, getReport, listReports } from '../history.js';
import { fetchBrackets, fetchRankings, fetchRecent, fetchReport, remoteOn } from './remote.js';
import { importFromOldAddress } from '../moved-import.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n, d = 0) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtDate = (t) => new Date(t).toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const color = (cls) => CLASS_COLORS[cls] || '#ccc';
const icon = (name, cls = 'li') => `<img class="${cls}" src="${iconUrl(name || 'inv_misc_questionmark')}" alt="" onerror="this.style.visibility='hidden'">`;
const parseCell = (p) => (p == null ? '<span class="muted">–</span>' : `<b style="color:${parseTier(p)[1]}">${p}</b>`);
// The Externals column, as Warcraft Logs': an icon for each external the player got (and their Recklessness), with how
// many times. Reports from before it was kept show a dash; none, nothing.
const externalsCell = (list) => (!Array.isArray(list) ? '<span class="muted">–</span>'
  : `<span class="exts">${list.map((e) => `<span class="ext" title="${esc(e.name)} ×${e.n}">${icon(e.icon, 'xi')}${e.n > 1 ? `<i>${e.n}</i>` : ''}</span>`).join('')}</span>`);

const BOSS_ICONS = {
  brute: 'spell_fire_incinerate', onyxia: 'inv_misc_head_dragon_black', broodlord: 'inv_misc_head_dragon_blue', patchwerk: 'spell_shadow_abominationexplosion', dummies: 'inv_misc_targetdummy',
  kurinnaxx: 'inv_misc_ahnqirajtrinket_02', rajaxx: 'inv_misc_ahnqirajtrinket_01', moam: 'inv_misc_ahnqirajtrinket_03', buru: 'inv_misc_ahnqirajtrinket_04',
  ayamiss: 'inv_misc_ahnqirajtrinket_05', ossirian: 'inv_misc_ahnqirajtrinket_06',
  vaelastrasz: 'inv_misc_head_dragon_red', chromaggus: 'inv_misc_head_dragon_bronze',
  nefarian: 'inv_misc_head_dragon_black', grobbulus: 'inv_misc_slime_01', gluth: 'ability_hunter_pet_hyena', loatheb: 'inv_mushroom_11',
  // Hyjal Summit, by an ability of each (Warcraft Logs' icons).
  bandalar: 'ability_druid_forceofnature', gloomlurker: 'ability_vanish', gharalis: 'ability_ironmaidens_corruptedblood', kathris: 'spell_shadow_haunting',
  ancientOfDecay: 'inv_mushroom_09', battalion: 'ability_demonhunter_fierybrand', sylvestris: 'ability_hunter_zenarchery', anara: 'ability_druid_starfall',
  minderel: 'ability_druid_cyclone', stillwind: 'ability_hunter_barbedshot', council: 'spell_nature_stranglevines', nythus: 'inv_misc_root_02', wildKing: 'achievement_dungeon_unboundabomination',
};
const bossIcon = (key) => BOSS_ICONS[key] || 'inv_misc_questionmark';
// The real encounters: the classic bosses with a classic health.
const RANKED = Object.entries(ENCOUNTERS).filter(([, e]) => e.health);

// The training dummies' brackets, ranked apart: the default one (2:00, one target) is always offered.
const DEFAULT_BRACKET = '120s-1t';
// A bracket ('120s-1t', '180s-2t-m20x5-h3') in words: 2:00 · 1 target (· moving 5s every 20s · hit every 3s).
function bracketLabel(key) {
  const m = /^(\d+)s-(\d+)t(?:-m(\d+)x(\d+)-h(\d+))?$/.exec(key || '');
  if (!m) return '';
  const [, dur, t, every, moveFor, hit] = m.map(Number);
  return [fmtTime(dur), `${t} target${t > 1 ? 's' : ''}`, every ? `moving ${moveFor}s every ${every}s` : '', hit ? `hit every ${hit}s` : '']
    .filter(Boolean).join(' · ');
}
const rankingsHref = (s) => (s.encounter === 'dummies' ? `#rankings/dummies?${encodeURIComponent(s.bracket)}` : `#rankings/${encodeURIComponent(s.encounter)}`);

// Kill, wipe, practice (a boss at less than its health) or training (the training dummies, ranked or not).
function kind(s) {
  if (s.encounter === 'dummies') return ['training', 'Training'];
  if (s.real) return s.kill ? ['kill', 'Kill'] : ['wipe', 'Wipe'];
  if (s.bossHpPct) return ['practice', `Practice ${s.bossHpPct}%`];
  return ['training', 'Training'];
}

// ---- the pages -----------------------------------------------------------------------------------

async function reportsPage() {
  const view = $('#view');
  view.innerHTML = '<p class="muted">Loading…</p>';
  let mine = [];
  try { mine = await listReports(); } catch { /* no IndexedDB */ }
  const filter = sessionStorage.getItem('logs.filter') || 'all';
  const shown = mine.filter((s) => filter === 'all' || kind(s)[0] === filter || (filter === 'real' && s.real && s.encounter !== 'dummies'));
  view.innerHTML = `
    <section class="card">
      <div class="card-head"><h2>Your reports</h2>
        <label>Show <select id="rep-filter">${[['all', 'Every fight'], ['real', 'Real encounters'], ['kill', 'Kills'], ['wipe', 'Wipes'], ['practice', 'Practice'], ['training', 'Training']]
          .map(([v, l]) => `<option value="${v}"${v === filter ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <span class="muted">${mine.length} kept in this browser (the last 200)</span></div>
      ${reportTable(shown, { mine: true })}
    </section>
    <section class="card" id="recent"><div class="card-head"><h2>Newest uploads</h2></div>
      ${remoteOn() ? '<p class="muted">Loading…</p>' : `<p class="muted">No Numen Logs server is set up yet, so real encounters stay in your browser and the rankings are yours alone.</p>`}</section>`;
  $('#rep-filter').addEventListener('change', (e) => { sessionStorage.setItem('logs.filter', e.target.value); reportsPage(); });
  bindRows(view);
  if (remoteOn()) {
    try { $('#recent').innerHTML = `<div class="card-head"><h2>Newest uploads</h2></div><div class="scroll-list">${reportTable(await fetchRecent(50))}</div>`; bindRows($('#recent')); }
    catch (e) { $('#recent').insertAdjacentHTML('beforeend', `<p class="bad">The server could not be reached: ${esc(e.message)}</p>`); }
  }
}

function reportTable(rows, { mine = false } = {}) {
  if (!rows.length) return '<p class="muted">No fights yet. Finish a fight in Numen Gym and it shows up here.</p>';
  return `<table class="wcl">
    <thead><tr><th>Date</th><th>Encounter</th><th></th><th>Player</th><th>Duration</th><th>Amount</th><th>Score</th><th title="Externals you got (Power Infusion, Innervate...) and your Recklessness">Externals</th>${mine ? '<th></th>' : ''}</tr></thead>
    <tbody>${rows.map((s) => {
      const [k, label] = kind(s);
      return `<tr class="rep" data-id="${esc(s.id)}"${s.remote ? ' data-remote="1"' : ''}>
        <td class="muted">${esc(fmtDate(s.when))}</td>
        <td><div class="enc">${icon(bossIcon(s.encounter))}<span>${esc(s.encounterName)}<small>${esc(s.raidName || bracketLabel(s.bracket))}</small></span></div></td>
        <td><span class="badge ${k}">${esc(label)}</span></td>
        <td><div class="who">${icon(s.player.specIcon)}<span><b style="color:${color(s.player.cls)}">${esc(s.player.name)}</b><small>${esc(s.player.specName)}</small></span></div></td>
        <td>${fmtTime(s.duration)}</td>
        <td class="num">${fmt(s.value, 1)} <small>${esc(s.metric)}</small></td>
        <td class="num">${parseCell(s.parse)}</td>
        <td>${externalsCell(s.externals)}</td>
        ${mine ? `<td><button class="del" data-del="${esc(s.id)}" title="Delete this report from your browser">✕</button></td>` : ''}
      </tr>`;
    }).join('')}</tbody></table>`;
}

function bindRows(root) {
  root.querySelectorAll('tr.rep').forEach((tr) => tr.addEventListener('click', (e) => {
    if (e.target.closest('[data-del]')) return;
    location.hash = `report/${tr.dataset.id}${tr.dataset.remote ? '?remote' : ''}`;
  }));
  root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Delete this report from your browser? It cannot be brought back.')) return;
    await deleteReport(b.dataset.del);
    reportsPage();
  }));
}

async function reportPage(id, remote) {
  const view = $('#view');
  view.innerHTML = '<p class="muted">Loading…</p>';
  let r = null;
  try { r = remote ? await fetchReport(id) : (await getReport(id)) || (remoteOn() ? await fetchReport(id) : null); }
  catch (e) { view.innerHTML = `<p class="bad">The report could not be loaded: ${esc(e.message)}</p>`; return; }
  if (!r) { view.innerHTML = '<p class="bad">No such report in this browser.</p>'; return; }
  const s = r.summary;
  const [k, label] = kind(s);
  const p = s.parse;
  const deaths = (r.log || []).filter((ev) => ev.type === 'death');
  const npcs = Array.isArray(r.npcs) ? r.npcs : []; // the NPCs' own fights (reports from before have none)
  view.innerHTML = `
    <section class="report-head card">
      ${icon(bossIcon(s.encounter), 'boss')}
      <div class="rh-main">
        <h1>${esc(s.encounterName)} <span class="badge ${k}">${esc(label)}</span></h1>
        <p class="muted">${esc(s.raidName || bracketLabel(s.bracket) || 'Numen Gym')} ·${esc(fmtDate(s.when))} · ${fmtTime(s.duration)} · ${s.raidSize} in the raid${s.group ? ' (a group)' : ''}${s.uploaded ? ' · uploaded' : ''}</p>
        <p class="who big">${icon(s.player.specIcon)}<span style="color:${color(s.player.cls)}">${esc(s.player.name)}</span> <small>${esc(s.player.specName)} · ${esc((s.player.race || '').replace(/^Race/, ''))}</small></p>
        ${Array.isArray(s.externals) && s.externals.length ? `<p class="rh-ext"><span class="muted">Externals</span> ${s.externals.map((e) => `${externalsCell([e])} ${esc(e.name)}${e.n > 1 ? ` ×${e.n}` : ''}`).join(' · ')}</p>` : ''}
      </div>
      <div class="rh-stats">
        <div><b>${fmt(s.value, 1)}</b><small>${esc(s.metric)}</small></div>
        ${s.metric !== 'DPS' ? `<div><b>${fmt(s.dps, 1)}</b><small>DPS</small></div>` : ''}
        <div><b style="color:${p == null ? '#888' : parseTier(p)[1]}">${p ?? '–'}</b><small>score</small></div>
        <div><b>${deaths.length}</b><small>death${deaths.length === 1 ? '' : 's'}</small></div>
      </div>
    </section>
    <div class="report-cols">
      <section class="card deep">${npcs.length ? '<div class="raid-overview"></div>' : ''}<div class="who-bar"></div><div class="results-box logs-results"></div></section>
      <aside>
        <div class="talents-slot"></div>
        <section class="card"><h2>The raid</h2>${npcs.length ? '<p class="muted small">Click someone to see their fight.</p>' : ''}<ul class="raid">${(r.raid || []).map((m) => {
          const i = m.npc ? npcs.findIndex((n) => n.name === m.name) : -1;
          const who = m.me ? 'me' : i >= 0 ? String(i) : '';
          const n = npcs[i];
          const amount = n ? (n.fight ? `${fmt(n.fight.dps, 1)} DPS` : n.healing ? `${fmt(healingOf(n) / Math.max(1, s.duration), 1)} HPS` : '') : '';
          return `<li${who ? ` class="pick${m.me ? ' on' : ''}" data-who="${who}"` : ''}><span style="color:${color(m.cls)}">${esc(m.name)}</span>${m.me ? ' <small>(this report)</small>' : ''}<small>${esc(m.spec || '')}${m.npc ? ' · NPC' : ''}${amount ? ` · ${amount}` : ''}</small></li>`;
        }).join('') || '<li class="muted">Alone</li>'}</ul></section>
        <section class="card"><h2>Gear</h2><ul class="gear">${(r.gear || []).map((g) => `<li>${icon(g.icon)}<span class="q${g.quality}">${esc(g.name)}</span><small>${esc(g.slot || '')}${g.enchant ? ` · ${esc(g.enchant)}` : ''}</small></li>`).join('') || '<li class="muted">Not kept for this report</li>'}</ul></section>
        ${s.real && (s.encounter !== 'dummies' || s.bracket) ? `<section class="card"><a href="${esc(rankingsHref(s))}">${esc(s.encounterName)}${s.bracket ? ` (${esc(bracketLabel(s.bracket))})` : ''} rankings →</a></section>` : ''}
      </aside>
    </div>`;
  // The deep dive shows this report's player, or an NPC of the raid clicked in the list: its own fight (an NPC healer:
  // its heals), examined only; NPCs are never ranked or scored.
  const box = view.querySelector('.logs-results');
  const bar = view.querySelector('.who-bar');
  // The talents card shows whoever is shown, with a Copy button for their string.
  const showTalents = (who) => {
    const slot = view.querySelector('.talents-slot');
    slot.innerHTML = talentsCard(who);
    const copy = slot.querySelector('[data-copy-talents]');
    if (copy) copy.addEventListener('click', () => navigator.clipboard.writeText(who.talents).then(() => { copy.textContent = 'Copied'; }, () => {}));
  };
  // With NPCs the report opens on the whole raid, as Warcraft Logs does: Damage Done, Healing, Damage Taken and
  // Deaths for everyone, a bar each; a name opens that one's own fight, and "All" goes back.
  const overview = view.querySelector('.raid-overview');
  const people = raidPeople(r, npcs);
  let tab = 'damage';
  const drawOverview = () => {
    overview.innerHTML = overviewTable(people, tab, s.duration);
    overview.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; drawOverview(); }));
    overview.querySelectorAll('tr[data-who]').forEach((tr) => tr.addEventListener('click', () => show(tr.dataset.who)));
  };
  const show = (who) => {
    view.querySelectorAll('.raid li.pick').forEach((li) => li.classList.toggle('on', li.dataset.who === who));
    if (overview) overview.classList.toggle('hidden', who !== 'all');
    if (who === 'all') {
      bar.innerHTML = '';
      box.innerHTML = '';
      showTalents(s.player);
      drawOverview();
      return;
    }
    const n = who === 'me' ? null : npcs[Number(who)];
    showTalents(n ? { talents: n.talents, cls: n.cls, npc: true } : s.player);
    const back = npcs.length ? '<button type="button" data-back>← All of the raid</button>' : '';
    if (!n) {
      bar.innerHTML = npcs.length ? `<span>Showing <b style="color:${color(s.player.cls)}">${esc(s.player.name)}</b>, this report's player.</span>${back}` : '';
      if (back) bar.querySelector('[data-back]').addEventListener('click', () => show('all'));
      renderResults(box, r.fight, r.log || [], { ...r.meta, isBest: false }, { close: false });
      return;
    }
    bar.innerHTML = `<span>Showing <b style="color:${color(n.cls)}">${esc(n.name)}</b> · ${esc(n.spec || '')} · NPC${n.dead ? ' · died' : ''}. NPCs are examined only, never ranked or scored.</span>${back}`;
    bar.querySelector('[data-back]').addEventListener('click', () => show('all'));
    if (n.fight) renderResults(box, n.fight, [], { encounter: s.encounterName, when: s.when, metric: n.fight.metric === 'tps' ? 'TPS' : 'DPS' }, { close: false });
    else box.innerHTML = healerTable(n, s.duration);
  };
  view.querySelectorAll('.raid li.pick').forEach((li) => li.addEventListener('click', () => show(li.dataset.who)));
  show(npcs.length ? 'all' : 'me');
}

// Everyone in a report with a fight of their own: you, then the NPCs (their damage, healing, damage taken, death).
function raidPeople(r, npcs) {
  const s = r.summary;
  const f = r.fight || {};
  const myDeath = (r.log || []).find((ev) => ev.type === 'death');
  return [
    { who: 'me', name: s.player.name, cls: s.player.cls, spec: s.player.specName, me: true, dead: !!f.dead, diedAt: myDeath ? myDeath.t : null,
      damage: f.total || 0, healing: s.metric === 'HPS' ? (s.value || 0) * s.duration : 0, taken: (f.review && f.review.damageTaken) || 0 },
    ...npcs.map((n, i) => ({ who: String(i), name: n.name, cls: n.cls, spec: n.spec, role: n.role, npc: true, dead: !!n.dead,
      damage: n.fight ? n.fight.total || 0 : 0, healing: healingOf(n), taken: n.fight && n.fight.review ? n.fight.review.damageTaken || 0 : 0 })),
  ];
}

const OVERVIEW_TABS = { damage: ['Damage Done', 'DPS'], healing: ['Healing', 'HPS'], taken: ['Damage Taken', 'DTPS'], deaths: ['Deaths', ''] };

// The raid table: one row per player or NPC with a bar for their share (as long as the top one's), the total, per
// second and the share of the raid's; Deaths lists who died.
function overviewTable(people, tab, duration) {
  const tabs = `<nav class="ov-tabs">${Object.entries(OVERVIEW_TABS).map(([k, [label]]) => `<button type="button" class="${k === tab ? 'on' : ''}" data-tab="${k}">${label}</button>`).join('')}</nav>`;
  const who = (p) => `<span class="ov-name" style="color:${color(p.cls)}">${esc(p.name)}</span><small>${esc(p.spec || '')}${p.npc ? ' · NPC' : ' · you'}</small>`;
  if (tab === 'deaths') {
    const dead = people.filter((p) => p.dead);
    return `${tabs}<table class="ov-table"><thead><tr><th>Name</th><th>Died</th></tr></thead><tbody>${dead.map((p) =>
      `<tr data-who="${p.who}"><td>${who(p)}</td><td>${p.diedAt != null ? fmtTime(p.diedAt) : 'in the fight'}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Nobody died.</td></tr>'}</tbody></table>`;
  }
  const dur = Math.max(1, duration);
  const rows = people.filter((p) => p[tab] > 0).sort((a, b) => b[tab] - a[tab]);
  const top = rows.length ? rows[0][tab] : 1;
  const sum = rows.reduce((a, p) => a + p[tab], 0) || 1;
  return `${tabs}<table class="ov-table"><thead><tr><th>Name</th><th class="ov-barcol">Amount</th><th>${OVERVIEW_TABS[tab][1]}</th><th>%</th></tr></thead><tbody>${rows.map((p) =>
    `<tr data-who="${p.who}" class="${p.me ? 'me' : ''}"><td>${who(p)}</td>
      <td class="ov-barcol"><div class="ov-bar"><i style="width:${(p[tab] / top) * 100}%;background:${color(p.cls)}"></i><span>${fmt(p[tab])}</span></div></td>
      <td>${fmt(p[tab] / dur, 1)}</td><td>${((p[tab] / sum) * 100).toFixed(1)}%</td></tr>`).join('') || '<tr><td colspan="4" class="muted">None.</td></tr>'}</tbody></table>
    <p class="muted small">Click a name to see their fight. NPCs are examined only, never ranked or scored.</p>`;
}

// An NPC healer's heals by spell: healing per second, its share, casts, crits and overhealing.
const healingOf = (n) => (n.healing || []).reduce((a, h) => a + (h.healing || 0), 0);
function healerTable(n, duration) {
  const rows = [...(n.healing || [])].sort((a, b) => b.healing - a.healing);
  const total = healingOf(n) || 1;
  const dur = Math.max(1, duration);
  return `<div class="results-head"><div><h3>Healing <span class="hint">${esc(n.name)} · ${fmtTime(duration)}</span></h3>
      <div class="big-dps">${fmt(healingOf(n) / dur)} <span class="hint">HPS</span></div></div></div>
    <table class="rtable"><thead><tr><th>Spell</th><th>HPS</th><th>%</th><th>Healing</th><th>Casts</th><th>Crit</th><th>Overheal</th></tr></thead>
    <tbody>${rows.map((h) => `<tr><td class="name">${icon(h.icon, 'ri')}${esc(h.name)}</td><td>${fmt(h.healing / dur)}</td><td>${((h.healing / total) * 100).toFixed(1)}%</td>
      <td>${fmt(h.healing)}</td><td>${h.count}</td><td>${h.count ? ((h.crits / h.count) * 100).toFixed(1) : 0}%</td>
      <td>${h.healing + h.overheal ? ((h.overheal / (h.healing + h.overheal)) * 100).toFixed(1) : 0}%</td></tr>`).join('') || '<tr><td colspan="7">No heals.</td></tr>'}</tbody></table>`;
}

// The player's talents as the three trees (each talent's icon where it sits, lit with its rank when taken) and the
// wowsims talent string, to copy into Numen Gym's or wowsims' talent window. Reports from before talents were kept
// have none.
function talentsCard(player) {
  const str = player.talents;
  if (!str) return `<section class="card"><h2>Talents</h2><p class="muted">${player.npc ? 'Not kept for this NPC' : 'Not kept for this report'} (it is from before talents were logged).</p></section>`;
  const trees = classOf(player.cls).data.TALENT_TREE_DATA;
  const parts = String(str).split('-');
  const ranks = trees.map((tree, t) => tree.talents.map((tal, i) => Math.min(tal.max, Number((parts[t] || '')[i] || 0) || 0)));
  const spent = ranks.map((r) => r.reduce((a, b) => a + b, 0));
  return `<section class="card"><div class="card-head"><h2>Talents</h2><b class="tal-split">${spent.join(' / ')}</b></div>
    <div class="tal-trees">${trees.map((tree, t) => `<div class="tal-tree"><div class="tal-name">${esc(tree.name)}</div><div class="tal-grid">${tree.talents.map((tal, i) => {
      const r = ranks[t][i];
      return `<span class="tal${r ? ' on' : ''}${r === tal.max ? ' max' : ''}" style="grid-row:${tal.row + 1};grid-column:${tal.col + 1}" title="${esc(tal.name)} ${r}/${tal.max}">${icon(tal.icon, 'ti')}${r ? `<i>${r}</i>` : ''}</span>`;
    }).join('')}</div></div>`).join('')}</div>
    <div class="tal-str"><code>${esc(str)}</code><button type="button" data-copy-talents>Copy</button></div></section>`;
}

// The training dummies are ranked too, each bracket (the same length and targets) apart: a parse is only ever against
// fights of its own bracket.
async function rankingsPage(enc, wanted = '') {
  const view = $('#view');
  const dummies = enc === 'dummies';
  if (!dummies && (!ENCOUNTERS[enc] || !ENCOUNTERS[enc].health)) enc = RANKED[0][0];
  const spec = sessionStorage.getItem('logs.spec') || 'all';
  const bestOnly = sessionStorage.getItem('logs.best') !== '0';
  let mine = [];
  try { mine = await listReports(); } catch { /* no IndexedDB */ }
  let bracket = null;
  let brackets = [];
  let serverError = null;
  if (dummies) {
    bracket = decodeURIComponent(wanted || '') || sessionStorage.getItem('logs.bracket') || DEFAULT_BRACKET;
    if (!bracketLabel(bracket)) bracket = DEFAULT_BRACKET;
    sessionStorage.setItem('logs.bracket', bracket);
    let theirs = [];
    if (remoteOn()) { try { theirs = await fetchBrackets(); } catch (e) { serverError = e; } }
    // Shortest first, then the fewest targets, the drills last.
    const order = (k) => { const [, d, t, m] = /^(\d+)s-(\d+)t(-m)?/.exec(k); return Number(d) * 10 + Number(t) + (m ? 1e6 : 0); };
    brackets = [...new Set([DEFAULT_BRACKET, bracket, ...mine.filter((s) => s.real && s.bracket).map((s) => s.bracket), ...theirs])]
      .filter(bracketLabel).sort((a, b) => order(a) - order(b));
  }
  const tabs = [...RANKED, ['dummies', { ...ENCOUNTERS.dummies, raid: 'Training' }]];
  view.innerHTML = `
    <nav class="boss-tabs">${tabs.map(([key, e]) => `<a href="#rankings/${key}" class="${key === enc ? 'on' : ''}">${icon(bossIcon(key))}<span>${esc(e.name)}<small>${esc(e.raid || "Onyxia's Lair")}</small></span></a>`).join('')}</nav>
    <section class="card"><div class="card-head"><h2>${esc(ENCOUNTERS[enc].name)}: damage rankings</h2>
      ${dummies ? `<label>Fight <select id="rk-bracket">${brackets.map((b) => `<option value="${esc(b)}"${b === bracket ? ' selected' : ''}>${esc(bracketLabel(b))}</option>`).join('')}</select></label>` : ''}
      <label>Spec <select id="rk-spec"></select></label>
      <label class="inline"><input type="checkbox" id="rk-best"${bestOnly ? ' checked' : ''}> Best per player</label>
      <span class="muted">${dummies
        ? `${remoteOn() ? 'Everyone\'s uploaded fights' : 'Your fights in this browser (no server yet)'} of this length and number of targets, played to the end of the clock.`
        : `${remoteOn() ? 'Everyone\'s uploaded kills' : 'Your kills in this browser (no server yet)'} at full classic health.`}</span></div>
      <div id="rk-table"><p class="muted">Loading…</p></div></section>`;
  if (dummies) $('#rk-bracket').addEventListener('change', (e) => { location.hash = `rankings/dummies?${encodeURIComponent(e.target.value)}`; });
  let rows = mine.filter((s) => s.encounter === enc && s.real && (dummies ? s.bracket === bracket : s.kill));
  if (remoteOn() && !serverError) {
    try {
      const ids = new Set(rows.map((s) => s.id));
      rows = [...rows, ...(await fetchRankings(enc, bracket)).filter((s) => !ids.has(s.id))];
    } catch (e) { serverError = e; }
  }
  if (serverError) view.querySelector('.card-head').insertAdjacentHTML('beforeend', `<span class="bad">Server: ${esc(serverError.message)}</span>`);
  const specs = [...new Map(rows.map((s) => [s.player.spec, s.player.specName])).entries()];
  const sel = $('#rk-spec');
  sel.innerHTML = `<option value="all">All specs</option>${specs.map(([v, n]) => `<option value="${esc(v)}"${v === spec ? ' selected' : ''}>${esc(n)}</option>`).join('')}`;
  sel.addEventListener('change', () => { sessionStorage.setItem('logs.spec', sel.value); rankingsPage(enc); });
  $('#rk-best').addEventListener('change', (e) => { sessionStorage.setItem('logs.best', e.target.checked ? '1' : '0'); rankingsPage(enc); });
  let list = rows.filter((s) => spec === 'all' || s.player.spec === spec).sort((a, b) => b.dps - a.dps);
  if (bestOnly) { const seen = new Set(); list = list.filter((s) => { const k = `${s.player.name}|${s.player.spec}`; if (seen.has(k)) return false; seen.add(k); return true; }); }
  // Rank percent, as a parse: 100 for the top, down to 0 for the last.
  const n = list.length;
  $('#rk-table').innerHTML = n ? `<table class="wcl ranks">
    <thead><tr><th>Rank</th><th>Parse</th><th>Player</th><th>DPS</th><th>Score</th><th title="Externals they got (Power Infusion, Innervate...) and their Recklessness">Externals</th><th>Duration</th><th>Date</th></tr></thead>
    <tbody>${list.map((s, i) => {
      const pct = n === 1 ? 100 : Math.round((100 * (n - 1 - i)) / (n - 1));
      return `<tr class="rep" data-id="${esc(s.id)}"${s.remote ? ' data-remote="1"' : ''}><td class="num">${i + 1}</td><td class="num">${parseCell(pct)}</td>
        <td><div class="who">${icon(s.player.specIcon)}<span><b style="color:${color(s.player.cls)}">${esc(s.player.name)}</b><small>${esc(s.player.specName)}</small></span></div></td>
        <td class="num"><b>${fmt(s.dps, 1)}</b></td><td class="num">${parseCell(s.parse)}</td><td>${externalsCell(s.externals)}</td><td>${fmtTime(s.duration)}</td><td class="muted">${esc(fmtDate(s.when))}</td></tr>`;
    }).join('')}</tbody></table>
    <p class="muted">Parse: the share of the ranked ${spec === 'all' ? 'players' : 'players of this spec'} you beat (100 is the top). Score: the fight against the wowsims sim on the same setup, as in the game.</p>`
    : dummies ? `<p class="muted">No training dummies fights of ${esc(bracketLabel(bracket))} yet. In Numen Gym, fight the training dummies on the clock (Fight and Targets on the bar) and play it to the end: it is ranked here against fights of the same length and number of targets.</p>`
    : '<p class="muted">No kills of this boss at its full classic health yet. In Numen Gym, a group always fights it at its real health; alone, turn on "Classic bosses at their real health" in Settings → Fight.</p>';
  bindRows($('#rk-table'));
}

// ---- the router ----------------------------------------------------------------------------------

function route() {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
  const [page, arg] = path.split('/');
  document.querySelectorAll('.top nav a').forEach((a) => a.classList.toggle('on', a.dataset.page === (page || 'reports') || (page === 'report' && a.dataset.page === 'reports')));
  window.scrollTo(0, 0);
  if (page === 'report' && arg) reportPage(decodeURIComponent(arg), query === 'remote');
  else if (page === 'rankings') rankingsPage(arg, query);
  else reportsPage();
}
$('#server-state').textContent = remoteOn() ? 'Connected' : 'Local only';
$('#server-state').classList.toggle('on', remoteOn());
window.addEventListener('hashchange', route);
importFromOldAddress().then(route); // arriving from the old address with its saved data first (moved-import.js)
