// Each encounter's creature type, as the classic tooltip has it (a hunter tracks it: Improved Tracking). 'none' is a
// boss of no type (Not specified), which no tracking finds; an encounter left out (the training dummies) counts as
// whatever you track, as wowsims takes every target. Sources: warcraft.wiki.gg and Warcraft Tavern's boss pages.
export const CREATURE_TYPES = {
  brute: 'humanoid',
  onyxia: 'dragonkin',
  // Hyjal Summit.
  bandalar: 'humanoid', // a keeper of the grove
  gloomlurker: 'elemental', gharalis: 'undead', kathris: 'undead',
  ancientOfDecay: 'elemental', battalion: 'humanoid', // Vaelorian's, whom you pull; Basaltus and Astraea are others
  sylvestris: 'humanoid', anara: 'humanoid', minderel: 'humanoid', stillwind: 'humanoid',
  council: 'humanoid', nythus: 'dragonkin', wildKing: 'humanoid',
};

export const CREATURE_NAMES = { beast: 'Beast', humanoid: 'Humanoid', undead: 'Undead', elemental: 'Elemental', demon: 'Demon', giant: 'Giant', dragonkin: 'Dragonkin', mechanical: 'Mechanical', none: 'Not specified' };
