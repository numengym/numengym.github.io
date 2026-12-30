// Shaman (Elemental, Enhancement) data for WoW Forever. Numbers come from wowsims/forever (MIT, https://github.com/wowsims/forever):
//   sim/core/spelldata/spells_auto_gen.go  - spell damage (base points + points per level to 60), coefficients, cast
//                                            times, costs, cooldowns; talent rank curves (generatedCurves)
//   sim/shaman/*.go                        - how the spells, totems and talents behave
// Not modelled: Chain Lightning's and Magma Totem's other targets beyond what the trainer's targets give, Fire Nova,
// Elemental Devastation (melee crit).
import { TALENT_TREE_DATA, TALENT_TREES } from './shaman-talent-tree.js';

export { TALENT_TREE_DATA, TALENT_TREES };

export const SPELL_MISS = 0.17;      // a level 63 boss (sim/core/target.go spellMissChance)
export const SPELL_CRIT_BONUS = 0.5; // a spell crit deals 150%; Elemental Fury raises the bonus

// The wowsims Elemental preset (ui/specs/shaman/elemental/defaults.siml; the talents as since hotfix push 113596: wowsims
// 4fe09d4). Since wowsims 5ccdf7c (#1588) the defaults take the Mana Tide talents: Convection 3, Earthbound 1 and
// Thundering Strikes 4, then 15 Restoration points for Tidal Focus, Natural Grace, Totemic Focus, Water Shield and Mana
// Tide Totem; the Standard talents of before were 5500331023001351-05500001-053.
export const DEFAULT_TALENTS = '3500331023101351-04-053150001001';

export function parseTalents(str) {
  const out = {};
  const trees = String(str || '').split('-');
  TALENT_TREES.forEach((names, t) => {
    const digits = trees[t] || '';
    names.forEach((name, i) => { out[name] = Number(digits[i] || 0); });
  });
  return out;
}

// Hotfix push 113596 (wowsims 4fe09d4) moved Improved Ghost Wolf from Enhancement row 2 to row 4, after Stormstrike, and
// put Call of Thunder and Lightning Mastery where Lava Burst and Elemental Mastery were (same places, same ranks). A
// talent string saved before then reads by the old Enhancement order: oldShamanTalents moves Improved Ghost Wolf's
// ranks to its new place and returns null when the result breaks the tree's rules (a row opens after 5 points per row
// above it, a prerequisite must be maxed, 51 points at most): the caller then falls back to the spec's default.
export function oldShamanTalents(str) {
  const trees = String(str || '').split('-');
  const enh = (trees[1] || '').padEnd(18, '0').split('');
  const [ghostWolf] = enh.splice(5, 1);
  enh.splice(12, 0, ghostWolf);
  trees[1] = enh.join('');
  const next = TALENT_TREE_DATA.map((tree, t) => tree.talents.map((x, i) => Math.min(Number((trees[t] || '')[i] || 0), x.max)));
  let total = 0;
  for (const [t, tree] of TALENT_TREE_DATA.entries()) {
    for (const [i, x] of tree.talents.entries()) {
      const r = next[t][i];
      total += r;
      if (!r) continue;
      const above = tree.talents.reduce((sum, y, j) => sum + (y.row < x.row ? next[t][j] : 0), 0);
      const p = x.prereq ? tree.talents.findIndex((y) => y.row === x.prereq[0] && y.col === x.prereq[1]) : -1;
      if (above < x.row * 5 || (p >= 0 && next[t][p] < tree.talents[p].max)) return null;
    }
  }
  if (total > 51) return null;
  return next.map((r) => r.join('').replace(/0+$/, '')).join('-').replace(/-+$/, '');
}
// The wowsims shaman talent strings from before push 113596: a character still on one takes its spec's new default.
export const OLD_PRESET_TALENTS = new Set(['5500331023001351-053002001-053', '053303102-053030031005102251-03']);

