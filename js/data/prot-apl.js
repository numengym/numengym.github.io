// Rotation for the Protection spec: the wowsims Forever Protection APL (ui/specs/warrior/protection/apls/
// default.apl.json). The Execute group is shown as of wowsims c9f7c72 (#1136), with its Berserker Stance swap and
// Recklessness behind the hidden "Execute Swap ON/OFF" and "Recklessness ON/OFF" groups, so by default it only casts
// Execute in the last 20 %, where a stance allows it. It casts Heroic Strike VIII, Battle Shout VI and Revenge V, the trainer's top ranks
// (wowsims 163727b). As of wowsims 8acb081 (#856), with the Engineering group naming every
// level 50+ explosive as of 2facf7b: Reckless Swings, Revenge above Shield Slam, Heroic Strike
// from 20 rage above Cleave, and a pre-pull of Bloodrage, Battle Shout, Battle Stance, Retaliation and Defensive
// Stance. Lines the trainer does not model (healthstone, defensive potion, item swaps, Retaliation, the Engineering
// group's explosives other than the one you carry, Mortal Strike and Bloodthirst without the talent) are skipped by the rotation helper. As of wowsims 41db2c3 and 69b290b it builds Sunder Armor to
// 5 stacks right after the Thunder Clap refresh (above Demoralizing Shout) and fills any GCD nothing else takes with
// Sunder, unless Shield Slam is less than 1.5 s from ready. An imported wowsims export with its own APL, or one pasted in Settings, replaces it.
// CD: Offensive Trinkets ends with the Gnomish Battle Chicken (item 10725), aligned to the fight end, as wowsims e5e88c4.
// Its last line, Autocast Other Cooldowns, is shown as of wowsims b484c3d: an on-use item it does not name goes when ready.
// Its Sunder Armor lines stand down while any Expose Armor is on the target (wowsims 9f56a4d, R-0062).
export const PROT_APL = {
	"type": "TypeAPL",
	"prepullActions": [
		{"action":{"castSpell":{"spellId":{"spellId":2687}}},"doAtValue":{"const":{"val":"-6"}}},
		{"action":{"castSpell":{"spellId":{"spellId":11551}}},"doAtValue":{"const":{"val":"-5"}}},
		{"action":{"castSpell":{"spellId":{"spellId":2457}}},"doAtValue":{"const":{"val":"-4"}}},
		{"action":{"castSpell":{"spellId":{"spellId":20230}}},"doAtValue":{"const":{"val":"-1.5"}}},
		{"action":{"castSpell":{"spellId":{"spellId":71}}},"doAtValue":{"const":{"val":"-1"}}},
		{"action":{"castSpell":{"spellId":{"otherId":"OtherActionOffensivePotion"}}},"doAtValue":{"const":{"val":"-1.5s"}}}
	],
	"priorityList": [
		{"hide":true,"action":{"groupReference":{"groupName":"Execute Swap ON/OFF"}}},
		{"hide":true,"action":{"groupReference":{"groupName":"Recklessness ON/OFF"}}},
		{"action":{"groupReference":{"groupName":"Engineering"}}},
		{"action":{"groupReference":{"groupName":"CD: Offensive Trinkets"}}},
		{"action":{"condition":{"and":{"vals":[{"not":{"val":{"variableRef":{"name":"Defensive Cooldown Active"}}}},{"cmp":{"op":"OpLe","lhs":{"currentHealthPercent":{}},"rhs":{"const":{"val":"40%"}}}}]}},"castSpell":{"spellId":{"spellId":12975}}}},
		{"hide":true,"action":{"schedule":{"schedule":"0s, 0s","innerAction":{"castSpell":{"spellId":{"spellId":12975}}}}}},
		{"action":{"groupReference":{"groupName":"CD: Shield Wall Dual Wield"}}},
		{"action":{"condition":{"and":{"vals":[{"cmp":{"op":"OpLe","lhs":{"currentHealthPercent":{}},"rhs":{"const":{"val":"35%"}}}},{"not":{"val":{"variableRef":{"name":"Defensive Cooldown Active"}}}}]}},"castSpell":{"spellId":{"spellId":871}}}},
		{"hide":true,"action":{"schedule":{"schedule":"0s, 0s","innerAction":{"castSpell":{"spellId":{"spellId":871}}}}}},
		{"action":{"condition":{"and":{"vals":[{"not":{"val":{"variableRef":{"name":"Defensive Cooldown Active"}}}},{"cmp":{"op":"OpLe","lhs":{"currentHealthPercent":{}},"rhs":{"const":{"val":"50%"}}}}]}},"castSpell":{"spellId":{"spellId":20594}}}},
		{"action":{"condition":{"and":{"vals":[{"not":{"val":{"variableRef":{"name":"Defensive Cooldown Active"}}}},{"cmp":{"op":"OpLe","lhs":{"currentHealthPercent":{}},"rhs":{"const":{"val":"50%"}}}}]}},"castSpell":{"spellId":{"spellId":1299026}}}},
		{"action":{"condition":{"cmp":{"op":"OpLe","lhs":{"currentHealthPercent":{}},"rhs":{"const":{"val":"30%"}}}},"castSpell":{"spellId":{"itemId":9421}}}},
		{"action":{"condition":{"cmp":{"op":"OpLe","lhs":{"currentHealthPercent":{}},"rhs":{"const":{"val":"35%"}}}},"castSpell":{"spellId":{"otherId":"OtherActionDefensivePotion"}}}},
		{"action":{"castSpell":{"spellId":{"otherId":"OtherActionOffensivePotion"}}}},
		{"action":{"castSpell":{"spellId":{"spellId":1329555}}}},
		{"action":{"castSpell":{"spellId":{"otherId":"OtherActionResourcePotion"}}}},
		{"action":{"castSpell":{"spellId":{"spellId":12328}}}},
		{"action":{"groupReference":{"groupName":"CD: Racials"}}},
		{"action":{"condition":{"or":{"vals":[{"cmp":{"op":"OpGe","lhs":{"currentRage":{}},"rhs":{"const":{"val":"40"}}}},{"and":{"vals":[{"auraIsInactive":{"auraId":{"spellId":11601},"includeReactionTime":true}},{"cmp":{"op":"OpLe","lhs":{"spellTimeToReady":{"spellId":{"spellId":11601}}},"rhs":{"const":{"val":"1.5s"}}}}]}}]}},"castSpell":{"spellId":{"spellId":2565}}}},
		{"action":{"condition":{"and":{"vals":[{"cmp":{"op":"OpGt","lhs":{"numberTargets":{}},"rhs":{"const":{"val":"1"}}}}]}},"castSpell":{"spellId":{"spellId":12723}}}},
		{"action":{"condition":{"and":{"vals":[{"cmp":{"op":"OpGt","lhs":{"numberTargets":{}},"rhs":{"const":{"val":"2"}}}}]}},"castSpell":{"spellId":{"spellId":11581,"rank":6}}}},
		{"action":{"groupReference":{"groupName":"Execute"}}},
		{"action":{"castSpell":{"spellId":{"spellId":11601}}}},
		{"action":{"castSpell":{"spellId":{"spellId":23925,"rank":4}}}},
		{"action":{"castSpell":{"spellId":{"spellId":23894,"rank":4}}}},
		{"action":{"castSpell":{"spellId":{"spellId":21553,"rank":4}}}},
		{"action":{"condition":{"and":{"vals":[{"cmp":{"op":"OpGt","lhs":{"numberTargets":{}},"rhs":{"const":{"val":"1"}}}}]}},"castSpell":{"spellId":{"spellId":11581,"rank":6}}}},
		{"action":{"condition":{"and":{"vals":[{"auraIsInactive":{"sourceUnit":{"type":"CurrentTarget"},"auraId":{"spellId":27648}}},{"cmp":{"op":"OpLe","lhs":{"auraRemainingTime":{"sourceUnit":{"type":"CurrentTarget"},"auraId":{"spellId":11581}}},"rhs":{"const":{"val":"6s"}}}}]}},"castSpell":{"spellId":{"spellId":11581,"rank":6}}}},
		{"action":{"condition":{"not":{"val":{"or":{"vals":[{"cmp":{"op":"OpGe","lhs":{"auraNumStacks":{"sourceUnit":{"type":"CurrentTarget"},"auraId":{"spellId":11597}}},"rhs":{"const":{"val":"5"}}}},{"auraIsActive":{"sourceUnit":{"type":"CurrentTarget"},"auraId":{"spellId":11198,"tag":-1}}},{"auraIsActive":{"sourceUnit":{"type":"CurrentTarget"},"auraId":{"spellId":11198}}}]}}}},"castSpell":{"spellId":{"spellId":11597,"rank":5}}}},
		{"action":{"condition":{"and":{"vals":[{"auraShouldRefresh":{"sourceUnit":{"type":"CurrentTarget"},"auraId":{"spellId":11556},"maxOverlap":{"const":{"val":"6s"}}}}]}},"castSpell":{"spellId":{"spellId":11556,"rank":5}}}},
		{"action":{"condition":{"and":{"vals":[{"not":{"val":{"auraIsKnown":{"auraId":{"spellId":11551,"tag":-1}}}}},{"not":{"val":{"auraIsKnown":{"auraId":{"spellId":25289,"tag":-1}}}}},{"cmp":{"op":"OpLe","lhs":{"auraRemainingTime":{"auraId":{"spellId":11551}}},"rhs":{"const":{"val":"10s"}}}}]}},"castSpell":{"spellId":{"spellId":11551}}}},
		{"action":{"condition":{"and":{"vals":[{"auraIsInactive":{"sourceUnit":{"type":"CurrentTarget"},"auraId":{"spellId":11574},"includeReactionTime":true}},{"or":{"vals":[{"and":{"vals":[{"not":{"val":{"variableRef":{"name":"Shield Equipped"}}}}]}},{"and":{"vals":[{"variableRef":{"name":"Shield Equipped"}},{"variableRef":{"name":"Delay Check"}}]}}]}}]}},"castSpell":{"spellId":{"spellId":11574,"rank":7}}}},
		{"action":{"condition":{"not":{"val":{"or":{"vals":[{"not":{"val":{"or":{"vals":[{"cmp":{"op":"OpLt","lhs":{"auraNumStacks":{"sourceUnit":{"type":"CurrentTarget"},"auraId":{"spellId":11597},"includeReactionTime":true}},"rhs":{"const":{"val":"5"}}}},{"and":{"vals":[{"variableRef":{"name":"Delay Check"}},{"cmp":{"op":"OpLe","lhs":{"auraRemainingTime":{"sourceUnit":{"type":"CurrentTarget"},"auraId":{"spellId":11597}}},"rhs":{"const":{"val":"10s"}}}}]}}]}}}},{"auraIsActive":{"sourceUnit":{"type":"CurrentTarget"},"auraId":{"spellId":11198,"tag":-1}}},{"auraIsActive":{"sourceUnit":{"type":"CurrentTarget"},"auraId":{"spellId":11198}}}]}}}},"castSpell":{"spellId":{"spellId":11597,"rank":5}}}},
		{"action":{"condition":{"and":{"vals":[{"cmp":{"op":"OpEq","lhs":{"numberTargets":{}},"rhs":{"const":{"val":"1"}}}},{"cmp":{"op":"OpGe","lhs":{"currentRage":{}},"rhs":{"const":{"val":"20"}}}}]}},"castSpell":{"spellId":{"spellId":11567,"tag":1}}}},
		{"action":{"condition":{"and":{"vals":[{"cmp":{"op":"OpGt","lhs":{"numberTargets":{}},"rhs":{"const":{"val":"1"}}}},{"cmp":{"op":"OpGe","lhs":{"currentRage":{}},"rhs":{"const":{"val":"40"}}}}]}},"castSpell":{"spellId":{"spellId":20569,"tag":1}}}},
		{"action":{"condition":{"cmp":{"op":"OpLt","lhs":{"currentRage":{}},"rhs":{"const":{"val":"90"}}}},"castSpell":{"spellId":{"spellId":2687}}}},
		{"action":{"condition":{"const":{"val":"false"}},"castSpell":{"spellId":{"spellId":1719}}}},
		{"action":{"condition":{"const":{"val":"false"}},"castSpell":{"spellId":{"spellId":20230}}}},
		{"action":{"condition":{"or":{"vals":[{"not":{"val":{"variableRef":{"name":"Shield Equipped"}}}},{"variableRef":{"name":"Delay Check"}}]}},"castSpell":{"spellId":{"spellId":11597,"rank":5}}}},
		{"action":{"autocastOtherCooldowns":{}}}
	],
	"groups": [
		{"name":"Execute Swap ON/OFF","actions":[{"action":{}}]},
		{"name":"Recklessness ON/OFF","actions":[{"action":{}}]},
		{"name":"Engineering","actions":[{"action":{"castSpell":{"spellId":{"itemId":10646}}}},{"action":{"castSpell":{"spellId":{"itemId":260817}}}},{"action":{"castSpell":{"spellId":{"itemId":276145}}}},{"action":{"castSpell":{"spellId":{"itemId":16005}}}},{"action":{"castSpell":{"spellId":{"itemId":260816}}}},{"action":{"castSpell":{"spellId":{"itemId":11566}}}},{"action":{"castSpell":{"spellId":{"itemId":10830}}}},{"action":{"castSpell":{"spellId":{"itemId":15993}}}},{"action":{"castSpell":{"spellId":{"itemId":284868}}}},{"action":{"castSpell":{"spellId":{"itemId":260814}}}},{"action":{"castSpell":{"spellId":{"itemId":18588}}}}]},
		{"name":"CD: Offensive Trinkets","actions":[{"action":{"castSpell":{"spellId":{"itemId":21670}}}},{"action":{"castSpell":{"spellId":{"itemId":22954}}}},{"action":{"castSpell":{"spellId":{"itemId":23041}}}},{"action":{"castSpell":{"spellId":{"itemId":272440}}}},{"action":{"castSpell":{"spellId":{"itemId":272437}}}},{"action":{"castSpell":{"spellId":{"itemId":13965}}}},{"action":{"condition":{"multipleCdUsages":{"targetSpellId":{"itemId":10725},"offset":{"const":{"val":"0ms"}},"alignCdEnd":true}},"castSpell":{"spellId":{"itemId":10725}}}}]},
		{"name":"CD: Racials","actions":[{"action":{"castSpell":{"spellId":{"spellId":20572}}}},{"action":{"castSpell":{"spellId":{"spellId":20554}}}},{"action":{"castSpell":{"spellId":{"spellId":1259813}}}},{"action":{"castSpell":{"spellId":{"spellId":1259799}}}}]},
		{"name":"Execute","actions":[{"action":{"condition":{"and":{"vals":[{"actionGroupUsed":{"name":"Execute Swap ON/OFF"}},{"isExecutePhase":{"threshold":"E20"}}]}},"castSpell":{"spellId":{"spellId":2458}}}},{"action":{"condition":{"and":{"vals":[{"actionGroupUsed":{"name":"Recklessness ON/OFF"}},{"isExecutePhase":{"threshold":"E20"}}]}},"castSpell":{"spellId":{"spellId":1719}}}},{"action":{"condition":{"isExecutePhase":{"threshold":"E20"}},"castSpell":{"spellId":{"spellId":20662,"rank":5}}}}]},
		{"name":"CD: Shield Wall Dual Wield","actions":[{"action":{"condition":{"and":{"vals":[{"not":{"val":{"variableRef":{"name":"Shield Equipped"}}}},{"not":{"val":{"variableRef":{"name":"Defensive Cooldown Active"}}}},{"cmp":{"op":"OpLe","lhs":{"currentHealthPercent":{}},"rhs":{"const":{"val":"35%"}}}},{"spellIsReady":{"spellId":{"spellId":871}}}]}},"strictSequence":{"actions":[{"itemSwap":{"swapSet":"Swap1"}},{"castSpell":{"spellId":{"spellId":871}}}]}}},{"action":{"condition":{"and":{"vals":[{"auraIsInactive":{"auraId":{"spellId":871},"includeReactionTime":true}},{"not":{"val":{"spellIsReady":{"spellId":{"spellId":871}}}}}]}},"itemSwap":{"swapSet":"Main"}}}]}
	],
	"valueVariables": [
		{"name":"Delay Check","value":{"and":{"vals":[{"cmp":{"op":"OpGe","lhs":{"spellTimeToReady":{"spellId":{"spellId":23925,"rank":4}}},"rhs":{"const":{"val":"1.5s"}}}}]}}},
		{"name":"Shield Equipped","value":{"cmp":{"op":"OpEq","lhs":{"autoSwingTime":{"autoType":"OffHand"}},"rhs":{"const":{"val":"0s"}}}}},
		{"name":"Defensive Cooldown Active","value":{"or":{"vals":[{"auraIsActive":{"auraId":{"spellId":12975}}},{"auraIsActive":{"auraId":{"spellId":871}}},{}]}}}
	]
};
