// Hyjal Summit's bosses after Bandalar, as data: world/hyjal.js runs them, world/hyjal-bodies.js builds their looks.
//
// The numbers are measured from one raid of twenty on Warcraft Logs, 21 December 2026, after the 16 December nerf
// (https://forever.warcraftlogs.com/reports/raXtC4hGm6RcdPyQ), one kill of each: health is the damage the raid did to
// them, times are seconds from the pull (or from the start of a phase) and damage is before armor and resistances. What
// each ability does, where the log cannot tell, is from Warcraft Tavern's guides
// (https://www.warcrafttavern.com/forever/guides/hyjal-summit/) and https://warcraft.wiki.gg/wiki/Hyjal_Summit_(instance).
// One kill is one sample: a boss's timers can vary more than these do.
//
// APPROX, everywhere here: the reach of cones, circles and pools and how long pools last (a log has no floor plan); how
// long the raid you do not see takes to kill an add (`kills`, from how long they lived in the log); melee swing speeds
// (from the gaps between his blows, which parries and Thunder Clap change). Anything else guessed says APPROX beside it.
//
// melee: his blow before the attack power a boss adds to it, as BANDALAR_MELEE in encounter.js: the log's average blow
// under the raid's Demoralizing Shout, over what the engine makes of a minimum of 1 (0.79).
const swing = (average, speed) => ({ min: Math.round(average * 0.79), speed });
const deg = (a) => (a * Math.PI) / 180;
// Pools and bursts by what they are made of.
const POISON = 0x7adf4a, SHADOW = 0x9a5cff, ARCANE = 0x9ab8ff, FEL = 0x8aff3a, FROST = 0x7ad8ff, STORM = 0x9ae0ff, WIND = 0xd8f0e0;

// Every target of an encounter past the boss, in order: his mates, then each slot of the pack.
export const hyjalAdds = (def) => [...(def.mates || []), ...(def.pack || []).flatMap((g) => Array.from({ length: g.slots }, () => g))];

const boss = (def) => {
  const adds = hyjalAdds(def);
  // names: a name for each slot of a group.
  const names = adds.map((g, i) => (g.names ? g.names[i - adds.indexOf(g)] : g.name));
  return { raid: 'Hyjal Summit', gameZone: 'hyjalSummit', boss: 'hyjal', adds: adds.length, addName: names, ...def };
};