// Talent values per rank (the wowsims rank curves), index = rank. Percent values as fractions unless named Pct.
const curve = (...v) => [0, ...v];
export const TALENT = {
  convection: { cost: curve(0.02, 0.04, 0.06, 0.08, 0.1) },          // 16039: Lightning Bolt, Chain Lightning, the shocks
  concussion: { dmg: curve(0.01, 0.02, 0.03, 0.04, 0.05) },          // 16035: Lightning Bolt, Chain Lightning, Earth Shock
  elementalAlacrity: { cast: curve(0.17, 0.33, 0.5) },               // 16578: Lightning Bolt, Chain Lightning
  callOfFlame: { dmg: curve(0.05, 0.1, 0.15), flameShockTicks: curve(1, 2, 3) }, // 16038: Flame Shock, Searing Totem; +3 s each
  elementalFocus: { chance: 0.1, duration: 15 },                     // 16164 / 16246: Clearcasting (overloads roll too, wowsims a0aea35)
  lightningOverload: { chance: curve(0.1, 0.2, 0.3) },               // 408438 (push 113596: was 3/7/10%)
  // 16120 (push 113596): Lightning Bolt and Chain Lightning crit, the overloads too; since build 71309 (wowsims a04bfc5,
  // effect 2, SPELLMOD_COST) both cost 50% less mana.
  callOfThunder: { critPct: 5, cost: 0.5 },
  elementalFury: { critBonus: curve(0.2, 0.4, 0.6, 0.8, 1) },        // 16089: crit damage of the shaman's spells
  thunderingStrikes: { critPct: curve(1, 2, 3, 4, 5) },              // 16255: spell and melee crit (no weapon required since push 114115)
  ancestralKnowledge: { int: curve(0.02, 0.04, 0.06, 0.08, 0.1) },   // 17485: Intellect
  tidalFocus: { hitPct: curve(1, 2, 3, 4, 5) },                      // 16179: spell hit
  mindfulness: { casting: curve(0.17, 0.33, 0.5) },                  // 1223033: regen while casting
  shamanisticFocus: { cost: 0.45 },                                  // 1223030: the shocks' mana
  totemicFocus: { cost: curve(0.05, 0.1, 0.15, 0.2, 0.25) },         // 16173: every totem's mana (class mask 0: 537399320)
  reverberation: { cd: curve(0.2, 0.4, 0.6, 0.8, 1) },               // 16040: the shocks' cooldown
  trialByFire: { fireNova: curve(0.1, 0.2), fireNovaCd: curve(2, 4), magmaTotem: curve(10, 20) }, // 16086
  elementalDevastation: { critPct: curve(3, 6, 9), duration: 10 },   // 30160 / 30165: melee crit after a direct spell crit
  elementalWeapons: { flametongue: curve(0.05, 0.1, 0.15), windfury: curve(0.13, 0.27, 0.4) }, // 16266: Flametongue Weapon's damage, Windfury Weapon's attack power
  mentalDexterity: { apPerInt: curve(0.33, 0.66, 1) },                // 415140: attack power from Intellect (push 114027, wowsims a63f2b37f: was 50/100/150%)
  mentalQuickness: { spPerInt: curve(0.15, 0.3) },                   // 30812: spell damage from Intellect
  flurry: { haste: curve(0.06, 0.12, 0.18, 0.24, 0.3), charges: 3, icd: 0.5, duration: 15 }, // 16256 / 16257 (push 113596: was 5% a rank)
  // 408498 / 408505 (push 114027, wowsims a63f2b37f talents_enhancement.go): 20% a stack at every rank (effect 1, was
  // 4% a point), and the rate per minute is the talent's effect 2, 6 at one point up to 10 at five (was a flat 20).
  // Since build 71309 (wowsims a04bfc5): spell hit 1/3/5/7/9% (effect 4, always on) and Lightning Bolt 3/6/9/12/15%
  // more direct damage per stack (effect 5; the buff's effect 3 class mask).
  maelstromWeapon: { perStack: curve(0.2, 0.2, 0.2, 0.2, 0.2), ppm: curve(6, 7, 8, 9, 10), maxStacks: 5, duration: 30,
    hitPct: curve(1, 3, 5, 7, 9), damagePerStack: curve(0.03, 0.06, 0.09, 0.12, 0.15) },
  improvedStormstrike: { chance: curve(0.5, 1), casting: 0.5, duration: 15 }, // 1223031 / 1238931: regen while casting
};

// Enhancement: Stormstrike's debuff (17364 effect 2): your next Lightning Bolt, Chain Lightning or Earth Shock on the
// target deals 20% more, one charge for 12 s. Flametongue Weapon (16342: 16344 and 10444): every main-hand hit adds
// 28.1 Fire damage per second of weapon speed plus 10% of your spell power. Rage of the Farseer (425336): 30% attack
// speed for 25 s.
export const STORMSTRIKE = { bonus: 0.2, duration: 12, reach: new Set(['lightningBolt', 'lightningBoltR8', 'chainLightning', 'earthShock']) };
export const FLAMETONGUE = { perSpeed: 28.1, coef: 0.1 };
// Windfury Weapon (wowsims sim/shaman/weapon_imbues.go RegisterWindfuryImbue): the passive 439431 rolls 20% on the main
// hand's landed swings and melee abilities, once per 1.5 s, and fires the top rank's 16361: two strikes 439440, each the
// main hand's weapon damage with 333 attack power added (16361 effect 1; Elemental Weapons raises it), on the special
// table (no glancing blow).
export const WINDFURY_WEAPON = { chance: 0.2, icd: 1.5, strikes: 2, ap: 333 };
export const FARSEER = { haste: 0.3 };
export const SHAMANISTIC_FOCUS = new Set(['flameShock', 'earthShock']);

