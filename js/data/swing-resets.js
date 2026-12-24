// The instant casts that restart the melee swing timer (wowsims d9dd5fd / facf72f, EV-0334): a spell whose row states
// SpellInterrupts.InterruptFlags 0x8 (SPELL_INTERRUPT_FLAG_AUTO_ATTACK), neither Attributes[2] 0x20000 (Do Not Reset
// Combat Timers) nor Attributes[6] 0x2000000 (No Swing Reset If Instant), and is not channeled
// (spelldata/attributes.go InstantResetsCombatTimers -> core.SpellFlagInstantResetsSwing). Read from
// sim/core/spelldata/spells_auto_gen.go for the spells the trainer casts in a fight with a melee swing: the in-fight
// consumables' spells (potion, explosive and conjured picks) and the class instants. A hardcast restarts the swing
// unless its row lacks 0x8 (castResets); Lightning Bolt and Hammer of Wrath state 0x2000000, so they restart it only
// when their cast runs. Explosives other than these three state no 0x8 and keep the timer (EV-0088).
export const INSTANT_SWING_RESETS = new Set([
  // Healing potions and draughts: Minor, Lesser, Healing, Greater, Superior (and Combat), Major Healing Potion;
  // Wildvine Potion, Lily Root; Superior and Major Healing Draught; Restored Healing and Mana Potion.
  439, 440, 441, 2024, 4042, 17534, 11387, 18832, 21394, 21393, 1312698, 1312702,
  // Explosives that state it: Brimstone, Magic Candle, Scroll of Greater Cryoblast; and Oil of Immolation.
  143, 1337177, 1302309, 11350,
  // Conjured: Whipper Root Tuber, Tea with Sugar.
  15700, 19199,
  // Barkskin (a druid's, in or out of a form).
  22812,
]);