export const HYJAL_BOSSES = {
  // ---- The Undergrove ------------------------------------------------------------------------------------------------
  gloomlurker: boss({
    name: 'Old Gloomlurker', lair: 'undergrove', health: 1428900, melee: swing(3320, 2), body: 'gloomlurker',
    companions: [{ key: 'fog1', body: 'foglurker', at: [-15, -20], faces: 2.4 }, { key: 'fog2', body: 'foglurker', at: [-10, -23], faces: 2.8 }],
    pack: [{ key: 'horror', name: 'Mist-Forgotten Horror', body: 'horror', slots: 2, health: 39416, kills: 30, role: 'stay', skull: true, color: SHADOW, info: 'writhingAgony',
      does: { name: 'Writhing Agony', every: 3, amount: 343, count: 'all', school: 'nature' } }],
    mechanics: {
      gruesomeWail: { kind: 'nova', name: 'Gruesome Wail', times: [20.6, 41.2, 58.3, 77.7, 95.9, 116.6, 134.8], every: 19, cast: 0, amount: 1507, school: 'physical' },
      beseech: { kind: 'summon', name: 'Beseech the Mists', first: 33.4, every: 43.7, cast: 3, adds: { horror: 1 }, call: ['KILL THE HORROR', 'adds'] },
      mournfulBlow: { kind: 'strike', on: 'tank', name: 'Mournful Blow', first: 35.2, every: 35.2, cast: 0, amount: 6475, knockback: 10 },
    },
    info: {
      gruesomeWail: { name: 'Gruesome Wail', icon: 'spell_shadow_deathscream' }, beseech: { name: 'Beseech the Mists', icon: 'ability_vanish' },
      mournfulBlow: { name: 'Mournful Blow', icon: 'ability_kick' }, writhingAgony: { name: 'Writhing Agony', icon: 'spell_warlock_soulburn' }, mist: { name: 'Unnerving Mist', icon: 'ability_monk_renewingmists' },
    },
    journal: [
      ['gruesomeWail', 'Every 17 to 21 sec, first at 21 sec', '1,507 Physical damage to the whole raid. Nothing to dodge: be healthy for it.'],
      ['beseech', 'Every 44 sec, first at 30 sec', 'A 3 sec cast that brings a Mist-Forgotten Horror out of the mist (39,416 health). Turn to it at once.'],
      ['writhingAgony', 'While a Horror lives', 'The Horror channels 343 Nature damage every 3 sec on the whole raid until it is dead.'],
      ['mournfulBlow', 'Every 35 sec', '6,475 Physical damage to the tank, who is thrown back.'],
      ['mist', 'Always', 'He is fought in shallow water under a low mist that hides whoever is far away. His Foglurkers are held off to the side by the second tank and left alone.'],
    ],
    description: 'Old Gloomlurker: a lurker of the mist in the Undergrove\'s shallows. Gruesome Wail hits the whole raid; when he Beseeches the Mists, kill the Horror that comes before its Writhing Agony wears the healers down.',
  }),
  // Two lives of Gharalis with Kathris in between, one health pool for the fight: 600,138 of his, 247,676 of hers (to
  // 60%), 600,223 of his again, 135,820 of hers (to 38%).
  gharalis: boss({
    name: 'Gharalis the Abyssal', lair: 'undergrove', waterAt: 27, health: 1583857, melee: swing(3433, 1.5), body: 'gharalis',
    phases: [
      { key: 'beast', form: 'gharalis', until: 0.621 },
      { key: 'ghost', form: 'kathris', title: 'Kathris', until: 0.4647, melee: swing(3585, 2), say: 'Kathris rises from Gharalis\'s corpse!', color: ARCANE },
      { key: 'possessed', form: 'gharalis', title: 'Gharalis the Abyssal', until: 0.0858, takes: 1.2, melee: swing(3433 * 1.05, 1.5), say: 'Kathris possesses Gharalis!', color: SHADOW },
      { key: 'flees', form: 'kathris', title: 'Kathris', melee: swing(3585, 2), color: ARCANE },
    ],
    mechanics: {
      rottingSpit: { kind: 'patch', name: 'Rotting Spit', phase: ['beast', 'possessed'], first: { beast: 11.5, possessed: 6.2 }, every: 17.5, cast: 3, radius: 5, duration: 10, tick: 2, amount: 1896, then: 1064, spots: 2, school: 'shadow', color: SHADOW },
      boilingScream: { kind: 'strike', on: 'all', name: 'Boiling Scream', phase: ['beast', 'possessed'], first: { beast: 14.2, possessed: 11.3 }, every: 34, cast: 2, amount: 1072, bleed: true, dot: { amount: 208, tick: 2, duration: 30 } },
      reekingMiasma: { kind: 'strike', on: 'raid', count: 3, you: 0.4, name: 'Reeking Miasma', phase: ['beast', 'possessed'], first: { beast: 14.6, possessed: 8 }, every: 18.8, cast: 0, school: 'nature', color: POISON, tip: 'into the water', call: ['INTO THE WATER', 'move'],
        dot: { amount: 343, tick: 2, duration: 14, near: 8, wash: [3, 7.5] } }, // duration: APPROX, nobody sat it out
      viciousBite: { kind: 'strike', on: 'tank', name: 'Vicious Bite', phase: ['beast', 'possessed'], first: { beast: 20.6, possessed: 6.8 }, every: 21, cast: 0, amount: 7384, bleed: true, dot: { amount: 1021, tick: 2, duration: 20 } },
    },
    info: {
      rottingSpit: { name: 'Rotting Spit', icon: 'spell_yorsahj_bloodboil_purple' }, boilingScream: { name: 'Boiling Scream', icon: 'ability_ironmaidens_corruptedblood' },
      reekingMiasma: { name: 'Reeking Miasma', icon: 'ability_creature_poison_01' }, viciousBite: { name: 'Vicious Bite', icon: 'ability_racial_cannibalize' },
      possession: { name: 'Unstable Possession', icon: 'ui_darkshore_warfront_horde_banshee' },
    },
    journal: [
      ['reekingMiasma', 'Every 19 sec, first at 15 sec', 'Three raiders slow down and reek: 343 Nature damage every 2 sec to them and to everyone within 8 yards. It washes off in the water around the platform: run there.'],
      ['rottingSpit', 'Every 17 sec, first at 9 sec', 'Purple spit lands under raiders after a 3 sec cast: 1,896 Shadow damage, then 1,064 every 2 sec in the pool. Step out.'],
      ['boilingScream', 'Every 34 sec, first at 12 sec', '1,072 Physical damage to the whole raid after a 2 sec cast, then 208 every 2 sec for 30 sec.'],
      ['viciousBite', 'Every 21 sec', '7,384 Physical damage to the tank, then 1,021 every 2 sec for 20 sec.'],
      ['possession', 'When he falls', 'Kathris comes out of his body. At 60% of her own health she possesses him: he stands up again, hits 5% harder and takes 20% more damage. Kill him a second time and chase her off.'],
    ],
    description: 'Gharalis the Abyssal, twice: kill him, fight Kathris until she takes his body back, kill him again, then drive her off. Take Reeking Miasma to the water\'s edge and get out of Rotting Spit.',
  }),
  // She starts at 38% of her health: health is what was left of it.
  kathris: boss({
    name: 'Kathris the Haunted', lair: 'undergrove', health: 1300317, melee: swing(4743, 2), body: 'kathris',
    pack: [{ key: 'soul', name: 'Fragmented Soul', body: 'soul', slots: 10, health: 9258, kills: 14, role: 'walk', speed: 1.7, skull: true, color: SHADOW, info: 'malady',
      reached: { name: 'Malady', ticks: 3, tick: 2, amount: 687, school: 'shadow' } }],
    mechanics: {
      soulTether: { kind: 'summon', name: 'Soul Tether', at: [0.828, 0.552, 0.276], cast: 3, delay: 5, adds: { soul: 5 }, counts: [5, 8, 10], call: ['KILL THE SOULS', 'adds'] },
      soulRip: { kind: 'strike', on: 'raid', count: 8, name: 'Fractured Soul', at: [0.828, 0.552, 0.276], cast: 0, quiet: true, school: 'shadow', color: SHADOW, dot: { tick: 5, duration: 5, burst: { radius: 5, amount: 2054 } } },
      shadowVent: { kind: 'train', on: 'zone', name: 'Shadow Vent', at: [0.828, 0.552, 0.276], cast: 0, quiet: true, delay: 11, ticks: 7, tick: 3, school: 'shadow', zone: { radius: 4, duration: 6, tick: 2, amount: 671, color: SHADOW } },
      shroudingBolt: { kind: 'strike', on: 'tank', name: 'Shrouding Bolt', times: [7.3, 29.1, 111.9], every: 40, cast: 1.5, amount: 3652, school: 'shadow' },
      shriek: { kind: 'interrupt', name: 'Shriek', times: [10.2, 32, 69.9], every: 40, cast: 2, raidKick: 0.95, stops: true },
      torturedMind: { kind: 'strike', on: 'raid', count: 5, name: 'Tortured Mind', first: 15.5, cast: 0, amount: 1729, school: 'shadow' },
      haunt: { kind: 'train', name: 'Haunt', times: [21.8, 114.1], cast: 1.5, delay: 1, ticks: 3, tick: 2, amount: 779, channel: 5, school: 'shadow', color: SHADOW, call: ['RAID DAMAGE', 'A O E'] },
      auraOfFear: { kind: 'strike', on: 'raid', count: 1, you: 0.12, name: 'Aura of Fear', times: [49, 57, 60, 88, 104, 108, 138, 143], every: 11, cast: 0, amount: 635, school: 'shadow', fear: 3, dot: { amount: 635, tick: 2, duration: 3 } },
    },
    info: {
      soulTether: { name: 'Soul Tether', icon: 'inv_shadowflame_orb' }, soulRip: { name: 'Fractured Soul', icon: 'inv_shadowflame_debuff' }, shadowVent: { name: 'Shadow Vent', icon: 'ability_rogue_envelopingshadows' },
      shroudingBolt: { name: 'Shrouding Bolt', icon: 'spell_shadow_shadowbolt' }, shriek: { name: 'Shriek', icon: 'spell_shadow_deathsembrace' }, torturedMind: { name: 'Tortured Mind', icon: 'spell_shadow_possession' },
      haunt: { name: 'Haunt', icon: 'ability_warlock_haunt' }, auraOfFear: { name: 'Aura of Fear', icon: 'spell_shadow_possession' }, malady: { name: 'Malady', icon: 'ability_rogue_envelopingshadows' },
    },
    journal: [
      ['soulTether', 'At 30%, 20% and 10% (83%, 55% and 28% of her bar here)', 'Tears souls out of 5, then 8, then 10 raiders. 5 sec later each takes 2,054 Shadow damage and a Fragmented Soul (9,258 health) starts walking to her from the edge: kill them all.'],
      ['malady', 'When a soul reaches her', '687 Shadow damage every 2 sec to the whole raid, three times, for every one of them.'],
      ['shadowVent', 'After each Soul Tether', 'Shadow wells up from the ground: 671 Shadow damage every 2 sec while you stand in it.'],
      ['shriek', 'At 8, 30 and 68 sec', 'A 2 sec cast: interrupt it. If it goes through, it cuts your cast off (the 6 sec silence after it is not simulated).'],
      ['haunt', 'At 20 and 113 sec', '779 Shadow damage every 2 sec to the whole raid, three times.'],
      ['shroudingBolt', 'At 7, 29 and 112 sec', '3,652 Shadow damage to the tank.'],
      ['torturedMind', 'At 16 sec', '1,729 Shadow damage to about five raiders.'],
      ['auraOfFear', 'From 49 sec', 'A raider runs in fear for 3 sec and takes 635 Shadow damage every 2 sec.'],
    ],
    description: 'Kathris the Haunted: a damage race. At each Soul Tether, souls walk to her from the edge of the room: kill every one before it gets there. Interrupt Shriek, and keep out of Shadow Vents.',
  }),

  // ---- The Verdant Labyrinth ---------------------------------------------------------------------------------------------
  ancientOfDecay: boss({
    name: 'Ancient of Decay', lair: 'verdantLabyrinth', health: 1027826, melee: swing(4550, 3), body: 'ancient',
    mechanics: {
      putridStrike: { kind: 'strike', on: 'tank', name: 'Putrid Strike', times: [7.6, 22.2, 36.3, 47.7, 58.7, 72, 84.2], every: 12.8, cast: 0, amount: 11164 },
      mycosis: { kind: 'strike', on: 'raid', count: 2, you: 0.25, name: 'Mycosis', times: [10.9, 35.2, 50.1, 64.7, 85], every: 16, cast: 0, school: 'nature', dot: { amount: 186, tick: 2, duration: 20, dispel: [5, 12] } },
      rottingBreath: { kind: 'cleave', name: 'Rotting Breath', times: [16.1, 34.4, 53.8, 69.6, 86.2], every: 17.5, cast: 1.5, radius: 20, halfAngle: deg(35), amount: 3163, school: 'nature' }, // cast: APPROX, the log has it instant
      putrefaction: { kind: 'train', on: 'mushroom', name: 'Putrefaction', times: [26.4, 76.2], every: 49.8, cast: 0, delay: 1, ticks: 8, tick: 1, channel: 8, school: 'nature', call: ['KEEP MOVING', 'move'], mushroom: { radius: 4, fuse: 5, amount: 1957 } },
    },
    info: {
      putridStrike: { name: 'Putrid Strike', icon: 'ability_smash' }, mycosis: { name: 'Mycosis', icon: 'inv_mushroom_09' }, rottingBreath: { name: 'Rotting Breath', icon: 'spell_deathknight_necroticplague' },
      putrefaction: { name: 'Putrefaction', icon: 'ability_creature_poison_06' },
    },
    journal: [
      ['putrefaction', 'Every 50 sec, first at 26 sec', 'For 8 sec mushrooms sprout under the raid, one a second. Each goes off 5 sec later for 1,957 Nature damage on everyone within 4 yards. Keep moving, and not back through them.'],
      ['rottingBreath', 'Every 16 to 19 sec, first at 15 sec', '3,163 Nature damage to everyone in front of him. Stand behind him.'],
      ['putridStrike', 'Every 11 to 15 sec, first at 8 sec', '11,164 Physical damage to the tank.'],
      ['mycosis', 'Every 15 to 24 sec, first at 11 sec', 'A disease on a few raiders: 186 Nature damage every 2 sec until a healer takes it off.'],
    ],
    description: 'Ancient of Decay: a walking tree gone rotten. Stay out of his front (Rotting Breath), and during Putrefaction keep moving: mushrooms sprout under your feet and burst 5 sec later.',
  }),
  // Vaelorian, Basaltus and Astraea take turns: the log's shares of their health together at each change. One target here
  // that becomes the next one; in the raid two of them overlap for a few seconds.
  battalion: boss({
    name: 'Time-Lost Battalion', lair: 'verdantLabyrinth', health: 1443189, melee: swing(3351, 1.5), body: 'vaelorian',
    phases: [
      { key: 'v1', form: 'vaelorian', title: 'Vaelorian', until: 0.798 },
      { key: 'b1', form: 'basaltus', title: 'Basaltus', until: 0.578, melee: swing(6182, 2), say: 'Basaltus the Colossus joins the fight!' },
      { key: 'a1', form: 'astraea', title: 'Astraea', until: 0.4, melee: swing(2570, 2), say: 'Astraea, the Spritewing Matriarch joins the fight!' },
      { key: 'v2', form: 'vaelorianDemon', title: 'Vaelorian', until: 0.265, say: 'Vaelorian returns, a demon!', color: FEL },
      { key: 'b2', form: 'basaltus', title: 'Basaltus', until: 0.119, melee: swing(6182, 2), say: 'Basaltus returns!' },
      { key: 'a2', form: 'astraea', title: 'Astraea', melee: swing(2570, 2), say: 'Astraea returns!' },
    ],
    pack: [
      { key: 'archer', name: 'Archer', body: 'archer', slots: 2, health: 8991, kills: 12, role: 'stay', info: 'arrow', does: { name: 'Time-Lost Arrow', every: 2.4, amount: 533, count: 1 } },
      { key: 'huntress', name: 'Huntress', body: 'huntress', slots: 1, health: 18516, kills: 18, role: 'boss', speed: 7, info: 'glaive', does: { name: 'Glaive', every: 7.5, amount: 1105, count: 3 } },
      { key: 'dryad', name: 'Dryad', body: 'dryad', slots: 1, health: 18516, kills: 18, role: 'stay', info: 'poisonSpear', first: 2, does: { name: 'Poison Spear', every: 13, amount: 1087, count: 6, school: 'nature' } },
      { key: 'sapling', name: 'Treant Sapling', body: 'sapling', slots: 1, health: 8991, kills: 8, role: 'boss', speed: 6 },
    ],
    mechanics: {
      firstWave: { kind: 'summon', name: 'Reinforcements', times: [22], cast: 0, adds: { archer: 1, huntress: 1 }, call: ['ADDS', 'adds'] },
      secondWave: { kind: 'summon', name: 'Reinforcements', times: [83], cast: 0, adds: { archer: 1, dryad: 1, sapling: 1 }, call: ['ADDS', 'adds'] },
      thirdWave: { kind: 'summon', name: 'Reinforcements', times: [141], cast: 0, adds: { archer: 2, huntress: 1 }, call: ['ADDS', 'adds'] },
      chaosBrand: { kind: 'strike', on: 'tank', name: 'Chaos Brand', phase: ['v1', 'v2'], first: 6, every: 15.8, cast: 0, school: 'fire', dot: { amount: 687, tick: 2, duration: 8, zone: { name: 'Fel Fire', radius: 4, duration: 12, tick: 2, amount: 1031, color: FEL } } },
      felKindling: { kind: 'strike', on: 'raid', count: 4.5, you: 0.35, name: 'Fel Kindling', phase: ['v1', 'v2'], first: { v1: 12.4, v2: 14 }, every: 30, cast: 1.5, school: 'fire', tip: 'get away from everyone', call: ['MOVE OUT', 'move out'], dot: { amount: 344, tick: 2, duration: 10, dispel: [1.3, 7.7], near: 8, nearAmount: 515 } },
      curse: { kind: 'strike', on: 'raid', count: 1, you: 0.25, name: 'Curse of the Mountain', phase: ['b1', 'b2'], first: 2, every: 17, cast: 0, dot: { tick: 5, duration: 5, dispel: [1.7, 5], roots: true } },
      boulderToss: { kind: 'patch', name: 'Boulder Toss', phase: ['b1', 'b2'], first: 14, every: 24.2, cast: 2, radius: 4, duration: 0.5, tick: 1, amount: 3209, spots: 2, color: 0xc8a878 },
      avalanche: { kind: 'nova', name: 'Avalanche Wave', phase: ['b1', 'b2'], first: 31, every: 40, cast: 4, amount: 1007, knockback: 5 },
      phasicRend: { kind: 'strike', on: 'tank', name: 'Phasic Rend', phase: ['a1', 'a2'], first: { a1: 5, a2: 2 }, every: 10, cast: 0, amount: 865, school: 'arcane', color: ARCANE, dot: { tick: 10, duration: 10, burst: { radius: 60, amount: 871 } } },
      arcaneBloom: { kind: 'strike', on: 'raid', count: 1.5, you: 0.35, name: 'Arcane Bloom', phase: ['a1', 'a2'], first: { a1: 18, a2: 6.6 }, every: 30, cast: 0, school: 'arcane', color: ARCANE, tip: 'get away from everyone', call: ['MOVE OUT', 'move out'], dot: { tick: 5, duration: 5, burst: { radius: 8, amount: 2977 } } },
      aegis: { kind: 'shield', name: 'Prismatic Aegis', phase: ['a1', 'a2'], first: 29, every: 40, cast: 0, absorb: 60000, duration: 6.4, color: 0xffa8f0 }, // absorb: APPROX, the raid's damage over the time it held
      aegisPools: { kind: 'train', on: 'zone', name: 'Prismatic Aegis', phase: ['a1', 'a2'], first: 29, every: 40, cast: 0, quiet: true, delay: 1, ticks: 3, tick: 2, school: 'arcane', zone: { radius: 5, duration: 6, tick: 2, amount: 2238, color: 0xffa8f0 } },
    },
    info: {
      firstWave: { name: 'Reinforcements', icon: 'ability_searingarrow' }, secondWave: { name: 'Reinforcements', icon: 'ability_throw' }, thirdWave: { name: 'Reinforcements', icon: 'ability_upgrademoonglaive' },
      chaosBrand: { name: 'Chaos Brand', icon: 'ability_demonhunter_fierybrand' }, felKindling: { name: 'Fel Kindling', icon: 'spell_fire_felimmolation' }, curse: { name: 'Curse of the Mountain', icon: 'spell_nature_stranglevines' },
      boulderToss: { name: 'Boulder Toss', icon: 'inv_stone_14' }, avalanche: { name: 'Avalanche Wave', icon: 'spell_shaman_earthquake' }, phasicRend: { name: 'Phasic Rend', icon: 'inv_jewelcrafting_90_reagent_purple' },
      arcaneBloom: { name: 'Arcane Bloom', icon: 'spell_mage_arcaneorb' }, aegis: { name: 'Prismatic Aegis', icon: 'spell_arcane_arcaneresilience' }, aegisPools: { name: 'Prismatic Aegis', icon: 'spell_arcane_arcanetorrent' },
      arrow: { name: 'Time-Lost Arrow', icon: 'ability_searingarrow' }, glaive: { name: 'Glaive', icon: 'ability_upgrademoonglaive' }, poisonSpear: { name: 'Poison Spear', icon: 'ability_throw' },
    },
    journal: [
      ['firstWave', 'At 22, 83 and 141 sec', 'Two or three of the battalion join in: Archers (8,991 health), a Huntress or a Dryad (18,516) and a Treant Sapling. Kill them.'],
      ['chaosBrand', 'Vaelorian, every 16 sec', '687 Fire damage every 2 sec to the tank for 8 sec, then it leaves Fel Fire on the ground: 1,031 every 2 sec in it.'],
      ['felKindling', 'Vaelorian, 12 sec in', 'Four or five raiders burn for 344 Fire damage every 2 sec, and everyone within 8 yards of them for 515. Get away from the others until it is dispelled.'],
      ['curse', 'Basaltus, every 17 sec', 'Roots a raider for up to 5 sec, until the curse is taken off.'],
      ['boulderToss', 'Basaltus, every 24 sec', 'A boulder where you stand after a 2 sec cast: 3,209 Physical damage. Step out of the circle.'],
      ['avalanche', 'Basaltus, 31 sec in', '1,007 Physical damage to the whole raid after a 4 sec cast, and everyone is thrown back.'],
      ['phasicRend', 'Astraea, every 10 sec', '865 Arcane damage to the tank. 10 sec later it tears open: 871 to the whole raid.'],
      ['arcaneBloom', 'Astraea, 18 sec in', 'A raider or two carry it for 5 sec, then it bursts for 2,977 Arcane damage on everyone within 8 yards.'],
      ['aegis', 'Astraea, 29 sec in', 'A shield that absorbs damage for 6 sec, with pools of light around you: 2,238 Arcane damage every 2 sec in them.'],
    ],
    description: 'The Time-Lost Battalion: Vaelorian the Sightless, Basaltus the Colossus and Astraea the Spritewing Matriarch, one after the other and then all again. Kill the reinforcements, take Fel Kindling and Arcane Bloom away from the others.',
  }),
  // She fights while he circles overhead, then he lands and she kneels, then she rides him. Their health is one.
  sylvestris: boss({
    name: 'Sylvestris Dusksong', lair: 'verdantLabyrinth', health: 1980455, melee: swing(1447, 1.2), body: 'sylvestris', // melee: her Shoot on the tank
    phases: [
      { key: 'hunt', form: 'sylvestris', title: 'Sylvestris Dusksong', until: 0.78 },
      { key: 'storm', form: 'stormwraith', title: 'Stormwraith', until: 0.58, melee: swing(3740, 1.9), say: 'Stormwraith lands! Sylvestris kneels in prayer.', color: STORM },
      { key: 'ride', form: 'stormwraithRidden', title: 'Sylvestris and Stormwraith', melee: swing(3740, 1.9), say: 'Sylvestris mounts Stormwraith!', color: STORM },
    ],
    companions: [{ key: 'above', body: 'stormwraith', phase: 'hunt', circle: 20, up: 12, at: [0, 0] }, { key: 'kneels', body: 'sylvestrisKneeling', phase: 'storm', at: [0, -15] }],
    mechanics: {
      chargedShot: { kind: 'strike', on: 'tank', name: 'Charged Shot', phase: ['hunt', 'ride'], first: { hunt: 17.2, ride: 17.3 }, every: 18, cast: 4, amount: 9303 },
      ricochet: { kind: 'strike', on: 'raid', count: 7, name: 'Ricochet', phase: ['hunt', 'ride'], first: { hunt: 12.8, ride: 11.7 }, every: 10.5, cast: 2, amount: 1340 },
      rainOfArrows: { kind: 'train', on: 'zone', name: 'Rain of Arrows', phase: ['hunt', 'ride'], first: { hunt: 25, ride: 27.8 }, every: 25, cast: 0, delay: 0.5, ticks: 3, tick: 1, call: ['MOVE', 'move'], zone: { radius: 5, duration: 5, tick: 2, amount: 2062, color: 0xffd890 } },
      ruination: { kind: 'strike', on: 'raid', count: 5, name: 'Ruination', phase: ['storm', 'ride'], first: { storm: 11.9, ride: 8.5 }, every: 32.5, cast: 0, school: 'shadow', dot: { tick: 2, duration: 15, dispel: [0.9, 6.8] } }, // its damage never showed: always dispelled first
      rupture: { kind: 'strike', on: 'tank', name: 'Rupture', phase: ['storm', 'ride'], first: { storm: 11.9, ride: 0.5 }, every: 11.5, cast: 0, amount: 934, bleed: true, dot: { amount: 934, tick: 2, duration: 10 } },
      stormLeap: { kind: 'stomp', name: 'Storm Leap', phase: ['storm', 'ride'], first: { storm: 13.4, ride: 8.6 }, every: 16.3, cast: 0.3, radius: 10, amount: 1954, school: 'nature' },
      lightningAura: { kind: 'pulse', name: 'Lightning Aura', phase: 'ride', first: 2.5, tick: 2.5, amount: 186, school: 'nature' },
    },
    info: {
      chargedShot: { name: 'Charged Shot', icon: 'ability_hunter_zenarchery' }, ricochet: { name: 'Ricochet', icon: 'inv_ability_darkrangerhunter_blackarrow' }, rainOfArrows: { name: 'Rain of Arrows', icon: 'inv_ammo_arrow_01' },
      ruination: { name: 'Ruination', icon: 'ability_creature_cursed_03' }, rupture: { name: 'Rupture', icon: 'ability_druid_ravage' }, stormLeap: { name: 'Storm Leap', icon: 'ability_thunderking_thunderstruck' }, lightningAura: { name: 'Lightning Aura', icon: 'spell_nature_lightning' },
    },
    journal: [
      ['ricochet', 'Sylvestris, every 11 sec', 'An arrow that jumps through the raid after a 2 sec cast: 1,340 Physical damage to about seven raiders.'],
      ['chargedShot', 'Sylvestris, every 14 to 21 sec', '9,303 Physical damage to the tank after a 4 sec cast.'],
      ['rainOfArrows', 'Sylvestris, every 25 sec', 'Arrows rain on circles around you for 5 sec: 2,062 Physical damage every 2 sec in them. Walk out.'],
      ['stormLeap', 'Stormwraith, every 16 sec', 'He leaps, all but at once: 1,954 Nature damage within 10 yards of him.'],
      ['ruination', 'Stormwraith, every 33 sec', 'A curse on about five raiders, taken off within a few seconds.'],
      ['rupture', 'Stormwraith, every 11 sec', 'The tank bleeds for 934 every 2 sec, 10 sec.'],
      ['lightningAura', 'Once she rides him', '186 Nature damage every 2.5 sec to the whole raid.'],
    ],
    description: 'Sylvestris Dusksong and Stormwraith, on one health pool: she shoots while the hippogryph circles overhead; at 78% he lands and she kneels; at 58% she climbs on his back and both fight on. Walk out of Rain of Arrows.',
  }),

  // ---- The Southern Peaks ------------------------------------------------------------------------------------------------
  anara: boss({
    name: 'Anara Chillwind', lair: 'southernPeaks', health: 1159124, melee: swing(3780, 2), body: 'anara',
    phases: [
      { key: 'lunar', form: 'anara', until: 0.4 },
      { key: 'bulwark', lasts: 11.3, say: 'Anara raises her Astral Bulwark!' },
      { key: 'umbral', say: 'The moon goes dark: the Umbral phase!' },
    ],
    mechanics: {
      lunarMark: { kind: 'strike', on: 'raid', count: 3, you: 0.45, name: 'Lunar Mark', phase: 'lunar', times: [15.1, 37, 61.3], every: 24, cast: 1.5, amount: 702, school: 'arcane', color: ARCANE, tip: 'run out with it', call: ['MOVE OUT', 'move out'],
        dot: { amount: 702, tick: 2, duration: 8, dispel: [2.3, 7.9], zone: { name: 'Collapsing Star', radius: 6, duration: 20, tick: 2, amount: 515, color: ARCANE } } },
      lunarFire: { kind: 'strike', on: 'tank', name: 'Lunar Fire', phase: 'lunar', first: 9.9, every: 32.8, cast: 1.5, amount: 2400, school: 'arcane', color: ARCANE, dot: { tick: 3, duration: 2.7, burst: { name: 'Lunar Expulsion', radius: 20, amount: 2971 } } },
      starfall: { kind: 'patch', name: 'Starfall', phase: 'lunar', times: [20.6, 40.4, 58.7], every: 19, cast: 2.5, radius: 4, duration: 0.5, tick: 1, amount: 2475, spots: 6, school: 'arcane', color: ARCANE },
      bulwark: { kind: 'shield', name: 'Astral Bulwark', phase: 'bulwark', first: 0.1, cast: 0, absorb: 138000, duration: 11.3, color: ARCANE }, // absorb: APPROX, what the raid did a second elsewhere in the fight over the time it held
      lunarCascade: { kind: 'train', name: 'Lunar Cascade', phase: 'bulwark', first: 2.2, cast: 1, delay: 4, ticks: 3, tick: 3, amount: 1487, knockback: 6, channel: 9, school: 'arcane', color: ARCANE, call: ['RAID DAMAGE, KNOCKBACK', 'A O E'] },
      umbralMark: { kind: 'strike', on: 'raid', count: 3, you: 0.45, name: 'Umbral Mark', phase: 'umbral', first: 7.6, every: 23, cast: 1.5, school: 'shadow', color: SHADOW, tip: 'run out with it', call: ['MOVE OUT', 'move out'],
        dot: { amount: 1211, tick: 3, duration: 8, dispel: [4.7, 5.6], zone: { name: 'Umbral Collapse', radius: 6, duration: 20, tick: 2, amount: 517, color: SHADOW } } },
      umbralFire: { kind: 'strike', on: 'tank', name: 'Umbral Fire', phase: 'umbral', first: 17.3, every: 32.8, cast: 1.5, amount: 2400, school: 'shadow', color: SHADOW, dot: { tick: 3, duration: 2.7, burst: { name: 'Umbral Expulsion', radius: 20, amount: 2971 } } }, // damage: APPROX, Lunar Fire's; the raid dodged it
    },
    info: {
      lunarMark: { name: 'Lunar Mark', icon: 'spell_nature_moonglow' }, lunarFire: { name: 'Lunar Fire', icon: 'spell_nature_starfall' }, starfall: { name: 'Starfall', icon: 'ability_druid_starfall' }, bulwark: { name: 'Astral Bulwark', icon: 'spell_arcane_arcaneresilience' },
      lunarCascade: { name: 'Lunar Cascade', icon: 'spell_arcane_starfire' }, umbralMark: { name: 'Umbral Mark', icon: 'artifactability_balancedruid_newmoon' }, umbralFire: { name: 'Umbral Fire', icon: 'spell_shadow_shadowworddominate' }, singularity: { name: 'Singularity', icon: 'inv_engineering_90_blackhole' },
    },
    journal: [
      ['lunarMark', 'Lunar phase, at 14, 36 and 60 sec', 'Three raiders are marked: 702 Arcane damage every 2 sec until dispelled, then a Collapsing Star stays where they stood (515 every 2 sec). Marked: run out, so that it is not in everyone\'s way.'],
      ['lunarFire', 'Lunar phase, every 33 sec', '2,400 Arcane damage to the tank. When it is dispelled, about 3 sec later, it bursts for 2,971 on everyone within 20 yards of the tank: get back.'],
      ['starfall', 'Lunar phase, every 19 sec', 'Stars fall on circles under the raid after a 2.5 sec cast: 2,475 Arcane damage.'],
      ['bulwark', 'At 40% (the raid\'s mana drain ends the phase sooner or later)', 'A shield that absorbs what you do for up to 11 sec while she channels.'],
      ['lunarCascade', 'Under the Bulwark', '1,487 Arcane damage to the whole raid three times, 3 sec apart, each throwing you back.'],
      ['umbralMark', 'Umbral phase', 'As the Lunar Mark, in Shadow: it leaves an Umbral Collapse.'],
      ['umbralFire', 'Umbral phase', 'As Lunar Fire, in Shadow.'],
      ['singularity', 'At the end of a long Umbral phase', 'Pulls everyone to her and kills whoever reaches the middle. Not simulated: the raid the numbers come from killed her before it.'],
    ],
    description: 'Anara Chillwind, Priestess of the Eclipse, in her moonwell: marked, run out so that the star it leaves is out of the way; stand back when the tank has Lunar Fire; hold on through Lunar Cascade\'s three knockbacks.',
  }),
  // The bear Ala'ro is healed by the raid's healers while the Huntresses hold the raid; then the Elder can be hurt.
  minderel: boss({
    name: 'Elder Minderel', lair: 'southernPeaks', health: 914496, melee: swing(3846, 2), body: 'minderel',
    phases: [
      { key: 'guarded', form: 'minderel', clears: 'huntress', takes: 0.01, stunned: true },
      { key: 'freed', say: "Ala'ro is healed: Elder Minderel's thorns fall away!", color: 0xc8ff8a },
    ],
    companions: [{ key: 'alaro', body: 'alaro', at: [0, -16] }],
    pack: [
      { key: 'huntress', name: 'Huntress Sylandris', names: ['Huntress Sylandris', 'Huntress Aelandra'], body: 'huntress', slots: 2, health: 251486, kills: 75, role: 'boss', speed: 7, skull: true, start: [[-7, 5], [-9, 0]], info: 'glaive', does: { name: 'Glaive', every: 4.8, amount: 1270, count: 1 } },
      { key: 'sentinel', name: 'Blackthorne Sentinel', body: 'sentinel', slots: 2, health: 8795, kills: 16, role: 'boss', speed: 7 },
      { key: 'talon', name: 'Druid of the Talon', body: 'talon', slots: 2, health: 18516, kills: 20, role: 'stay', info: 'debilitate', does: { name: 'Debilitate', every: 9, amount: 1504, count: 1, school: 'nature' } },
      { key: 'claw', name: 'Druid of the Claw', body: 'claw', slots: 1, health: 27774, kills: 15, role: 'boss', speed: 8 },
    ],
    mechanics: {
      lunarRage: { kind: 'strike', on: 'raid', count: 4, name: 'Lunar Rage', phase: 'guarded', who: 1, times: [29.9, 38.4], cast: 5, amount: 3163, school: 'arcane', color: ARCANE, call: ['GET AWAY FROM HER', 'run out'] },
      lucentBeam: { kind: 'patch', name: 'Lucent Beam', phase: 'guarded', who: 2, times: [17.4, 34.5, 55.1], cast: 1, radius: 4, duration: 2, tick: 1, amount: 1000, spots: 1, school: 'arcane', color: ARCANE },
      sentinels: { kind: 'summon', name: 'Blackthorne Sentinels', times: [24, 46, 65, 88, 107, 150], cast: 0, adds: { sentinel: 2 }, call: ['ADDS', 'adds'] },
      talons: { kind: 'summon', name: 'Druids of the Talon', times: [37, 67, 99, 130, 162], cast: 0, adds: { talon: 2 }, call: ['ADDS', 'adds'] },
      claw: { kind: 'summon', name: 'Druid of the Claw', times: [66.6, 130], cast: 0, quiet: true, adds: { claw: 1 } },
      moonfire: { kind: 'strike', on: 'raid', count: 7, name: 'Moonfire', phase: 'freed', first: 13.7, every: 25.3, cast: 0, amount: 942, school: 'arcane', dot: { amount: 942, tick: 3, duration: 12 } },
      cyclone: { kind: 'tornado', name: 'Cyclone', phase: 'freed', first: 16.6, every: 42.6, cast: 2, count: 3, fan: deg(28), radius: 3.5, speed: 3.5, duration: 11, tick: 1, amount: 0, toss: 9, school: 'nature', color: WIND, call: ['OUT OF HIS FRONT', 'move'] },
      faerieFire: { kind: 'strike', on: 'tank', name: 'Faerie Fire', phase: 'freed', first: 18.3, every: 33, cast: 0, quiet: true, dot: { tick: 30, duration: 25 } },
    },
    info: {
      lunarRage: { name: 'Lunar Rage', icon: 'ability_druid_cresentburn' }, lucentBeam: { name: 'Lucent Beam', icon: 'inv_ability_eluneschosendruid_boundlessmoonlight' }, sentinels: { name: 'Blackthorne Sentinels', icon: 'inv_staff_01' }, talons: { name: 'Druids of the Talon', icon: 'spell_nature_ravenform' },
      claw: { name: 'Druid of the Claw', icon: 'ability_racial_bearform' }, moonfire: { name: 'Moonfire', icon: 'spell_nature_starfall' }, cyclone: { name: 'Cyclone', icon: 'ability_druid_cyclone' }, faerieFire: { name: 'Faerie Fire', icon: 'spell_nature_faeriefire' },
      thorns: { name: 'Thorns Aura', icon: 'spell_nature_thorns' }, glaive: { name: 'Glaive', icon: 'ability_upgrademoonglaive' }, debilitate: { name: 'Debilitate', icon: 'spell_shadow_lifedrain02' },
    },
    journal: [
      ['thorns', 'Until the Huntresses are dead', "Elder Minderel takes 99% less damage while the healers mend the bear Ala'ro. Leave him: kill Huntress Sylandris and Huntress Aelandra (251,486 health each) first."],
      ['lunarRage', 'Huntresses, at 25 and 33 sec', '3,163 Arcane damage to about four raiders after a 5 sec cast.'],
      ['lucentBeam', 'Huntresses, at 16, 34 and 54 sec', 'A beam where you stand after a 1 sec cast: about 1,000 Arcane damage a second. Step out.'],
      ['sentinels', 'Every 20 to 40 sec', 'Blackthorne Sentinels (8,795 health), Druids of the Talon (18,516) and of the Claw (27,774) come out of the ruins all through the fight.'],
      ['cyclone', 'Then every 43 sec', 'Whirlwinds roll out of his front after a 2 sec cast and throw whoever they touch. Stay out of his front, and out of their way.'],
      ['moonfire', 'Then every 25 sec', 'About seven raiders: 942 Arcane damage, and again every 3 sec for 12 sec.'],
      ['faerieFire', 'Then every 33 sec', "The tank's armor is lowered (not simulated)."],
    ],
    description: "Elder Minderel: his Thorns Aura turns nearly all damage away until the bear Ala'ro is healed. Kill both Huntresses first, then him. Whirlwinds roll out of his front; his guard keeps coming.",
  }),
  stillwind: boss({
    name: 'Tracker Stillwind', lair: 'southernPeaks', health: 1613704, melee: swing(2741, 1.1), body: 'stillwindFire', tankHealing: 0.05, // tankHealing: APPROX, for the tanks taking turns
   
    phases: [
      { key: 'fire', form: 'stillwindFire', lasts: 45.1, next: 'frost', color: 0xff8a30 },
      { key: 'frost', form: 'stillwindFrost', lasts: 46.2, next: 'fire', say: 'Frosted Armaments: his blades turn to ice!', color: FROST },
    ],
    mechanics: {
      multiShot: { kind: 'cleave', name: 'Multi-Shot', phase: 'fire', first: 11.4, every: 21, cast: 1.5, radius: 30, halfAngle: deg(30), amount: 2586 }, // both volleys, 1,293 each; cast: APPROX, the aim over its channel
      burningBlade: { kind: 'strike', on: 'tank', name: 'Burning Blade', phase: 'fire', first: 1.5, every: 6.8, cast: 0, quiet: true, amount: 3622, splash: { radius: 5, amount: 3622 }, school: 'fire', color: 0xff8a30 },
      serratedBarb: { kind: 'strike', on: 'raid', count: 4.5, name: 'Serrated Barb', times: [16.8, 62.6, 83.3, 107.9, 153.7, 174.3], every: 21, cast: 0.5, amount: 2197, bleed: true, dot: { amount: 1098, tick: 3, duration: 15 } },
      chillingBlade: { kind: 'strike', on: 'tank', name: 'Chilling Blade', phase: 'frost', first: 4, every: 2, cast: 0, quiet: true, amount: 421, grows: 11, school: 'frost', color: FROST },
      freezingArrow: { kind: 'strike', on: 'raid', count: 3, you: 0.4, name: 'Freezing Arrow', phase: 'frost', first: 10.7, every: 17.1, cast: 1, amount: 1302, school: 'frost', color: FROST, tip: 'off the trap', call: ['OFF THE TRAP', 'move'], zone: { name: 'Freezing Trap', radius: 4, duration: 15, tick: 5, amount: 2012, color: FROST } },
      howlingWind: { kind: 'gust', name: 'Howling Wind', phase: 'frost', first: 13.9, every: 29.2, cast: 3, knockback: 14, call: ['KNOCKBACK', 'watch out'] },
      pierceArmor: { kind: 'strike', on: 'tank', name: 'Pierce Armor', phase: 'frost', first: 15.8, every: 21.9, cast: 0, amount: 1302, dot: { tick: 20, duration: 15 } },
      enrage: { kind: 'enrage', name: 'Enrage', at: [0.17], cast: 0, harder: 1.25, call: ['ENRAGED', 'berserk'] }, // harder: APPROX
    },
    info: {
      multiShot: { name: 'Multi-Shot', icon: 'inv_111_hunter_ability_doubleknock' }, burningBlade: { name: 'Burning Blade', icon: 'spell_fire_flametounge' }, serratedBarb: { name: 'Serrated Barb', icon: 'ability_hunter_barbedshot' }, chillingBlade: { name: 'Chilling Blade', icon: 'spell_frost_frostbrand' },
      freezingArrow: { name: 'Freezing Arrow', icon: 'spell_hunter_exoticmunitions_frozen' }, howlingWind: { name: 'Howling Wind', icon: 'spell_nature_cyclone' }, pierceArmor: { name: 'Pierce Armor', icon: 'ability_warrior_riposte' }, enrage: { name: 'Enrage', icon: 'spell_shadow_unholyfrenzy' },
    },
    journal: [
      ['multiShot', 'Fiery Armaments, every 21 sec', 'Two volleys of arrows in a cone in front of him, 2,586 Physical damage in all. Stay behind him.'],
      ['burningBlade', 'Fiery Armaments, about every 7 sec', '3,622 Fire damage to the tank and to everyone within 5 yards of the tank.'],
      ['serratedBarb', 'Every 21 to 46 sec, first at 16 sec', 'Four or five raiders: 2,197 Physical damage, then 1,098 every 3 sec for 15 sec. Use a health potion or a bandage if it is you.'],
      ['chillingBlade', 'Frosted Armaments', 'Every 2 sec on the tank, 421 Frost damage more each time.'],
      ['freezingArrow', 'Frosted Armaments, every 17 sec', '1,302 Frost damage to a few raiders, and a Freezing Trap where they stand: 2,012 to whoever is on it. Step off and stay off.'],
      ['howlingWind', 'Frosted Armaments, every 29 sec', 'Throws everyone far back after a 3 sec cast. Do not stand with a trap behind you.'],
      ['pierceArmor', 'Frosted Armaments, every 22 sec', '1,302 Physical damage to the tank, and 75% less armor for 15 sec (the armor is not simulated).'],
      ['enrage', 'At 17%', 'He hits harder until he dies.'],
    ],
    description: 'Tracker Stillwind changes his armaments every 45 sec: with fire he splashes whoever stands by the tank and fires Multi-Shot in front of him; with frost his blows on the tank add up, traps freeze the ground and Howling Wind throws you back.',
  }),

  // ---- The Rootspire -------------------------------------------------------------------------------------------------------
  // Four bosses on one health pool. Baelin is the one your raid's tank holds; the others are held at his sides.
  council: boss({
    name: 'Council of Thorns', frame: 'Baelin Ashleaf', // frame: his own name, on his frames
    lair: 'rootspire', health: 2125489, melee: swing(3066, 1.4), body: 'baelin', skull: 3,
    mates: [
      { name: 'Mave Whisperwind', body: 'mave', angle: 1.35, dist: 4.5 },
      { name: 'Lady Starsong', body: 'starsong', angle: 2.3, dist: 9 },
      { name: 'Elder Sendariel', body: 'sendariel', angle: -1.35, dist: 4.5, melee: true },
    ],
    phases: [
      { key: 'elf', form: 'baelin', lasts: 6.1 },
      { key: 'cat', form: 'baelinCat', lasts: 30 },
      { key: 'bear', form: 'baelinBear', lasts: 30, melee: swing(3066 * 1.3, 2) }, // APPROX: how his blows divide between the forms
      { key: 'spent', form: 'baelin', lasts: 10.4, next: 'cat', stunned: true, takes: 1.25, say: 'Baelin is spent: he takes 25% more damage!' },
    ],
    pack: [{ key: 'treant', name: 'Treant', body: 'treant', slots: 6, health: 21825, kills: 32, role: 'boss', speed: 6, info: 'forceOfNature' }],
    mechanics: {
      tranquility: { kind: 'interrupt', name: 'Tranquility', who: 1, first: 23.6, every: 22, cast: 3, raidKick: 0.9, heal: 0.02 }, // cast: APPROX, 1.5 sec and the start of its channel; heal: APPROX, nobody let it run
      sunfire: { kind: 'strike', on: 'tank', name: 'Sunfire', who: 1, first: 5.1, every: 6.1, cast: 1.5, quiet: true, amount: 1140, school: 'fire' },
      starsurge: { kind: 'strike', on: 'tank', name: 'Starsurge', who: 2, first: 20, every: 23, cast: 3, quiet: true, amount: 3746, school: 'arcane' },
      insectSwarm: { kind: 'strike', on: 'raid', count: 5, name: 'Mass Insect Swarm', who: 2, first: 46.2, every: 46.1, cast: 0, amount: 1150, school: 'nature', dot: { amount: 1150, tick: 3, duration: 12, dispel: [0.4, 4] } },
      arcaneWrath: { kind: 'strike', on: 'tank', name: 'Arcane Wrath', who: 2, first: 3.9, every: 2.4, cast: 1.5, quiet: true, amount: 1002, school: 'arcane' },
      forceOfNature: { kind: 'summon', name: 'Force of Nature', who: 3, first: 15.8, every: 35.2, cast: 0, delay: 6, adds: { treant: 4 }, call: ['TREANTS', 'adds'] },
      hurricane: { kind: 'patch', name: 'Hurricane', who: 3, first: 33.4, every: 48.5, cast: 3, radius: 8, duration: 10, tick: 1.7, amount: 1155, school: 'nature', color: WIND },
      rake: { kind: 'strike', on: 'tank', name: 'Rake', phase: 'cat', first: 4.8, every: 15.8, cast: 0, quiet: true, amount: 401, bleed: true, dot: { amount: 401, tick: 3, duration: 6 } },
      bite: { kind: 'strike', on: 'tank', name: 'Ferocious Bite', phase: 'cat', first: 6, every: 9.8, cast: 0, quiet: true, amount: 902 },
      rip: { kind: 'strike', on: 'tank', name: 'Rip', phase: 'cat', first: 10.9, cast: 0, bleed: true, dot: { amount: 548, tick: 3, duration: 21 } },
      maul: { kind: 'strike', on: 'tank', name: 'Maul', phase: 'bear', first: 5.2, every: 6.1, cast: 0, amount: 11023 },
    },
    info: {
      tranquility: { name: 'Tranquility', icon: 'spell_nature_tranquility' }, sunfire: { name: 'Sunfire', icon: 'inv_ability_holyfire_missile' }, starsurge: { name: 'Starsurge', icon: 'spell_arcane_invocation' }, insectSwarm: { name: 'Mass Insect Swarm', icon: 'spell_nature_insectswarm' },
      arcaneWrath: { name: 'Arcane Wrath', icon: 'spell_arcane_arcane03' }, forceOfNature: { name: 'Force of Nature', icon: 'ability_druid_forceofnature' }, hurricane: { name: 'Hurricane', icon: 'spell_nature_cyclone' }, rake: { name: 'Rake', icon: 'ability_druid_disembowel' },
      bite: { name: 'Ferocious Bite', icon: 'ability_druid_ferociousbite' }, rip: { name: 'Rip', icon: 'ability_ghoulfrenzy' }, maul: { name: 'Maul', icon: 'ability_druid_maul' }, forms: { name: 'Cat, bear, spent', icon: 'ability_racial_bearform' },
    },
    journal: [
      ['tranquility', 'Mave Whisperwind, every 22 sec, first at 21 sec', 'Heals all four of them. Interrupt it: a raider mostly does if you do not.'],
      ['forceOfNature', 'Elder Sendariel, every 35 sec, first at 16 sec', 'Four Treants (21,825 health) come in from the edge. The off-tank brings them to Baelin: cleave them down.'],
      ['hurricane', 'Elder Sendariel, every 49 sec, first at 30 sec', 'A storm under a raider after a 3 sec cast: 1,155 Nature damage every 1.7 sec within 8 yards, for 10 sec. Walk out.'],
      ['insectSwarm', 'Lady Starsong, every 46 sec', 'About five raiders: 1,150 Nature damage, again every 3 sec until cured.'],
      ['forms', 'Baelin Ashleaf, a 70 sec cycle', 'A cat for 30 sec (Rake, Rip, Ferocious Bite), a bear for 30 sec, then he is spent: stunned for 10 sec and taking 25% more damage.'],
      ['maul', 'Baelin as a bear, every 6 sec', '11,023 Physical damage to the tank.'],
      ['starsurge', 'Lady Starsong, every 23 sec', '3,746 Arcane damage to the tank who holds her, on top of her Arcane Wrath (1,002) and Mave\'s Sunfire (1,140). Another tank takes these here.'],
    ],
    description: 'The Council of Thorns: Baelin Ashleaf, Mave Whisperwind, Lady Starsong and Elder Sendariel on one health pool, so cleave as many as you reach. Interrupt Mave\'s Tranquility, kill the Treants, walk out of Hurricane.',
  }),
  // The fight ends at 10% of his health: health is the rest.
  nythus: boss({
    name: 'Nythus the Dreambound', lair: 'rootspire', rooted: true, health: 2404053, melee: swing(4792, 2.5), body: 'nythus',
    phases: [
      { key: 'dream', form: 'nythus', lasts: 87.2 },
      { key: 'waking', lasts: 10, stunned: true, takes: 2, say: 'Dreamless Waking: Nythus is stunned and takes twice the damage!', color: 0xb8ff6a },
      { key: 'nightmare' },
    ],
    pack: [{ key: 'bramble', name: 'Crushing Bramble', body: 'bramble', slots: 5, health: 12833, kills: 9, role: 'hold', lasts: 20, skull: true, info: 'brambles', first: 1.5, does: { name: 'Crushing Brambles', every: 3, amount: 1203, count: 'held', school: 'nature' } }],
    mechanics: {
      agony: { kind: 'pulse', name: 'Rootbound Agony', first: 2, tick: 2, amount: 178, school: 'nature' },
      breath: { kind: 'cleave', name: 'Breath of Decay', first: 16.3, every: 17.8, cast: 3, radius: 25, halfAngle: deg(35), amount: 4466, school: 'nature' },
      emeraldLightning: { kind: 'strike', on: 'furthest', name: 'Emerald Lightning', first: 11.7, every: 16.4, cast: 2, amount: 1911, splash: { radius: 12, amount: 1911 }, school: 'nature', color: POISON },
      brambles: { kind: 'summon', name: 'Crushing Brambles', times: [34, 87.5, 138.5], every: 52, cast: 0, you: 0.35, adds: { bramble: 5 }, call: ['KILL THE BRAMBLES', 'adds'] },
      unstableDream: { kind: 'nova', name: 'Unstable Dream', first: 57.2, cast: 5, amount: 368, knockback: 8, school: 'nature' },
    },
    info: {
      agony: { name: 'Rootbound Agony', icon: 'inv_misc_root_02' }, breath: { name: 'Breath of Decay', icon: 'spell_deathknight_necroticplague' }, emeraldLightning: { name: 'Emerald Lightning', icon: 'ability_deathwing_grasping_tendrilsgreen' }, brambles: { name: 'Crushing Brambles', icon: 'spell_nature_stranglevines' },
      unstableDream: { name: 'Unstable Dream', icon: 'spell_fire_burnoutgreen' }, waking: { name: 'Dreamless Waking', icon: 'inv_legion_faction_dreamweavers' },
    },
    journal: [
      ['brambles', 'At 34, 88 and 139 sec', 'Roots hold five raiders and crush them: 1,203 Nature damage every 3 sec. Kill the Crushing Brambles (12,833 health each); after 20 sec whoever is still held dies in the raid (not here).'],
      ['breath', 'Every 18 sec, first at 13 sec', '4,466 Nature damage in a wide cone in front of him after a 3 sec cast. Only the tank stands there.'],
      ['emeraldLightning', 'Every 16 sec, first at 10 sec', '1,911 Nature damage to whoever stands furthest away and to everyone within 12 yards of them.'],
      ['agony', 'Always', '178 Nature damage every 2 sec to the whole raid.'],
      ['unstableDream', 'At 52 sec', 'A 5 sec cast at full mana: the raid is thrown up and takes 368 from the fall.'],
      ['waking', '30 sec after Unstable Dream', 'He is stunned for 10 sec and takes 100% more damage: keep your cooldowns for it.'],
    ],
    description: 'Nythus the Dreambound: a green dragon held fast by the World Tree\'s roots. Fight from his side, not his front; break Crushing Brambles off the raid; and have your cooldowns ready for Dreamless Waking, when he takes twice the damage.',
  }),
  // The Wild King: his forms by the clock, then Wild Form with something of all of them.
  // Left out: Savage Slam (cast once, just before a form ended; it hit nobody in the log).
  wildKing: boss({
    name: 'Valdrus Blackthorne, the Wild King', lair: 'rootspire', health: 2389121, melee: swing(3299, 2), body: 'valdrus', tankHealing: 0.13, // tankHealing: APPROX, for the tanks taking turns
   
    phases: [
      { key: 'elf1', form: 'valdrus', lasts: 24.7 },
      { key: 'spider', form: 'valdrusSpider', lasts: 30, say: 'Spider Form!' },
      { key: 'elf2', form: 'valdrus', lasts: 6.4 },
      { key: 'raven', form: 'valdrusRaven', lasts: 30, say: 'Dread Raven Form!' },
      { key: 'elf3', form: 'valdrus', lasts: 15 },
      { key: 'lizard', form: 'valdrusLizard', lasts: 12.8, say: 'Thunder Lizard Form!', color: STORM },
      { key: 'gather', form: 'valdrus', lasts: 21 },
      { key: 'wild', form: 'valdrusWild', say: 'Wild Form: the Wild King is every beast at once!' },
    ],
    pack: [
      { key: 'tomb', name: 'Silken Tomb', body: 'tomb', slots: 5, health: 10694, kills: 8, role: 'hold', lasts: 20, skull: true, info: 'silkenTomb' },
      { key: 'spirit', name: 'Wild Spirit', body: 'wildSpirit', slots: 3, health: 14241, kills: 15, role: 'chase', speed: 1.7, you: 0.2, color: 0x8affb0, info: 'convoke', burst: { name: 'Detonate', radius: 6, amount: 3436, school: 'nature' } },
    ],
    mechanics: {
      cosmicWrath: { kind: 'strike', on: 'tank', name: 'Cosmic Wrath', phase: ['elf1', 'elf2', 'elf3'], first: 3, every: 2.43, cast: 2, quiet: true, amount: 6435, school: 'nature' },
      dreamfall: { kind: 'pulse', name: 'Dreamfall', first: 32, tick: 2, amount: 136, school: 'nature' },
      malignancy: { kind: 'strike', on: 'raid', count: 5, name: 'Malignancy', phase: ['spider', 'wild'], first: { spider: 9.1, wild: 0.8 }, every: { spider: 9.7, wild: 20.7 }, cast: 0, amount: 1100, school: 'nature', dot: { amount: 1100, tick: 3, duration: 12, dispel: [0.1, 5.9] } },
      silkenTomb: { kind: 'summon', name: 'Silken Tomb', phase: 'spider', first: 15.2, cast: 0, you: 0.35, adds: { tomb: 5 }, call: ['KILL THE TOMBS', 'adds'] },
      convoke: { kind: 'summon', name: 'Convoke the Spirits', times: [83], every: 8.1, cast: 0, quiet: true, adds: { spirit: 1 } },
      laceration: { kind: 'strike', on: 'tank', name: 'Dire Laceration', phase: ['raven', 'wild'], first: { raven: 12.8, wild: 2 }, every: { wild: 18 }, cast: 0, amount: 7257, bleed: true, dot: { amount: 1423, tick: 2, duration: 30 } },
      screech: { kind: 'strike', on: 'raid', count: 5, name: 'Dreadful Screech', phase: ['raven', 'wild'], first: { raven: 15.2, wild: 0.8 }, cast: 0, school: 'shadow', dot: { tick: 5, duration: 8, dispel: [1.4, 6.6] } },
      chainLightning: { kind: 'strike', on: 'tank', name: 'Chain Lightning', phase: ['lizard', 'wild'], first: { lizard: 6.7, wild: 12.9 }, every: 12.9, cast: 0, amount: 3805, splash: { radius: 8, amount: 3805 }, school: 'nature', color: STORM },
      wildForm: { kind: 'cast', name: 'Wild Form', phase: 'gather', first: 21, cast: 15, call: ['WILD FORM', 'get ready'] },
    },
    info: {
      cosmicWrath: { name: 'Cosmic Wrath', icon: 'spell_nature_lightning' }, dreamfall: { name: 'Dreamfall', icon: 'spell_druid_sunfall' }, malignancy: { name: 'Malignancy', icon: 'ability_creature_poison_06' }, silkenTomb: { name: 'Silken Tomb', icon: 'inv_minespider2_wetlands' },
      convoke: { name: 'Convoke the Spirits', icon: 'spell_nature_wispsplode' }, laceration: { name: 'Dire Laceration', icon: 'ability_ironmaidens_corruptedblood' }, screech: { name: 'Dreadful Screech', icon: 'spell_nzinsanity_fearofdeath' },
      chainLightning: { name: 'Chain Lightning', icon: 'spell_nature_chainlightning' }, wildForm: { name: 'Wild Form', icon: 'achievement_dungeon_unboundabomination' },
    },
    journal: [
      ['cosmicWrath', 'As an elf, every 2.4 sec', '6,435 Nature damage to the tank.'],
      ['malignancy', 'Spider Form (25 to 55 sec) and Wild Form', 'About five raiders: 1,100 Nature damage, again every 3 sec until dispelled.'],
      ['silkenTomb', 'Spider Form, at 40 sec', 'Five raiders are wrapped in silk. Kill the Silken Tombs (10,694 health) to free them.'],
      ['dreamfall', 'From 30 sec to the end', '136 Nature damage every 2 sec to the whole raid.'],
      ['convoke', 'From 83 sec to the end, every 8 sec', 'A Wild Spirit (14,241 health) picks a raider and walks to them. Kill it, or run: it goes off for 3,436 Nature damage within 6 yards.'],
      ['laceration', 'Dread Raven Form (61 to 91 sec) and Wild Form', '7,257 Physical damage to the tank, then 1,423 every 2 sec for 30 sec.'],
      ['screech', 'Dread Raven Form and Wild Form', 'A magic effect on about five raiders, dispelled within a few seconds (what it does is not in the log, so nothing here).'],
      ['chainLightning', 'Thunder Lizard Form (106 to 119 sec) and Wild Form', '3,805 Nature damage to the tank and to everyone within 8 yards of the tank.'],
      ['wildForm', 'At 140 sec, to the end', 'After a 15 sec cast he fights with all of his forms\' abilities at once.'],
    ],
    description: 'Valdrus Blackthorne, the Wild King: an elf, a spider, a raven and a thunder lizard in turn, then all of them at once. Free the raiders from their Silken Tombs, and kill or outrun the Wild Spirits.',
  }),
};