// Spells. school; castTime in seconds; cost in mana; base: damage at level 60 (base points + points per level),
// variance: the roll's spread; coef: spell power coefficient. shock: shares the shocks' 6 s cooldown. dot: a
// periodic effect. totem: the element's slot it stands in.
export const ABILITIES = {
  // Hotfix push 113596 (wowsims 4fe09d4, spells_auto_gen.go) raised Lightning Bolt, Chain Lightning and the shocks.
  // A Lightning Overload copy deals the damage, coefficient and roll of its own row (408439-408477, 408479-408484), which
  // since the November 10 hotfix states half the base points, points per level and coefficient of the rank it copies, as
  // 408438's tooltip says (wowsims 2dd480e, spells_auto_gen.go and sim/shaman/electric_spell.go).
  // 15208 (Rank 10): 2.5 s, 220 mana, 353 + 2.1 x 4 levels, 71.4%. Lightning Overload (408477): 176.5 + 1.05 x 4, 35.7%.
  lightningBolt: { name: 'Lightning Bolt', spellId: 15208, icon: 'spell_nature_lightning', key: '1', school: 'nature', castTime: 2.5, cost: 220, base: 361.4, variance: 0.1084, coef: 0.714, overload: { base: 180.7, variance: 0.1131, coef: 0.357 }, gcd: true, spell: true },
  // 10392 (Rank 8): 2.5 s, 160 mana, 240 + 1.5 x 5 levels, 71.4%: the APL's choice below 20% mana. Overload (408474): 120 + 0.75 x 5.
  lightningBoltR8: { name: 'Lightning Bolt (Rank 8)', spellId: 10392, icon: 'spell_nature_lightning', key: 'Shift+1', school: 'nature', castTime: 2.5, cost: 160, base: 247.5, variance: 0.1137, coef: 0.714, overload: { base: 123.75, variance: 0.1141, coef: 0.357 }, gcd: true, spell: true, boltRank: true },
  // 10448 (Rank 5): instant, 345 mana, 20 yards: 245 + 1.7 x 5 levels + 21.4% now, then 64 + 10% every 3 s for 12 s.
  flameShock: { name: 'Flame Shock', spellId: 10448, icon: 'spell_fire_flameshock', key: '3', school: 'fire', cost: 345, base: 253.5, coef: 0.214, dot: { tick: 64, coef: 0.1, period: 3, ticks: 4 }, range: 20, shock: true, gcd: true, spell: true },
  // 10414 (Rank 7): instant, 450 mana, 20 yards: 531, 38.6%.
  earthShock: { name: 'Earth Shock', spellId: 10414, icon: 'spell_nature_earthshock', key: '4', school: 'nature', binary: true, cost: 450, base: 531, variance: 0.0527, coef: 0.386, range: 20, shock: true, gcd: true, spell: true },
  // 10605 (Rank 4): 2.5 s (was 2 s; build 70790 to hotfix push 113715, wowsims 578f458), 6 s cooldown, 495 mana: 510 + 3.3 x 4 levels, 71.4%, jumping to 2 more targets for 70% each time.
  // Lightning Overload (408484): 255 + 1.65 x 4 levels, 35.7% (wowsims 2dd480e), jumping alike from the target it overloads on; each target hit rolls its own, at a
  // third of the chance (wowsims sim/shaman/chain_lightning.go).
  chainLightning: { name: 'Chain Lightning', spellId: 10605, icon: 'spell_nature_chainlightning', key: '5', school: 'nature', castTime: 2.5, cd: 6, cost: 495, base: 523.2, variance: 0.1111, coef: 0.714, overload: { base: 261.6, variance: 0.1149, coef: 0.357, share: 1 / 3 }, jumps: 3, jumpMult: 0.7, jumpRange: 12, gcd: true, spell: true },
  // 10438 (Rank 6): 170 mana, a 1 s GCD, 55 s: the totem attacks its target for 47 + 1.7% (10436), the first at the end of
  // its 2.2 s cast, then every 2.425 s (wowsims 91a3631 fire_totems.go: 22 attacks a drop).
  searingTotem: { name: 'Searing Totem', spellId: 10438, icon: 'spell_fire_searingtotem', key: 'Q', school: 'fire', cost: 170, gcd: true, gcdTime: 1, totem: 'fire', duration: 55, attack: { base: 47, variance: 0.2979, coef: 0.017, firstTick: 2.2, period: 2.425 } },
  // 10497 (Rank 4): 100 mana, 5 min: 10 mana every 2 s to the party (10494).
  // 1325256 (Rank 4, talent): 5 min cooldown, 60 mana: a water totem for 12 sec, 363 mana to you every 3 sec (1325257;
  // 290 until the 16 December tuning, hotfix push 115073, wowsims 9043860).
  manaTideTotem: { name: 'Mana Tide Totem', spellId: 1325256, icon: 'spell_frost_summonwaterelemental', key: '', cost: 60, cd: 300, gcd: true, gcdTime: 1, totem: 'water', duration: 12, pulse: { mana: 363, period: 3 }, talent: 'manaTideTotem' },
  // 408510 (talent): free, 10 min: 3 globes; a hit taken or one of your spells' crits spends one (once in 3.5 sec) for
  // 2% of your maximum mana (408511).
  waterShield: { name: 'Water Shield', spellId: 408510, icon: 'ability_shaman_watershield', key: '', cost: 0, gcd: true, duration: 600, charges: 3, icd: 3.5, manaPct: 0.02, talent: 'waterShield' },
  manaSpringTotem: { name: 'Mana Spring Totem', spellId: 10497, icon: 'spell_nature_manaregentotem', key: 'E', cost: 100, gcd: true, gcdTime: 1, totem: 'water', duration: 300, manaPerSec: 5 },
  // 10442 (Rank 4, the trainer's last; rank 5, 25361, is a book's: wowsims 7535c88) and 10614 (Rank 3): 225 and 250
  // mana, 5 min: Strength (42, 10441) and Windfury for the party's melee.
  // 8143: 60 mana, 1 sec GCD, an earth totem for 5 min (wowsims/forever); every 4 sec it shakes off fear (the classic
  // pulse; main.js breaks yours).
  tremorTotem: { name: 'Tremor Totem', spellId: 8143, icon: 'spell_nature_tremortotem', key: '', cost: 60, gcd: true, gcdTime: 1, totem: 'earth', duration: 300, tremor: { period: 4 } },
  strengthOfEarthTotem: { name: 'Strength of Earth Totem', spellId: 10442, icon: 'spell_nature_earthbindtotem', key: 'R', cost: 225, gcd: true, gcdTime: 1, totem: 'earth', duration: 300 },
  windfuryTotem: { name: 'Windfury Totem', spellId: 10614, icon: 'spell_nature_windfury', key: 'T', cost: 250, gcd: true, gcdTime: 1, totem: 'air', duration: 300 },
  // 66842: a 3 s cast that drops the four totems you set for it (one per element: the totem bar), at their mana.
  callOfTheElements: { name: 'Call of the Elements', spellId: 66842, icon: 'spell_shaman_dropall_01', key: '', castTime: 3, gcd: true, callTotems: true },
  // 36936: instant, takes your totems down and gives back 25% of their mana cost.
  totemicRecall: { name: 'Totemic Recall', spellId: 36936, icon: 'spell_shaman_totemrecall', key: '', gcd: true, refund: 0.25 },
  // 437009 (Totemic Call, Totemic Projection before push 113596): instant, 30 s cooldown, 25% of base mana: your totems
  // move to where you stand.
  totemicCall: { name: 'Totemic Call', spellId: 437009, icon: 'ability_shaman_totemrelocation', key: '', costPct: 0.25, cd: 30, gcd: true },
  // 10587 (Rank 4): 650 mana, a 1 s GCD, 20 s: every 2 s 73 + 3.3% Fire damage to the enemies within 8 yards (10581).
  magmaTotem: { name: 'Magma Totem', spellId: 10587, icon: 'spell_fire_selfdestruct', key: 'Shift+Q', school: 'fire', cost: 650, gcd: true, gcdTime: 1, totem: 'fire', duration: 20, attack: { base: 73, variance: 0, coef: 0.033, period: 2, radius: 8 } },
  // 17364 (talent): 8% of base mana, 6 s: a strike for 150% of normalized weapon damage (push 113596: effect 3, and 8 s
  // before); the debuff makes your next Lightning Bolt, Chain Lightning or Earth Shock on the target deal 20% more.
  stormstrike: { name: 'Stormstrike', spellId: 17364, icon: 'ability_shaman_stormstrike', key: '6', costPct: 0.08, cd: 8, weaponPct: 1, melee: true, talent: 'stormstrike', gcd: true },
  // 408345 (Rank 5): 375 mana, 10 s: 245.5 + 14.3% Fire damage to the enemies within 10 yards of your fire totem (408428).
  fireNova: { name: 'Fire Nova', spellId: 408345, icon: 'spell_fire_sealoffire', key: 'G', school: 'fire', cost: 375, cd: 10, base: 245.5, variance: 0.1098, coef: 0.143, radius: 10, gcd: true },
  // 425336 (talent): 3 min: 30% attack speed for 25 s.
  rageOfTheFarseer: { name: 'Rage of the Farseer', spellId: 425336, icon: 'spell_nature_bloodlust', key: 'V', cost: 0, cd: 180, duration: 25, talent: 'rageOfTheFarseer' },
  // 16166 (talent; Elemental Mastery before push 113596): 2 min (3 min before build 71309, wowsims a04bfc5), 15 s:
  // Lightning Bolt casts 0.5 s faster and Chain Lightning has no cooldown (effect 2: its cooldown at -100%).
  lightningMastery: { name: 'Lightning Mastery', spellId: 16166, icon: 'spell_nature_unrelentingstorm', key: 'F', cost: 0, cd: 120, duration: 15, castCut: 0.5, talent: 'lightningMastery' },
  trinket1: { name: 'Trinket 1', icon: 'inv_misc_questionmark', key: '7', cost: 0, item: 'trinket1' },
  trinket2: { name: 'Trinket 2', icon: 'inv_misc_questionmark', key: '8', cost: 0, item: 'trinket2' },
  swapWeapons: { name: 'Swap Weapons', icon: 'inv_sword_27', key: '', cost: 0 },
  potion: { name: 'Resource Potion', icon: 'inv_potion_76', key: '9', cost: 0, item: 'potion' },
  offensivePotion: { name: 'Offensive Potion', icon: 'inv_potion_41', key: '', cost: 0, item: 'offensivePotion' },
  defensivePotion: { name: 'Defensive Potion', icon: 'inv_potion_69', key: '', cost: 0, item: 'defensivePotion' },
  conjured: { name: 'Demonic Rune', icon: 'inv_misc_rune_04', key: '0', cost: 0, item: 'conjured' },
  explosive: { name: 'Explosive', icon: 'spell_fire_selfdestruct', key: 'C', cost: 0, item: 'explosive' },
  weapon: { name: 'Weapon', icon: 'inv_misc_questionmark', key: 'Shift+7', cost: 0, item: 'weapon' },
  racial: { name: 'Racial', icon: 'inv_misc_questionmark', key: 'B', cost: 0, racial: true },
};

