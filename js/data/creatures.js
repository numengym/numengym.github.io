// Each encounter's creature type, as the classic tooltip has it (a hunter tracks it: Improved Tracking). 'none' is a
// boss of no type (Not specified), which no tracking finds; an encounter left out (the training dummies) counts as
// whatever you track, as wowsims takes every target. Sources: warcraft.wiki.gg and Wowpedia's boss pages, classic
// raid guides; Kurinnaxx, Moam, Buru and Hakkar list no type.
export const CREATURE_TYPES = {
  brute: 'humanoid',
  onyxia: 'dragonkin',
  // Blackwing Lair: dragonkin all.
  broodlord: 'dragonkin', vaelastrasz: 'dragonkin', chromaggus: 'dragonkin', nefarian: 'dragonkin',
  // Naxxramas's Construct and Plague Quarters.
  patchwerk: 'undead', grobbulus: 'undead', gluth: 'undead', loatheb: 'undead',
  // The Ruins of Ahn'Qiraj.
  kurinnaxx: 'none', rajaxx: 'humanoid', moam: 'none', buru: 'none', ayamiss: 'beast', ossirian: 'giant',
  // Hyjal Summit.
  bandalar: 'humanoid', // a keeper of the grove
  gloomlurker: 'elemental', gharalis: 'undead', kathris: 'undead',
  ancientOfDecay: 'elemental', battalion: 'humanoid', // Vaelorian's, whom you pull; Basaltus and Astraea are others
  sylvestris: 'humanoid', anara: 'humanoid', minderel: 'humanoid', stillwind: 'humanoid',
  council: 'humanoid', nythus: 'dragonkin', wildKing: 'humanoid',
};

export const CREATURE_NAMES = { beast: 'Beast', humanoid: 'Humanoid', undead: 'Undead', elemental: 'Elemental', demon: 'Demon', giant: 'Giant', dragonkin: 'Dragonkin', mechanical: 'Mechanical', none: 'Not specified' };
