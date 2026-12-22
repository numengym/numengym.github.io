// Raid buffs, party buffs, individual buffs and boss debuffs for a Forever Fury warrior, keyed by the wowsims
// field names (proto/buffs.proto) so a wowsims export maps onto them directly. Which buffs there are, and their
// values, come from wowsims Forever: ui/features/settings/model/buffs_debuffs*.ts (the inputs) and
// sim/core/buffs/* with the spell store sim/core/spelldata/spells_auto_gen.go (the amounts). Buffs that do
// nothing for a melee warrior (spell power, mana, resistances, ranged attack power) are left out.
//
// levels: 1 = on/off. Battle Shout has two (wowsims TristateEffect: Battle Shout / Enhanced Battle Shout), and so do
// the rank selects (wowsims b6657d3 / 4493546, a Ranks list on the buff manifest row): 1 the trainer's top rank, which
// no class book teaches and the presets take, 2 the book's rank above it. Each stats list has one entry per level.
// cat: buffs in the same wowsims category do not stack; stat by stat, only the strongest applies.

export const BUFF_GROUPS = [
  {
    title: 'Raid buffs', source: 'raidBuffs', buffs: {
      battleShout: {
        name: 'Battle Shout', icon: 'ability_warrior_battleshout', levels: 2, cat: 'attackPower', numeric: true, // 1 / 2 in wowsims
        levelNames: ['Battle Shout', 'Enhanced Battle Shout'],
        desc: ['+139 attack power (25289), from another warrior', '+169 attack power: Enhanced Battle Shout (23563) adds 30'],
        stats: [{ externalShout: 139 }, { externalShout: 169 }],
      },
      furiousHowl: { name: 'Furious Howl', icon: 'ability_hunter_pet_wolf', levels: 1, cat: 'attackPower', desc: ['+82 attack power (24597); does not stack with Battle Shout'], stats: [{ externalShout: 82 }] },
      strengthOfEarthTotem: {
        name: 'Strength of Earth Totem', icon: 'spell_nature_earthbindtotem', levels: 2, numeric: true, cat: 'strengthOfEarthTotem', // 1 / 2 in wowsims
        levelNames: ['Strength of Earth Totem', 'Strength of Earth Totem V'],
        desc: ['+42 Strength: Rank 4 (10441), the trainer\'s', '+53 Strength: Rank 5 (25362), from the Tablet of Strength of Earth Totem V'],
        stats: [{ str: 42 }, { str: 53 }],
      },
      graceOfAirTotem: {
        name: 'Grace of Air Totem', icon: 'spell_nature_invisibilitytotem', levels: 2, numeric: true,
        levelNames: ['Grace of Air Totem', 'Grace of Air Totem III'],
        desc: ['+77 Agility: Rank 2 (10626), the trainer\'s', '+89 Agility: Rank 3 (25360), from the Tablet of Grace of Air Totem III'],
        stats: [{ agi: 77 }, { agi: 89 }],
      },
      windfuryTotem: { name: 'Windfury Totem', icon: 'spell_nature_windfury', levels: 1, desc: ['20% chance on a main-hand hit for a main-hand weapon strike with +246 attack power (10610)'], stats: [{ windfuryAp: 246 }] },
      // Leader of the Pack and Moonkin Aura: all crit (A_MOD_CRIT_PCT) and one category since hotfix 113531, so only one counts.
      leaderOfThePack: { name: 'Leader of the Pack', icon: 'spell_nature_unyeildingstamina', levels: 1, cat: 'raidCrit', desc: ['+3% crit with attacks and spells (24932)'], stats: [{ raidCritPct: 3 }] },
      giftOfTheWild: { name: 'Gift of the Wild', icon: 'spell_nature_giftofthewild', levels: 1, cat: 'markOfTheWild', desc: ['+16 to all stats and +385 armor (21850)'], stats: [{ str: 16, agi: 16, sta: 16, int: 16, spi: 16, playerArmor: 385 }] },
      prayerOfFortitude: { name: 'Prayer of Fortitude', icon: 'spell_holy_prayeroffortitude', levels: 1, cat: 'statBuff', desc: ['+70 Stamina (21564)'], stats: [{ sta: 70 }] },
      // Casters (shown for a class with mana).
      arcaneBrilliance: { name: 'Arcane Brilliance', icon: 'spell_holy_arcaneintellect', levels: 1, caster: true, cat: 'statBuff', desc: ['+31 Intellect (23028)'], stats: [{ int: 31 }] },
      prayerOfSpirit: { name: 'Prayer of Spirit', icon: 'spell_holy_prayerofspirit', levels: 1, caster: true, cat: 'statBuff', desc: ['+40 Spirit (27681)'], stats: [{ spi: 40 }] },
      moonkinAura: { name: 'Moonkin Aura', icon: 'spell_nature_moonglow', levels: 1, cat: 'raidCrit', desc: ['+3% crit with attacks and spells (24907)'], stats: [{ raidCritPct: 3 }] },
      // The camp structures (wowsims 1f64274, #1609, tools/database/buffmanifest/buffs.go): the cast places the structure,
      // whose buff (1 hour) lands on the players around it. Each bids in the category of the raid buff or blessing that
      // grants the same stats, stat by stat (ExclusivePerStat; Camp Chair as a whole, SingleAura), so only the stronger
      // counts; none overwrites elixirs or scrolls. Amounts from spells_auto_gen.go. Enchanted Lute's resistances are not
      // modelled. The icons are stand-ins from the item database: wowsims shows the cast spells' icons from Wowhead.
      campLodestone: { name: 'Lodestone', icon: 'inv_misc_magnet', levels: 1, cat: 'blessingOfMight', desc: ['+90 attack power (1230164, cast 1307254); Greater Blessing of Might is stronger'], stats: [{ ap: 90 }] },
      campSharpeningWheel: { name: 'Sharpening Wheel', icon: 'inv_stone_15', levels: 1, cat: 'strengthOfEarthTotem', desc: ['+34 Strength (1230172, cast 1307392); Strength of Earth Totem is stronger'], stats: [{ str: 34 }] },
      campFirstAidKit: { name: 'First Aid Kit', icon: 'inv_misc_bandage_15', levels: 1, cat: 'statBuff', desc: ['+56 Stamina (1230124, cast 1307244); Prayer of Fortitude is stronger'], stats: [{ sta: 56 }] },
      campIncenseCandle: { name: 'Incense Candle', icon: 'inv_torch_lit', levels: 1, caster: true, cat: 'statBuff', desc: ['+25 Intellect (1229513, cast 1307251); Arcane Brilliance is stronger'], stats: [{ int: 25 }] },
      campFactionBanner: { name: 'Faction Banner', icon: 'inv_banner_01', levels: 1, caster: true, cat: 'statBuff', desc: ['+32 Spirit (1229718, cast 1307239); Prayer of Spirit is stronger'], stats: [{ spi: 32 }] },
      campEnchantedLute: { name: 'Enchanted Lute', icon: 'inv_misc_flute_01', levels: 1, cat: 'markOfTheWild', desc: ['+13 to all stats and +308 armor (1230653, cast 1307234); Gift of the Wild is stronger'], stats: [{ str: 13, agi: 13, sta: 13, int: 13, spi: 13, playerArmor: 308 }] },
      campFishBowl: { name: 'Fish Bowl', icon: 'inv_misc_fish_27', levels: 1, cat: 'blessingOfKings', desc: ['+8% to all stats (1230098, cast 1307245); Greater Blessing of Kings is stronger'], stats: [{ statMult: 0.08 }] },
      campManaWell: { name: 'Mana Well', icon: 'inv_drink_10', levels: 1, caster: true, cat: 'blessingOfWisdom', desc: ['29 mana every 5 sec (1230587, cast 1307259); Greater Blessing of Wisdom is stronger'], stats: [{ mp5: 29, energizeMp5: 29 }] },
      campChair: { name: 'Camp Chair', icon: 'inv_misc_lantern_01', levels: 1, cat: 'raidCrit', desc: ['+2% crit with attacks and spells (1229519, cast 1307229); does not stack with Leader of the Pack or Moonkin Aura'], stats: [{ raidCritPct: 2 }] },
    },
  },
  {
    title: 'Party buffs', source: 'partyBuffs', buffs: {
      manaSpringTotem: { name: 'Mana Spring Totem', icon: 'spell_nature_manaregentotem', levels: 1, caster: true, numeric: true, desc: ['10 mana every 2 sec (10494): 25 mana per 5 sec'], stats: [{ mp5: 25, energizeMp5: 25 }] },
      // A count of the priest's Dark Inspiration talent points (1326159, 5 ranks): +3% Spirit a point (1326168, wowsims
      // buffs_auto_gen.go darkInspirationMeta, TalentDivisor 5); wowsims' mage presets take 5/5 since 630b5b6.
      darkInspiration: {
        name: 'Dark Inspiration', icon: 'spell_shadow_requiem', levels: 5, caster: true, numeric: true,
        levelNames: [1, 2, 3, 4, 5].map((n) => `Dark Inspiration (${n}/5)`),
        desc: [1, 2, 3, 4, 5].map((n) => `+${3 * n}% Spirit (1326168): a priest with ${n}/5 Dark Inspiration, as the wowsims sheet counts it`),
        stats: [1, 2, 3, 4, 5].map((n) => ({ spiMult: 0.03 * n })),
      },
      // Headmaster's Charge 13937 (wowsims 51ff6ba, sim/common/forever/items_party.go): a party member's use of 18264,
      // 20 Intellect for 15 min on the staff's 10 min cooldown, so always up. wowsims f8661ba no longer offers the
      // Darkspear party buff, since Darkspear 12802 is not in the game.
      headmastersCharge: { name: "Headmaster's Charge", icon: 'inv_jewelry_talisman_12', levels: 1, caster: true, desc: ['+20 Intellect (18264), from a party member\'s Headmaster\'s Charge'], stats: [{ int: 20 }] },
    },
  },
  {
    title: 'Blessings', source: 'buffs', buffs: {
      greaterBlessingOfKings: { name: 'Greater Blessing of Kings', icon: 'spell_magic_greaterblessingofkings', levels: 1, cat: 'blessingOfKings', desc: ['+10% to all stats (25898)'], stats: [{ statMult: 0.1 }] },
      greaterBlessingOfMight: {
        name: 'Greater Blessing of Might', icon: 'spell_holy_greaterblessingofkings', levels: 2, numeric: true, cat: 'blessingOfMight',
        levelNames: ['Greater Blessing of Might', 'Greater Blessing of Might II'],
        desc: ['+112 attack power: Rank 1 (25782), the trainer\'s', '+133 attack power: Rank 2 (25916), from a book'],
        stats: [{ ap: 112 }, { ap: 133 }],
      },
      greaterBlessingOfWisdom: {
        name: 'Greater Blessing of Wisdom', icon: 'spell_holy_greaterblessingofwisdom', levels: 2, numeric: true, caster: true, cat: 'blessingOfWisdom',
        levelNames: ['Greater Blessing of Wisdom', 'Greater Blessing of Wisdom II'],
        desc: ['36 mana every 5 sec: Rank 1 (25894), the trainer\'s', '40 mana every 5 sec: Rank 2 (25918), from a book'],
        stats: [{ mp5: 36, energizeMp5: 36 }, { mp5: 40, energizeMp5: 40 }],
      },
    },
  },
  {
    // Sunder Armor and Expose Armor are picked together below (ARMOR_DEBUFFS) because they do not stack.
    title: 'Boss debuffs', source: 'debuffs', buffs: {
      faerieFire: { name: 'Faerie Fire', icon: 'spell_nature_faeriefire', levels: 1, cat: 'minorArmor', desc: ['-505 armor (9907)'], stats: [{ minorArmor: 505 }] },
      curseOfRecklessness: { name: 'Curse of Recklessness', icon: 'spell_shadow_unholystrength', levels: 1, cat: 'minorArmor', desc: ['-505 armor (11717)'], stats: [{ minorArmor: 505 }] },
      dustCloud: { name: 'Dust Cloud', icon: 'ability_hunter_pet_tallstrider', levels: 1, cat: 'minorArmor', desc: ['-505 armor (1265904), a hunter pet'], stats: [{ minorArmor: 505 }] },
      // The weapon armor debuffs share the minor armor reduction group with Faerie Fire and Curse of Recklessness (only the
      // largest counts, wowsims 35c75ad, EV-0147); a raid wielder rolls the weapon's procs per minute (engine/target.js).
      armorShatter: { name: 'Armor Shatter (Annihilator)', icon: 'inv_axe_12', levels: 1, desc: ['-165 armor a stack, up to 3 (16928): a raid wielder rolls Annihilator\'s 1 proc per minute. Does not stack with Faerie Fire or Curse of Recklessness'], stats: [{ raidShatter: 1 }] },
      punctureArmor: {
        name: 'Puncture Armor', icon: 'inv_mace_15', levels: 3, numeric: true,
        levelNames: ['Puncture Armor (Bashguuder)', 'Puncture Armor (Rivenspike)', 'Puncture Armor (Vibroblade)'],
        desc: ['-100 armor a stack, up to 3 (17315): a raid wielder rolls Bashguuder\'s 3.2 procs per minute',
          '-100 armor a stack, up to 3 (17315): a raid wielder rolls Rivenspike\'s 1.6 procs per minute',
          '-100 armor (1293005): a raid wielder rolls Vibroblade\'s 1 proc per minute'],
        stats: [{ raidPuncture: 1 }, { raidPuncture: 2 }, { raidPuncture: 3 }],
      },
      judgementOfWisdom: { name: 'Judgement of Wisdom', icon: 'spell_holy_righteousnessaura', levels: 1, caster: true, desc: ['Your melee hits have a 50% chance to restore 59 mana (20355)'], stats: [{ jow: 59 }] },
      curseOfElements: { name: 'Curse of the Elements', icon: 'spell_shadow_chilltouch', levels: 1, caster: true, desc: ['+10% magic damage taken (1311680)'], stats: [{ spellDmgTaken: 0.1 }] },
      judgementOfTheCrusader: {
        // A TristateEffect in wowsims d09b431 / 0726204: Improved is a paladin with Libram of Fervor (23203), whose
        // equip spell 28852 adds 33 to every effect of the judgement; it outranks a paladin's own without the libram.
        name: 'Judgement of the Crusader', icon: 'spell_holy_holysmite', levels: 2, caster: true,
        levelNames: ['Judgement of the Crusader', 'Judgement of the Crusader (Libram of Fervor)'],
        desc: ['+161 Holy damage taken, at the spell\'s spell power coefficient (20303)', '+194 Holy damage taken: a paladin with Libram of Fervor (28852) adds 33'],
        stats: [{ holyTaken: 161 }, { holyTaken: 194 }],
      },
      giftOfArthas: { name: 'Gift of Arthas', icon: 'spell_shadow_fingerofdeath', levels: 1, desc: ['+8 physical damage taken per hit (11374)'], stats: [{ physDmgTaken: 8 }] },
    },
  },
];