// Talent and item reach by spell (the class masks of the wowsims rows).
export const LIGHTNING = new Set(['lightningBolt', 'lightningBoltR8', 'chainLightning']);   // Totem of the Storm, Lightning Overload
export const CONVECTION = new Set(['lightningBolt', 'lightningBoltR8', 'chainLightning', 'flameShock', 'earthShock']);
export const CONCUSSION = new Set(['lightningBolt', 'lightningBoltR8', 'chainLightning', 'earthShock']);
export const ALACRITY = new Set(['lightningBolt', 'lightningBoltR8', 'chainLightning']);
// Call of Flame's reach (the wowsims logs: Magma Totem and Fire Nova take its 15% too).
export const CALL_OF_FLAME = new Set(['flameShock', 'searingTotem', 'magmaTotem', 'fireNova']);
// Clearcasting makes the next of these free.
export const CLEARCASTING = new Set(['lightningBolt', 'lightningBoltR8', 'chainLightning', 'flameShock', 'earthShock']);
// Enchant Weapon - Revelation (the shaman's 1323418): a sure crit on the next of these.
export const REVELATION = { trigger: 1248806, duration: 15, spells: new Set(['lightningBolt', 'lightningBoltR8', 'chainLightning', 'earthShock']) };
// Call of Thunder's reach: Lightning Bolt and Chain Lightning (16120's class mask), the overloads too.
export const CALL_OF_THUNDER = LIGHTNING;
// Totem of the Storm (23199): 33 more base damage on Lightning Bolt, Chain Lightning and the overloads.
export const TOTEM_OF_THE_STORM = { id: 23199, base: 33 };
// Totem of Thunder (228176, equip 461295): 1% more crit for Lightning Bolt, its family mask (0: 1), which the bolt's
// overload rows (408439...) carry too, Chain Lightning's not (wowsims e1386e2, item_totems.go).
export const TOTEM_OF_THUNDER = { id: 228176, critPct: 1, spells: new Set(['lightningBolt', 'lightningBoltR8']) };
// Totem of Charged Flames (263412, equip 1270478 Flame Charged): Lightning Bolt (every rank) and Flame Shock cost 5 less
// mana (a flat cost modifier, -5, on mask 0x10000001), taken before the percent cuts, so Convection and Call of Thunder
// scale it (wowsims 524723a / 3cfaa30, spell.go ManaCost: FlatModifier before PercentModifier).
export const CHARGED_FLAMES_TOTEM = { id: 263412, cost: 5, spells: new Set(['lightningBolt', 'lightningBoltR8', 'flameShock']) };
// Totem of Rage (22395, equip 27859): 2% more direct damage for the shocks (effect 1, mask 0x90100000) and 2% more
// periodic damage for Flame Shock (effect 2, misc 22), multiplicative as every percent modifier (wowsims 204613c,
// item_totems.go NewSpellDataEquipAura). We model Flame Shock and Earth Shock.
export const TOTEM_OF_RAGE = { id: 22395, dmg: 0.02 };
// Totem of the Maelstrom (272432, dummy 1291078): a landed Lightning Bolt (not Chain Lightning, not an overload) can give
// a Maelstrom Weapon stack at half (effect 1, 50) the talent's rate per minute, priced on the bolt's own cast time read
// at cast end, an instant on the 1.5 s global cooldown and a hardcast under 1.5 s on its own time, no floor (EV-0344).
// The bolt lands after the cast spent the stacks, so its stack stays (wowsims fdddefa / 2fa7651, item_totems.go; was
// priced on the main hand's speed).
export const MAELSTROM_TOTEM = { id: 272432, share: 0.5, instant: 1.5 };
// The Furious Storm (450626): The Five Thunders reissue's 4-piece bonus, The Elements' 5-piece, for 27775: 65 spell
// damage and healing for 10 sec. Its row states no chance; wowsims' override gives it 1 proc per minute (a log fit, not
// yet validated: EV-0144), rolled by a landed white swing on the weapon's speed and by a spell cast on its cast time, at
// least the 1.5 s global cooldown (an instant 2.5%, a 3 s cast 5%): a damaging or healing spell, or any other cast that
// costs mana and is no melee ability (a totem). A spell's hit no longer rolls (wowsims b912896,
// spell_overrides.go, shared/item_sets.go attachSetBonusProc, SpellCastPPMTrigger, RollCastTimePPM; was 4% per hit).
export const FURIOUS_STORM = { ppm: 1, duration: 10, spellPower: 65, sets: { 'The Five Thunders': 4, 'The Elements': 5 } };
export const TOTEM_SLOTS = ['earth', 'fire', 'water', 'air'];
// The totems Call of the Elements drops until you set others (the totem bar).
export const DEFAULT_TOTEM_SET = { earth: 'strengthOfEarthTotem', fire: 'searingTotem', water: 'manaSpringTotem', air: 'windfuryTotem' };

