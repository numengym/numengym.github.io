// Each class's level 60 base stats and stat conversions (wowsims/forever sim/core/base_stats.go ClassBaseStats,
// base_stats_auto_gen.go CritPerAgiMaxLevel / CritPerIntMaxLevel / ExtraClassBaseStats, and each class's
// AddStatDependency calls). The race offsets on top are in warrior.js RACES.
//   apPerStr / apPerAgi: attack power per point; critPerAgi / critPerInt: crit percent per point;
//   physCrit / spellCrit: base crit percent; dodge: base dodge percent, dodgePerAgi percent per Agility.
export const CLASS_STATS = {
  warrior: {
    // Ranged attack power (a bow, gun or thrown weapon's shot): level + Agility - 10, as a rogue's.
    base: { str: 120, agi: 80, sta: 110, int: 30, spi: 45, ap: 160, rap: 50, health: 1689, mana: 0 },
    apPerStr: 2, apPerAgi: 0, rangedApPerAgi: 1, critPerAgi: 0.05, critPerInt: 0, physCrit: 0, spellCrit: 0, dodge: 0, dodgePerAgi: 0.05,
  },
  rogue: {
    base: { str: 80, agi: 130, sta: 75, int: 35, spi: 50, ap: 100, rap: 50, health: 1523, mana: 0 },
    // sim/rogue/rogue.go: 1 attack power per Strength and per Agility; rogues dodge twice their crit per Agility.
    apPerStr: 1, apPerAgi: 1, rangedApPerAgi: 1, critPerAgi: 0.0345, critPerInt: 0, physCrit: 0, spellCrit: 0, dodge: 0, dodgePerAgi: 0.069,
  },
  mage: {
    base: { str: 30, agi: 35, sta: 45, int: 125, spi: 120, ap: -10, health: 1370, mana: 1213 },
    apPerStr: 1, apPerAgi: 0, critPerAgi: 0.0514, critPerInt: 0.0168, physCrit: 3.2, spellCrit: 0.2, dodge: 3.2, dodgePerAgi: 0.0514,
  },
  paladin: {
    base: { str: 105, agi: 65, sta: 100, int: 70, spi: 75, ap: 160, health: 1381, mana: 1512 },
    apPerStr: 2, apPerAgi: 0, critPerAgi: 0.0506, critPerInt: 0.0167, physCrit: 0.7, spellCrit: 3.5, dodge: 0.7, dodgePerAgi: 0.0506,
  },
  priest: {
    base: { str: 35, agi: 40, sta: 50, int: 120, spi: 125, ap: -10, health: 1397, mana: 1376 },
    // sim/priest/priest.go: 1 attack power per Strength.
    apPerStr: 1, apPerAgi: 0, critPerAgi: 0.05, critPerInt: 0.0168, physCrit: 3, spellCrit: 0.8, dodge: 3, dodgePerAgi: 0.05,
  },
  shaman: {
    base: { str: 88, agi: 52, sta: 95, int: 87, spi: 100, ap: 100, health: 1280, mana: 1520 },
    // A level 60 Dwarf shaman's sheet less the Dwarf offset (sim/core/base_stats.go, EV-0181, wowsims 23ebe1f).
    // sim/shaman/shaman.go: 2 attack power per Strength.
    apPerStr: 2, apPerAgi: 0, critPerAgi: 0.0508, critPerInt: 0.0169, physCrit: 1.7, spellCrit: 2.3, dodge: 1.7, dodgePerAgi: 0.0508,
  },
  druid: {
    base: { str: 65, agi: 60, sta: 70, int: 100, spi: 110, ap: -20, health: 1483, mana: 1244 },
    // sim/druid/druid.go: 2 attack power per Strength (forms add more).
    apPerStr: 2, apPerAgi: 0, rangedApPerAgi: 1, critPerAgi: 0.05, critPerInt: 0.0167, physCrit: 0.9, spellCrit: 1.8, dodge: 0.9, dodgePerAgi: 0.05,
  },
  hunter: {
    // Base attributes 122 Agility, 62 Intellect, 92 Stamina (sim/core/base_stats.go, EV-0357, wowsims e1862cf).
    base: { str: 55, agi: 122, sta: 92, int: 62, spi: 70, ap: 100, rap: 110, health: 1467, mana: 1720 },
    // sim/hunter/hunter.go: 1 attack power per Strength and Agility, 2 ranged attack power per Agility.
    apPerStr: 1, apPerAgi: 1, rangedApPerAgi: 2, critPerAgi: 0.0189, critPerInt: 0.0165, physCrit: 0, spellCrit: 3.6, dodge: 0, dodgePerAgi: 0.0378,
  },
  warlock: {
    base: { str: 45, agi: 50, sta: 65, int: 110, spi: 115, ap: -10, health: 1414, mana: 1373 },
    // sim/warlock/warlock.go: 1 attack power per Strength.
    apPerStr: 1, apPerAgi: 0, critPerAgi: 0.05, critPerInt: 0.0165, physCrit: 2, spellCrit: 1.7, dodge: 2, dodgePerAgi: 0.05,
  },
};

// The races each class can be (sim/core/character_constants.go ClassRaceCapabilities).
export const CLASS_RACES = {
  warrior: ['RaceHuman', 'RaceDwarf', 'RaceNightElf', 'RaceGnome', 'RaceHighOrderSkyborne', 'RaceOrc', 'RaceUndead', 'RaceTauren', 'RaceTroll', 'RaceWindshaperSkyborne'],
  rogue: ['RaceHuman', 'RaceDwarf', 'RaceNightElf', 'RaceGnome', 'RaceHighOrderSkyborne', 'RaceOrc', 'RaceUndead', 'RaceTroll', 'RaceWindshaperSkyborne'],
  mage: ['RaceHuman', 'RaceGnome', 'RaceHighOrderSkyborne', 'RaceOrc', 'RaceUndead', 'RaceTroll'],
  paladin: ['RaceHuman', 'RaceDwarf', 'RaceUndead'],
  priest: ['RaceHuman', 'RaceDwarf', 'RaceNightElf', 'RaceGnome', 'RaceUndead', 'RaceTroll'],
  shaman: ['RaceDwarf', 'RaceOrc', 'RaceTauren', 'RaceTroll', 'RaceWindshaperSkyborne'],
  druid: ['RaceNightElf', 'RaceHighOrderSkyborne', 'RaceTauren', 'RaceWindshaperSkyborne'],
  warlock: ['RaceHuman', 'RaceGnome', 'RaceOrc', 'RaceUndead', 'RaceTroll'],
  hunter: ['RaceHuman', 'RaceDwarf', 'RaceNightElf', 'RaceHighOrderSkyborne', 'RaceOrc', 'RaceTauren', 'RaceTroll', 'RaceWindshaperSkyborne'],
};

// Mana: the first 20 Intellect give 1 mana each, the rest 15 (sim/core/character.go); Spirit restores
// Spirit / 4 mana per second up to 50 Spirit and 6.25 + Spirit / 8 above, outside the five-second rule
// (sim/core/mana.go baseManaPerSpirit / bonusManaPerSpirit, EV-0253, wowsims 25abfb2).
export const MANA = { perInt: 15, basePerSpirit: 1 / 4, bonusPerSpirit: 1 / 8, fiveSecondRule: 5 };
// Spirit's mana regen per second (wowsims regenFromSpirit): basePerSpirit for each of the first 50, bonusPerSpirit above.
export const spiritManaRegen = (spi) => MANA.basePerSpirit * Math.min(spi, 50) + MANA.bonusPerSpirit * Math.max(spi - 50, 0);