// wowsims 04899ce renamed four raid buffs for the single-target spells whose top rank grants what the group spell's
// does (Arcane Intellect 10157, Mark of the Wild 9885, Power Word: Fortitude 10938; the amounts above did not move).
// Its exports carry the new names; the keys here keep the old ones, so saved loadouts stay as they are.
// { wowsims field: key here }. Shadow Protection is not modelled.
export const RENAMED_RAID_BUFFS = { arcaneIntellect: 'arcaneBrilliance', markOfTheWild: 'giftOfTheWild', powerWordFortitude: 'prayerOfFortitude' };

// Wowsims categories: in each, only the strongest buff counts (the stat named here is taken as a maximum).
export const BUFF_CATEGORIES = {
  attackPower: { title: 'Attack power', stat: 'externalShout' },
  minorArmor: { title: 'Minor armor reduction', stat: 'minorArmor' },
  raidCrit: { title: 'Raid crit', stat: 'raidCritPct' },
  // The pairings wowsims 1f64274 (#1609) gives the camp structures' buffs (ExclusivePerStat: each stat apart).
  statBuff: { title: 'Stamina, Intellect, Spirit', stat: 'sta' },
  markOfTheWild: { title: 'Mark of the Wild', stat: 'playerArmor' },
  blessingOfKings: { title: 'Blessing of Kings', stat: 'statMult' },
  blessingOfMight: { title: 'Blessing of Might', stat: 'ap' },
  blessingOfWisdom: { title: 'Blessing of Wisdom', stat: 'mp5' },
  strengthOfEarthTotem: { title: 'Strength', stat: 'str' },
};