export const ACTION_BAR = [
  ['lightningBolt', 'flameShock', 'earthShock', 'chainLightning', 'lightningBoltR8', 'searingTotem', 'stormstrike', 'fireNova', 'magmaTotem'],
  ['manaSpringTotem', 'manaTideTotem', 'waterShield', 'strengthOfEarthTotem', 'tremorTotem', 'windfuryTotem', 'callOfTheElements', 'totemicRecall', 'totemicCall', 'lightningMastery', 'rageOfTheFarseer', 'racial', 'trinket1', 'trinket2', 'weapon', 'swapWeapons', 'potion', 'offensivePotion', 'defensivePotion', 'conjured', 'explosive'],
];
export const ALL_ACTIONS = ACTION_BAR.flat();

export const AURAS = {
  clearcasting: { name: 'Clearcasting', icon: 'spell_shadow_manaburn' },
  lightningMastery: { name: 'Lightning Mastery', icon: 'spell_nature_unrelentingstorm' },
  maelstromWeapon: { name: 'Maelstrom Weapon', icon: 'spell_shaman_maelstromweapon' },
  flurry: { name: 'Flurry', icon: 'ability_ghoulfrenzy' },
  elementalDevastation: { name: 'Elemental Devastation', icon: 'spell_fire_elementaldevastation' },
  improvedStormstrike: { name: 'Improved Stormstrike', icon: 'spell_shaman_improvedstormstrike' },
  rageOfTheFarseer: { name: 'Rage of the Farseer', icon: 'spell_nature_bloodlust' },
  revelation: { name: 'Revelation', icon: 'inv_misc_note_01' },
  waterShield: { name: 'Water Shield', icon: 'ability_shaman_watershield' },
  furiousStorm: { name: 'The Furious Storm', icon: 'spell_nature_lightning' },
};

export const METER_NAMES = { searingTotem: 'Searing Totem', magmaTotem: 'Magma Totem', overload: 'Lightning Overload', flametongue: 'Flametongue Attack', windfuryWeapon: 'Windfury Weapon' };
export const METER_ICONS = { searingTotem: 'spell_fire_searingtotem', magmaTotem: 'spell_fire_selfdestruct', overload: 'spell_nature_lightningoverload', flametongue: 'spell_fire_flametounge', windfuryWeapon: 'spell_nature_cyclone' };
export const THREAT_NAMES = {};

