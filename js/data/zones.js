// Zones (areas) a fight can take place in. A zone sets the arena's look and whether the Natural flasks give
// their zone bonus: wowsims sim/common/forever/consumables_natural_flasks.go grants it only when the encounter's
// zone is one of NaturalFlaskZones (Mount Hyjal 616, Hyjal Summit 16597, The Barrow Deeps 16871) or an area inside
// one (wowsims e27a7c4, #1505). Zone ids are the game's AreaTable ids as wowsims db.json lists them.
export const ZONES = {
  hyjalSummit: { name: 'Hyjal Summit', gameId: 16597, flaskBonus: true, note: '20-player raid at the peak of Mount Hyjal, by Nordrassil' },
  barrowDeeps: { name: 'The Barrow Deeps', gameId: 16871, flaskBonus: true, note: '10-player raid beneath Mount Hyjal' },
  mountHyjal: { name: 'Mount Hyjal', gameId: 616, flaskBonus: true, note: 'The open world of Mount Hyjal' },
  trainingGrounds: { name: 'Training Grounds', gameId: null, flaskBonus: false, note: 'A practice yard outside Hyjal: Natural flasks give Stamina only' },
};

export const DEFAULT_ZONE = 'hyjalSummit';

// The four Natural flasks (items) whose zone bonus wowsims applies.
export const NATURAL_FLASKS = new Set([274273, 274274, 274275, 274276]);