// The major armor debuff on the boss. Sunder Armor (450 per stack, 5 stacks) and Expose Armor (450 per combo
// point at 5 points, 11198) share a category, so only one applies; in Forever both remove 2250 armor.
// "help" means other warriors stack Sunder with their first global cooldowns.
export const ARMOR_DEBUFFS = [
  { id: 'none', name: 'None (only your own Sunders)' },
  { id: 'sunder', name: 'Sunder Armor ×5 (already up, a tank keeps it)', sunderArmor: true },
  { id: 'sunderHelp', name: 'Sunder Armor – other warriors help stack it at the pull', sunderArmor: true, help: true },
  { id: 'expose', name: 'Expose Armor (2250, from the pull)', exposeArmor: 1 },
];
export const EXPOSE_ARMOR = [0, 2250, 2250];

// Which armor debuff a loadout has. A wowsims export can have both on; they do not stack.
export function armorDebuffOf(loadout) {
  const d = loadout.debuffs || {};
  const ea = effectLevel(d.exposeArmor);
  if (d.sunderArmor) return loadout.trainer && loadout.trainer.sunderHelp ? 'sunderHelp' : 'sunder';
  if (ea) return 'expose';
  return 'none';
}

// Windfury Totem (10612 the raid aura, 10610 its proc): 20% chance on a main-hand hit, 100 ms apart (10612 ICDMs), for
// a main-hand weapon strike with +246 attack power (10612's dummy effect; since hotfix push 114060, wowsims 91aeeee:
// no extra swing and no two-charge attack power aura any more, engine/unit.js windfuryAttack). As wowsims 8f415b4/efefa22
// (PR 1006, core/buffs/drivers.go NewWindfuryTotemProcTrigger): it rolls on what the raid aura's row hears, a main-hand
// melee swing or melee ability that lands, with or without damage (another proc's extra swing included; the main-hand
// and next-swing rule of 10df551 is gone: Holy Strike, Stormstrike, the cat and bear attacks, Bloodthirst, Whirlwind,
// Shield Slam and Shield Bash roll it). Triggered hits whose rows have Not a Proc roll it too (Seal of Command and its
// judgement, Sweeping Strikes; wowsims' TODO wants an in-game test); procs without it (Seal of Fury, Seal of
// Righteousness, poisons), ranged attacks and spells never do. Each call site of Unit.maybeWindfury is such a hit.
export const WINDFURY = { chance: 0.2, icd: 0.1 };