// The wowsims Default gear (ui/specs/shaman/elemental/builds/default.build.json, wowsims 349937d; 45136fd, 19e7621 and
// ba378f8: four pieces of The Five Thunders for The Furious Storm, Channeler's Ring; 4e3f78f: six pieces with the
// gauntlets and cord, Arcanum of Focus on head and legs, Rune Band of Wizardry, Mindfang and Therazane's Touch; 8ec5bcd: Royal Seal of Eldre'Thalas for Eye of the Beast; 89598aa: Ironbark Staff with
// Spellblasting (7662) in place of Mindfang with Revelation and Therazane's Touch; bb133b1, #1265: Headmaster's Charge
// with Spellblasting in place of Ironbark Staff; 32815b6: the cloak bare, as phase 1 holds no Subtlety). Since wowsims
// 5ccdf7c (#1588) that set is the Pre-Raid BiS preset (gear_sets/pre_raid.gear.siml, PRE_RAID_GEAR) and the defaults
// wear Phase 1 BiS (GEAR): Starsong Circlet, King's Covenant, Skyhowl Spaulder, Decayer's Drape, Starshaper Vestments,
// Vambraces of Echoing Stone, Legionmaster's Handgrips, Starcaller Cord, Miststalker Leggings, Phasewalkers, Signet of
// Darkhallow, Band of the Bound Wyrm, Weakness Analyzer, Prism of Duality, Bandalar's Grasp with Revelation and
// Crystalline Rampart with Critical Strike, Totem of the Storm (1b3a233, #1666: Starshaper Vestments, Legionmaster's
// Handgrips and Signet of Darkhallow for Robe of Withered Boughs, Grips of Influence and Brilliant Watcher's Signet).
// Both sets wear Arcanum of Rapidity on head and legs since 7fa8182 (#1779), in place of Focus.
export const GEAR = [
  { id: 278457, enchant: 2543 }, { id: 278495, enchant: 8218 }, { id: 278959 }, { id: 278270 },
  { id: 278307, enchant: 8492 }, { id: 279494, enchant: 7665 }, { id: 278988, enchant: 8213 }, { id: 279489 },
  { id: 278414, enchant: 2543 }, { id: 278301, enchant: 8492 }, { id: 278981 }, { id: 278395 },
  { id: 272438 }, { id: 278304 }, { id: 278209, enchant: 8217 }, { id: 278658, enchant: 7664 }, { id: 23199 },
];
export const PRE_RAID_GEAR = [
  { id: 227002, enchant: 2543 }, { id: 22403, enchant: 8218 }, { id: 227003 }, { id: 272411 },
  { id: 280057, enchant: 8492 }, { id: 227001, enchant: 7665 }, { id: 227006, enchant: 8213 }, { id: 227008 },
  { id: 252486, enchant: 2543 }, { id: 227007, enchant: 8492 }, { id: 272406 }, { id: 22339 },
  { id: 272438 }, { id: 18471 }, { id: 13937, enchant: 7662 }, {}, { id: 23199 },
];

// The build's consumables, raid buffs and debuffs. Party buffs: a priest's Dark Inspiration at 1 point; the shaman's own
// totems give the rest. Judgement of Wisdom, gone since wowsims f033e2b, is back since 2354b72, with the Major
// Spellblasting Potion as the offensive potion (defaults.siml).
export const CONSUMABLES = {
  flaskId: 13512, foodId: 13935, conjuredId: 12662, mhImbueId: 20750, elixirIds: [250343, 6373, 13454, 250338, 250341, 250335], // Elixir of Sages again since wowsims 490b3bc; Greater Arcane Elixir since ad464c6; Elixir of Fire Power (+10 fire damage, its own group beside Nature Power) since f76a764 (defaults.siml)
  extraIds: [8423], resourcePotId: 13444, offensivePotId: 250937,
};
export const RAID_BUFFS = { arcaneBrilliance: true, giftOfTheWild: true, moonkinAura: true, prayerOfFortitude: true, prayerOfSpirit: true };
export const PARTY_BUFFS = { darkInspiration: 1 };
export const BUFFS = { greaterBlessingOfKings: true, greaterBlessingOfWisdom: 1 };
export const DEBUFFS = { curseOfElements: true, judgementOfWisdom: true };

// The wowsims Enhancement defaults (ui/specs/shaman/enhancement/defaults.siml since wowsims 502b672 (#1457), was
// builds/default.build.json of fd868ed): Windshaper Skyborne (041ac77, #1880; was Dwarf), Totem of the Storm (041ac77; was
// Totem of the Maelstrom), Windfury Weapon (ENH_IMBUE) and an Elemental Sharpening Stone (5cfcade; was Shadow Oil); since
// 8d115f3 (#1880) the Phase 1 set: five pieces of The Spiritcaller's Rage (Spaulders, Armor, Grips, Leggings and Treads,
// all ilvl 65 but the Armor) with Thaloruun, Crown of the Wild King, Locket of Forbidden Love, Astral Veil (041ac77 keeps
// it for the hit cap over 8d115f3's Cloak of the Verdant Conclave), Destructive Bindings, Moonsplitter Cord, Ring of Violet
// Diamonds, Band of Fallen Ambition, Heart of Wyrmthalak, Prism of Duality and Wyr'raendor, the Rotcleaver with Crusader
// (06c063e; was Spellblasting), same other enchants (was 1e89edc's Spiritcaller Crown, Songwood Grasps, Ring of Last Light
// and Darkmoon Card: Maelstrom). Its item swap set holds The Blackrock Slicer (Crusader; 8d115f3, was 5cfcade's The
// Unstoppable Force) but is off by default (no enable_item_swap, swap_mh_imbue Frost Oil and imbue_mh_swap gone), so
// '$Using MCP' is false and the rotation never swaps (f4b05de's swap at -30s and back once its Haste is over runs again
// if you put the Manual Crowd Pummeler in the swap set and turn it on). Not modelled: Hunter's Mark, Dragonbreath Chili
// and the Goblin Sapper Charge (extras).
export const ENH_TALENTS = '053303102-055030110051212151-01'; // 502b672: Ancestral Knowledge 5, Elemental Weapons 1, Improved Ghost Wolf 2, Improved Stormstrike 1, Tidal Focus 1
export const ENH_GEAR = [ // 8d115f3, 041ac77, 06c063e (#1880)
  { id: 278488, enchant: 2543 }, { id: 279498, enchant: 856 }, { id: 280956 }, { id: 278539, enchant: 7667 }, { id: 280955, enchant: 1891 },
  { id: 278948, enchant: 7665 }, { id: 280952, enchant: 2563 }, { id: 278308 }, { id: 280954, enchant: 2543 }, { id: 280953, enchant: 8737 },
  { id: 278921 }, { id: 280212 }, { id: 22321 }, { id: 278304 }, { id: 278217, enchant: 1900 }, {}, { id: 23199 },
];
export const ENH_ITEM_SWAP = { items: [{}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, { id: 13285, enchant: 1900 }, {}, {}] }; // 8d115f3: The Blackrock Slicer with Crusader (was 5cfcade's The Unstoppable Force, f4b05de's Pummeler; off by default since 1e89edc)
export const ENH_IMBUE = 'WindfuryWeapon'; // enhancementShaman.options.classOptions.imbueMh (fd868ed; was FlametongueWeapon)
export const ENH_CONSUMABLES = {
  flaskId: 13512, foodId: 250067, conjuredId: 12662, explosiveId: 260814, mhImbueId: 18262, // Elemental Sharpening Stone (5cfcade; was f4b05de's Shadow Oil); 1e89edc drops the Pummeler's Frost Oil (swap_mh_imbue)
  resourcePotId: 13444,
  elixirIds: [250341, 250343, 13454, 9264, 13452, 9088, 250329, 6373], extraIds: [10646, 12217, 12460, 8410, 12451, 21151], // 502b672; Rumsey Rum Black Label since 5cfcade
};
// 502b672 adds Strength of Earth and Windfury Totem to the raid buffs: the trainer's shaman drops its own (EnhancementFight).
export const ENH_RAID_BUFFS = {
  arcaneBrilliance: true, battleShout: 1, giftOfTheWild: true, graceOfAirTotem: 1, leaderOfThePack: true, moonkinAura: true,
  prayerOfFortitude: true, prayerOfSpirit: true,
};
export const ENH_BUFFS = { greaterBlessingOfKings: true, greaterBlessingOfMight: 1, greaterBlessingOfWisdom: 1 };
export const ENH_DEBUFFS = {
  curseOfElements: true, curseOfRecklessness: true, exposeArmor: true, faerieFire: true, giftOfArthas: true, judgementOfWisdom: true, sunderArmor: true,
};

// Restoration: wowsims' 'Riptide' preset (ui/specs/shaman/restoration/presets.ts, PR 1323, 4c9d0d0): 0/0/51, every
// Restoration talent down to Riptide, Improved Reincarnation and all 5 of Totemic Focus included.
export const RESTO_TALENTS = '--5533523315513151';

export const BUILT_IN_BUILDS = [
  { id: 'elemental', name: 'Elemental (wowsims preset)', talents: DEFAULT_TALENTS, playable: true, spec: 'elemental' },
  { id: 'enhancement', name: 'Enhancement (wowsims preset)', talents: ENH_TALENTS, playable: true, spec: 'enhancement' },
  { id: 'restoration', name: 'Restoration (wowsims preset)', talents: RESTO_TALENTS, playable: true, spec: 'restoShaman' },
];

const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const T = TALENT;
export const TALENT_EFFECTS = {
  convection: (p) => `Lightning Bolt, Chain Lightning and the shocks cost ${pct(T.convection.cost[p])} less mana.`,
  concussion: (p) => `Lightning Bolt, Chain Lightning and Earth Shock deal ${pct(T.concussion.dmg[p])} more damage.`,
  elementalAlacrity: (p) => `Lightning Bolt and Chain Lightning cast ${T.elementalAlacrity.cast[p]} sec faster.`,
  callOfFlame: (p) => `Flame Shock, Fire Nova and your Searing and Magma Totems deal ${pct(T.callOfFlame.dmg[p])} more; Flame Shock lasts ${3 * T.callOfFlame.flameShockTicks[p]} sec longer.`,
  elementalFocus: () => 'Your Fire, Frost and Nature damage spells, and each Lightning Overload, have a 10% chance to make your next spell free (Clearcasting).',
  callOfThunder: () => `Lightning Bolt and Chain Lightning, and their overloads, have ${T.callOfThunder.critPct}% more chance to crit, and the two cost ${pct(T.callOfThunder.cost)} less mana.`,
  lightningOverload: (p) => `Lightning Bolt and Chain Lightning have a ${pct(T.lightningOverload.chance[p])} chance to cast a second, weaker copy.`,
  elementalFury: (p) => `Your spells' crits deal ${pct(T.elementalFury.critBonus[p])} more bonus damage.`,
  lightningMastery: () => 'Learn Lightning Mastery: for 15 sec, Lightning Bolt casts 0.5 sec faster and Chain Lightning has no cooldown.',
  thunderingStrikes: (p) => `+${T.thunderingStrikes.critPct[p]}% crit with spells and attacks.`,
  ancestralKnowledge: (p) => `+${pct(T.ancestralKnowledge.int[p])} Intellect.`,
  tidalFocus: (p) => `+${T.tidalFocus.hitPct[p]}% hit with spells.`,
  waterShield: () => 'Learn Water Shield: globes of water that give mana on a hit taken or a spell crit.',
  manaTideTotem: () => 'Learn Mana Tide Totem: a water totem that gives mana every 3 sec for 12 sec.',
  mindfulness: (p) => `${pct(T.mindfulness.casting[p])} of your mana regeneration continues while casting.`,
  shamanisticFocus: () => `Your shocks cost ${pct(T.shamanisticFocus.cost)} less mana.`,
  totemicFocus: (p) => `Your totems cost ${pct(T.totemicFocus.cost[p])} less mana.`,
  reverberation: (p) => `The shocks' cooldown is ${T.reverberation.cd[p]} sec shorter.`,
  trialByFire: (p) => `Fire Nova deals ${pct(T.trialByFire.fireNova[p])} more and recharges ${T.trialByFire.fireNovaCd[p]} sec sooner; Magma Totem lasts ${T.trialByFire.magmaTotem[p]} sec longer.`,
  elementalDevastation: (p) => `A direct spell crit gives you ${T.elementalDevastation.critPct[p]}% melee crit for 10 sec.`,
  elementalWeapons: (p) => `Flametongue Weapon deals ${pct(T.elementalWeapons.flametongue[p])} more, Windfury Weapon's attack power +${pct(T.elementalWeapons.windfury[p])}.`,
  mentalDexterity: (p) => `You gain attack power equal to ${pct(T.mentalDexterity.apPerInt[p])} of your Intellect.`,
  mentalQuickness: (p) => `You gain spell damage equal to ${pct(T.mentalQuickness.spPerInt[p])} of your Intellect.`,
  flurry: (p) => `A melee crit makes your next 3 swings ${pct(T.flurry.haste[p])} faster.`,
  stormstrike: () => 'Learn Stormstrike: a strike for 100% weapon damage, and your next Lightning Bolt, Chain Lightning or Earth Shock on the target deals 20% more.',
  improvedStormstrike: (p) => `Stormstrike has a ${pct(T.improvedStormstrike.chance[p])} chance to let 50% of your mana regeneration continue while casting for 15 sec.`,
  maelstromWeapon: (p) => `+${T.maelstromWeapon.hitPct[p]}% spell hit. Your melee hits can give Maelstrom Weapon (5 stacks): each makes your next Lightning Bolt cast ${pct(T.maelstromWeapon.perStack[p])} faster, cost that much less and deal ${pct(T.maelstromWeapon.damagePerStack[p])} more damage.`,
  rageOfTheFarseer: () => 'Learn Rage of the Farseer: 30% attack speed for 25 sec.',
};
export const NO_DPS_EFFECT = new Set(['elementalWarding', 'eyeOfTheStorm', 'earthbound',
  'elementalReach', 'earthsGrasp', 'guardianTotems', 'improvedGhostWolf', 'improvedLightningShield',
  'anticipation', 'toughness', 'spiritWeapons', 'improvedHealingWave', 'naturalGrace', 'improvedReincarnation', 'ancestralHealing',
  'healingFocus', 'tidalMastery', 'restorativeTotems', 'healingWay', 'naturesSwiftness', 'purification', 'riptide']);