// Reads a wowsims TristateEffect / bool value as 0 (off), 1 (regular) or 2 (improved).
export function effectLevel(v) {
  if (v === true || v === 1 || v === 'TristateEffectRegular') return 1;
  if (v === 2 || v === 'TristateEffectImproved') return 2;
  // A count (Puncture Armor, Dark Inspiration): its level, capped by the buff's levels where it is read.
  if (typeof v === 'number' && v > 0) return Math.floor(v);
  return 0;
}

// The value wowsims writes for a level. numeric: a count in wowsims (Mana Spring Totem, Dark Inspiration).
export function levelValue(levels, level, numeric = false) {
  if (!level) return undefined;
  if (numeric) return level;
  if (levels === 1) return true;
  return level === 2 ? 'TristateEffectImproved' : 'TristateEffectRegular';
}

// Consumable pickers: wowsims ConsumesSpec field, label and the wowsims ConsumableType it lists.
export const CONSUMABLE_SLOTS = [
  { field: 'flaskId', label: 'Flask', type: 2 },
  { field: 'foodId', label: 'Food', type: 3 },
  { field: 'elixirIds', index: 0, label: 'Elixir 1', type: 11 },
  { field: 'elixirIds', index: 1, label: 'Elixir 2', type: 11 },
  { field: 'elixirIds', index: 2, label: 'Elixir 3', type: 11 },
  { field: 'mhImbueId', label: 'Main-hand stone', type: 6 },
  { field: 'ohImbueId', label: 'Off-hand stone', type: 6 },
  // wowsims' three potion pickers, each offering the potions of its class (potion-classes.js).
  { field: 'offensivePotId', label: 'Offensive potion', type: 1, potionClass: 3 },
  { field: 'defensivePotId', label: 'Defensive potion', type: 1, potionClass: 2 },
  { field: 'resourcePotId', label: 'Resource potion', type: 1, potionClass: 1 },
  { field: 'explosiveId', label: 'Explosive', type: 5 },
];