export const SPELLBOOK_TABS = [
  { name: 'General', spells: [
    { id: 'racial', name: 'Racial', icon: 'inv_misc_questionmark' }, { id: 'trinket1', name: 'Trinket 1', icon: 'inv_misc_questionmark' },
    { id: 'trinket2', name: 'Trinket 2', icon: 'inv_misc_questionmark' }, { id: 'swapWeapons', name: 'Swap Weapons', icon: 'inv_sword_27' }, { id: 'potion', name: 'Resource Potion', icon: 'inv_potion_76' }, { id: 'offensivePotion', name: 'Offensive Potion', icon: 'inv_potion_41' },
    { id: 'defensivePotion', name: 'Defensive Potion', icon: 'inv_potion_69' },
    { id: 'weapon', name: 'Weapon', icon: 'inv_misc_questionmark' },
    { id: 'conjured', name: 'Demonic Rune', icon: 'inv_misc_rune_04' }, { id: 'explosive', name: 'Explosive', icon: 'spell_fire_selfdestruct' },
  ] },
  { name: 'Elemental Combat', spells: [
    { id: 'lightningBolt', name: 'Lightning Bolt', spellId: 15208, icon: 'spell_nature_lightning' },
    { id: 'lightningBoltR8', name: 'Lightning Bolt (Rank 8)', spellId: 10392, icon: 'spell_nature_lightning' },
    { id: 'chainLightning', name: 'Chain Lightning', spellId: 10605, icon: 'spell_nature_chainlightning' },
    { id: 'flameShock', name: 'Flame Shock', spellId: 10448, icon: 'spell_fire_flameshock' },
    { id: 'earthShock', name: 'Earth Shock', spellId: 10414, icon: 'spell_nature_earthshock' },
    { id: 'searingTotem', name: 'Searing Totem', spellId: 10438, icon: 'spell_fire_searingtotem' },
    { id: 'magmaTotem', name: 'Magma Totem', spellId: 10587, icon: 'spell_fire_selfdestruct' },
    { id: 'callOfTheElements', name: 'Call of the Elements', spellId: 66842, icon: 'spell_shaman_dropall_01' },
    { id: 'totemicRecall', name: 'Totemic Recall', spellId: 36936, icon: 'spell_shaman_totemrecall' },
    { id: 'totemicCall', name: 'Totemic Call', spellId: 437009, icon: 'ability_shaman_totemrelocation' },
    { id: 'fireNova', name: 'Fire Nova', spellId: 408345, icon: 'spell_fire_sealoffire' },
    { id: 'lightningMastery', name: 'Lightning Mastery', spellId: 16166, icon: 'spell_nature_unrelentingstorm', talent: 'lightningMastery' },
  ] },
  { name: 'Enhancement', spells: [
    { id: 'stormstrike', name: 'Stormstrike', spellId: 17364, icon: 'ability_shaman_stormstrike', talent: 'stormstrike' },
    { id: 'rageOfTheFarseer', name: 'Rage of the Farseer', spellId: 425336, icon: 'spell_nature_bloodlust', talent: 'rageOfTheFarseer' },
    { id: 'strengthOfEarthTotem', name: 'Strength of Earth Totem', spellId: 10442, icon: 'spell_nature_earthbindtotem' },
    { id: 'windfuryTotem', name: 'Windfury Totem', spellId: 10614, icon: 'spell_nature_windfury' },
  ] },
  { name: 'Restoration', spells: [
    { id: 'manaSpringTotem', name: 'Mana Spring Totem', spellId: 10497, icon: 'spell_nature_manaregentotem' },
    { id: 'tremorTotem', name: 'Tremor Totem', spellId: 8143, icon: 'spell_nature_tremortotem' },
    { id: 'manaTideTotem', name: 'Mana Tide Totem', spellId: 1325256, icon: 'spell_frost_summonwaterelemental', talent: 'manaTideTotem' },
    { id: 'waterShield', name: 'Water Shield', spellId: 408510, icon: 'ability_shaman_watershield', talent: 'waterShield' },
  ] },
];