// Weapon stones and oils whose effect wowsims applies in code rather than as stats (APPROX).
export const IMBUE_EXTRAS = {
  18262: { critPct: 2 }, // Elemental Sharpening Stone: melee crit for both hands, a stone on each stacking (wowsims #1647, EV-0310)
};

// Oils that put a spell on the weapon's hits (wowsims sim/core/spelldata: the combat spell their temporary enchant
// casts, at level 60): Shadow Oil a Shadow Bolt (350026), with a 10 sec internal cooldown (tools/database spell
// overrides); Frost Oil a Frostbolt (350025), whose slow is not modelled. Chances as the spells' rows there; since hotfix
// 2026-12-22 (wowsims fc562e6) neither row has a spell power coefficient (was 0.56 and 0.269).
export const IMBUE_PROCS = {
  3824: { spell: 350026, name: 'Shadow Bolt', school: 32, min: 63, max: 72, coef: 0, chance: 0.15, icd: 10, icon: 'spell_shadow_shadowbolt' },
  3829: { spell: 350025, name: 'Frostbolt', school: 16, min: 39, max: 44, coef: 0, chance: 0.1, icd: 0, icon: 'spell_frost_frostbolt02' },
};

// The warlock's stones (wowsims mh_weapon_imbue_id), their effect beside the school's damage the stats list carries: a
// Firestone's spell crit (23480-23483), a Spellstone's cast speed (1237162-1237165).
export const WEAPON_IMBUE_EXTRAS = {
  1254: { spellCritPct: 1 }, 13699: { spellCritPct: 1 }, 13700: { spellCritPct: 2 }, 13701: { spellCritPct: 2 },
  5522: { castSpeedPct: 1 }, 13602: { castSpeedPct: 2 }, 13603: { castSpeedPct: 2 },
};
