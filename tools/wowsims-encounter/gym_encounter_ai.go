package encounters

import (
	"bytes"
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"slices"
	"time"

	"github.com/wowsims/forever/sim/core"
	"github.com/wowsims/forever/sim/core/proto"
	"github.com/wowsims/forever/sim/core/stats"
)

// Bosses played from data: each JSON file in gym_encounters is one encounter exported by Numen Gym's
// tools/export-encounter.mjs, and the types below are its format. One AI plays them all, so a new boss needs a new file
// and no Go. The sim has no positions: an ability the raid walks out of is cast and hits nobody.

//go:embed gym_encounters/*.json
var gymEncounterFiles embed.FS

// The chance that the raid's kill of an add is yours, as the Dynamic Adds preset has it.
const gymAddKillShare = dynamicAddKillSharePercent / 100.0

type gymEncounter struct {
	Format         string       `json:"format"`
	Version        int          `json:"version"`
	Source         string       `json:"source"`
	Key            string       `json:"key"`
	Raid           string       `json:"raid"`
	Name           string       `json:"name"`
	NpcID          int32        `json:"npcId"`
	MobType        string       `json:"mobType"`
	CreatureFamily string       `json:"creatureFamily"`
	ArmorClass     string       `json:"armorClass"` // The creature class its armor is that of, a warrior's when empty.
	Level          int32        `json:"level"`
	MapDifficulty  int32        `json:"mapDifficulty"`
	RaidSize       int          `json:"raidSize"` // Among how many an ability that hits some raiders picks them.
	Health         float64      `json:"health"`
	Melee          gymMelee     `json:"melee"`
	Phases         []gymPhase   `json:"phases"`
	Enrage         *gymEnrage   `json:"enrage"`
	Mates          []gymMate    `json:"mates"`
	Abilities      []gymAbility `json:"abilities"`
	Pulses         []gymPulse   `json:"pulses"`
	Adds           []gymAdd     `json:"adds"`
	Notes          []string     `json:"notes"` // What is estimated or left out, for the reader.
}

// The swing before armor and before the content's creature melee mod. The spread and attack power are the boss's own in
// every phase.
type gymMelee struct {
	MinBaseDamage float64 `json:"minBaseDamage"`
	SwingSeconds  float64 `json:"swingSeconds"`
	Spread        float64 `json:"spread"`
	AttackPower   float64 `json:"attackPower"`
}

// A phase lasts a set time, until a share of the boss's health, or until a group of adds is dead; one with none of them is
// the last. The sim ends its fights by the clock, so a share of health is that share of the fight's length.
type gymPhase struct {
	Key          string    `json:"key"`
	Name         string    `json:"name"`
	LastsSeconds float64   `json:"lastsSeconds"`
	UntilHealth  float64   `json:"untilHealth"`
	UntilDead    string    `json:"untilDead"`
	Next         string    `json:"next"` // The one after this in the list when empty.
	Melee        *gymMelee `json:"melee"`
	Stunned      bool      `json:"stunned"`
	Away         bool      `json:"away"`        // Not to be hurt: the raid turns to the adds.
	DamageTaken  float64   `json:"damageTaken"` // A multiplier, 0 for none.
}

type gymEnrage struct {
	AtHealth float64 `json:"atHealth"`
	Damage   float64 `json:"damage"` // Multiplies his swing.
}

// Another boss fought with the first, on the same health.
type gymMate struct {
	Key   string `json:"key"`
	Name  string `json:"name"`
	NpcID int32  `json:"npcId"`
}

type gymAbility struct {
	SpellID        int32            `json:"spellId"` // 0 for what no spell in the log stands for, such as reinforcements.
	Name           string           `json:"name"`
	Caster         string           `json:"caster"` // The key of a mate or an add, the boss when empty.
	CasterSlot     int              `json:"casterSlot"`
	Target         string           `json:"target"`  // "tank", "raid" or "none".
	Raiders        float64          `json:"raiders"` // How many of the raid it hits on average, 0 for all.
	WithinYards    float64          `json:"withinYards"`
	School         string           `json:"school"`
	Damage         float64          `json:"damage"`  // Before armor and resistances.
	GrowsTo        int              `json:"growsTo"` // It hits this many times as hard in the end of a phase, once more with every GrowsEvery hits.
	GrowsEvery     int              `json:"growsEvery"`
	IgnoresArmor   bool             `json:"ignoresArmor"` // It and its dot.
	CastSeconds    float64          `json:"castSeconds"`
	ChannelSeconds float64          `json:"channelSeconds"`
	AtHealth       []float64        `json:"atHealth"` // The shares of his health at which he starts it.
	Timers         []gymTimer       `json:"timers"`
	Avoided        bool             `json:"avoided"` // For the reader: its target is "none".
	Ticks          *gymTicks        `json:"ticks"`
	Dot            *gymDot          `json:"dot"`
	Summons        map[string][]int `json:"summons"` // How many of each add the first cast brings, the second, and so on.
	SummonDelay    float64          `json:"summonDelay"`
}

// When an ability lands: seconds from the pull, or from the start of the phase it names.
type gymTimer struct {
	Phase     string    `json:"phase"`
	LandsAt   []float64 `json:"landsAt"`
	ThenEvery float64   `json:"thenEvery"` // Seconds between landings after the last of those, 0 for no more.
}

// Hits on the whole raid, or on some of it each time, that follow a cast.
type gymTicks struct {
	Raiders      float64 `json:"raiders"`
	Count        int     `json:"count"`
	Damage       float64 `json:"damage"`
	FirstSeconds float64 `json:"firstSeconds"`
	EverySeconds float64 `json:"everySeconds"`
}

type gymDot struct {
	Damage       float64    `json:"damage"`
	EverySeconds float64    `json:"everySeconds"`
	LastsSeconds [2]float64 `json:"lastsSeconds"` // It ends at a random time between them: the raid's healers dispel it.
	Burst        *gymBurst  `json:"burst"`
}

// The damage a dot does as it ends, to its carrier or to the whole raid.
type gymBurst struct {
	SpellID int32   `json:"spellId"` // The dot's own when 0.
	Damage  float64 `json:"damage"`
	Raid    bool    `json:"raid"`
}

// Damage that goes on and on: a boss's to the whole raid, through the fight or a phase; or an add's while it lives.
type gymPulse struct {
	SpellID      int32   `json:"spellId"`
	Name         string  `json:"name"`
	School       string  `json:"school"`
	Damage       float64 `json:"damage"`
	On           string  `json:"on"` // An add's: "all", "some" or "held", the raider it holds.
	Raiders      float64 `json:"raiders"`
	Phase        string  `json:"phase"`
	FirstSeconds float64 `json:"firstSeconds"`
	EverySeconds float64 `json:"everySeconds"`
}

type gymAdd struct {
	Key            string    `json:"key"`
	Name           string    `json:"name"`
	NpcID          int32     `json:"npcId"`
	MobType        string    `json:"mobType"`
	CreatureFamily string    `json:"creatureFamily"`
	Count          int       `json:"count"` // How many can be up at once.
	Health         float64   `json:"health"`
	LifeSeconds    float64   `json:"lifeSeconds"`
	InReach        bool      `json:"inReach"` // Whether it fights beside the boss. One that does not is no target: only its damage is there.
	AtPull         bool      `json:"atPull"`
	RunSeconds     float64   `json:"runSeconds"` // How long it takes to reach the boss, where its life starts.
	Pulse          *gymPulse `json:"pulse"`
}

var gymSchools = map[string]core.SpellSchool{
	"physical": core.SpellSchoolPhysical,
	"arcane":   core.SpellSchoolArcane,
	"fire":     core.SpellSchoolFire,
	"frost":    core.SpellSchoolFrost,
	"holy":     core.SpellSchoolHoly,
	"nature":   core.SpellSchoolNature,
	"shadow":   core.SpellSchoolShadow,
}

// ---- reading and registering ----

func addGymEncounters() {
	files, err := fs.Glob(gymEncounterFiles, "gym_encounters/*.json")
	if err != nil {
		panic(err)
	}
	for _, file := range files {
		data, err := gymEncounterFiles.ReadFile(file)
		if err != nil {
			panic(err)
		}
		encounter, err := parseGymEncounter(data)
		if err != nil {
			panic(fmt.Sprintf("%s: %s", file, err))
		}
		registerGymEncounter(encounter)
	}
}

// Reads an export. A field or a name this AI does not know is an error, so an export it would play only in part is
// refused.
func parseGymEncounter(data []byte) (*gymEncounter, error) {
	encounter := &gymEncounter{}
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(encounter); err != nil {
		return nil, err
	}
	if err := encounter.check(); err != nil {
		return nil, err
	}
	return encounter, nil
}

func (encounter *gymEncounter) check() error {
	if encounter.Format != "numen-gym-encounter" || encounter.Version != 2 {
		return fmt.Errorf("unknown format %q version %d", encounter.Format, encounter.Version)
	}
	if encounter.RaidSize < 1 || encounter.Melee.MinBaseDamage <= 0 || encounter.Melee.SwingSeconds <= 0 {
		return fmt.Errorf("no raid size or swing")
	}
	if _, ok := proto.Class_value[encounter.ArmorClass]; !ok && encounter.ArmorClass != "" {
		return fmt.Errorf("unknown class %q", encounter.ArmorClass)
	}
	types := func(mobType, family string) error {
		if _, ok := proto.MobType_value[mobType]; !ok && mobType != "" {
			return fmt.Errorf("unknown mob type %q", mobType)
		}
		if _, ok := proto.CreatureFamily_value[family]; !ok && family != "" {
			return fmt.Errorf("unknown creature family %q", family)
		}
		return nil
	}
	if err := types(encounter.MobType, encounter.CreatureFamily); err != nil {
		return err
	}

	phases, slots := map[string]bool{"": true}, map[string]int{"": 1}
	for _, phase := range encounter.Phases {
		phases[phase.Key] = true
	}
	for _, mate := range encounter.Mates {
		slots[mate.Key] = 1
	}
	adds := map[string]bool{"": true}
	for _, add := range encounter.Adds {
		adds[add.Key], slots[add.Key] = true, add.Count
		if err := types(add.MobType, add.CreatureFamily); err != nil {
			return err
		}
		if add.LifeSeconds <= 0 || add.Count < 1 {
			return fmt.Errorf("add %s needs a life and a count", add.Key)
		}
		if pulse := add.Pulse; pulse != nil {
			if gymSchools[pulse.School] == 0 || pulse.EverySeconds <= 0 || !slices.Contains([]string{"all", "some", "held"}, pulse.On) {
				return fmt.Errorf("%s: bad school, interval or target", pulse.Name)
			}
		}
	}
	for _, phase := range encounter.Phases {
		if !phases[phase.Next] || !adds[phase.UntilDead] {
			return fmt.Errorf("phase %s: unknown phase %q or add %q", phase.Key, phase.Next, phase.UntilDead)
		}
	}
	for _, pulse := range encounter.Pulses {
		if gymSchools[pulse.School] == 0 || pulse.EverySeconds <= 0 || !phases[pulse.Phase] {
			return fmt.Errorf("%s: bad school, interval or phase", pulse.Name)
		}
	}
	for _, ability := range encounter.Abilities {
		fail := func(what string) error { return fmt.Errorf("%s: %s", ability.Name, what) }
		if gymSchools[ability.School] == 0 {
			return fail("unknown school " + ability.School)
		}
		if !slices.Contains([]string{"tank", "raid", "none"}, ability.Target) {
			return fail("unknown target " + ability.Target)
		}
		if ability.CasterSlot >= slots[ability.Caster] {
			return fail("unknown caster " + ability.Caster)
		}
		if (len(ability.AtHealth) == 0) == (len(ability.Timers) == 0) {
			return fail("needs either timers or health marks")
		}
		if ability.SpellID == 0 && !ability.isEvent() {
			return fail("no spell id")
		}
		for _, timer := range ability.Timers {
			if len(timer.LandsAt) == 0 || !phases[timer.Phase] {
				return fail("a timer with no first time, or for no phase")
			}
		}
		if ability.GrowsTo > 0 && ability.GrowsEvery < 1 {
			return fail("grows every how many hits?")
		}
		if dot := ability.Dot; dot != nil && (dot.EverySeconds <= 0 || dot.LastsSeconds[1] < dot.LastsSeconds[0]) {
			return fail("bad dot")
		}
		for key, counts := range ability.Summons {
			if key == "" || !adds[key] || len(counts) == 0 {
				return fail("unknown add " + key)
			}
		}
	}
	return nil
}

func registerGymEncounter(encounter *gymEncounter) {
	armor := core.CreatureArmor(encounter.Level, proto.Class(proto.Class_value[encounter.ArmorClass]))
	target := func(id int32, name, mobType, family string, health float64) *proto.Target {
		return &proto.Target{
			Id:             id,
			Name:           name,
			Level:          encounter.Level,
			MobType:        proto.MobType(proto.MobType_value[mobType]),
			CreatureFamily: proto.CreatureFamily(proto.CreatureFamily_value[family]),
			// Nobody modelled here tanks it.
			TankIndex:       -1,
			SecondTankIndex: -1,
			Stats:           stats.Stats{stats.Health: health, stats.Armor: armor}.ToProtoArray(),
			SpellSchool:     proto.SpellSchool_SpellSchoolPhysical,
			SwingSpeed:      2,
		}
	}
	var paths []string
	register := func(preset *core.PresetTarget, count int) {
		if preset.PathPrefix = encounter.Raid; len(paths) > 0 {
			preset.PathPrefix += "/" + encounter.Name // Two bosses have Treants.
		}
		core.AddPresetTarget(preset)
		for range count {
			paths = append(paths, preset.Path())
		}
	}

	boss := target(encounter.NpcID, encounter.Name, encounter.MobType, encounter.CreatureFamily, encounter.Health)
	boss.TankIndex, boss.SecondTankIndex = 0, 0
	boss.Stats[stats.AttackPower] = encounter.Melee.AttackPower
	boss.SwingSpeed = encounter.Melee.SwingSeconds
	boss.MinBaseDamage = encounter.Melee.MinBaseDamage
	boss.DamageSpread = encounter.Melee.Spread
	boss.ParryHaste, boss.CanCrush = true, true
	register(&core.PresetTarget{
		Config:        boss,
		MapDifficulty: encounter.MapDifficulty,
		AI:            func() core.TargetAI { return &gymBossAI{encounter: encounter} },
	}, 1)
	for i := range encounter.Mates {
		mate := &encounter.Mates[i]
		register(&core.PresetTarget{
			Config: target(mate.NpcID, mate.Name, encounter.MobType, encounter.CreatureFamily, encounter.Health),
			AI:     func() core.TargetAI { return &gymMateAI{encounter: encounter, mate: mate} },
		}, 1)
	}
	for i := range encounter.Adds {
		add := &encounter.Adds[i]
		if !add.InReach {
			continue
		}
		config := target(add.NpcID, add.Name, add.MobType, add.CreatureFamily, add.Health)
		config.DisabledAtStart = !add.AtPull
		register(&core.PresetTarget{
			Config: config,
			AI:     func() core.TargetAI { return &gymAddAI{encounter: encounter, add: add} },
		}, add.Count)
	}
	core.AddPresetEncounter(encounter.Name, paths)
}

// ---- damage ----

func gymAfter(sim *core.Simulation, at time.Duration, do func(sim *core.Simulation)) {
	sim.AddPendingAction(core.NewDelayedAction(core.DelayedActionOptions{DoAt: at, OnAction: do}))
}

// A spell that only does damage, on the unit whose it is. The tags tell an ability's parts apart in the results.
const (
	gymTagDot   int32 = 1
	gymTagBurst int32 = 2
)

func gymDamageSpell(unit *core.Unit, id, tag int32, school string, ignoresArmor bool) *core.Spell {
	config := core.SpellConfig{
		ActionID:         core.ActionID{SpellID: id, Tag: tag},
		SpellSchool:      gymSchools[school],
		DefenseType:      core.DefenseTypeMagic,
		ProcMask:         core.ProcMaskSpellDamage,
		DamageMultiplier: 1,
		ThreatMultiplier: 1,
	}
	if config.SpellSchool == core.SpellSchoolPhysical {
		config.DefenseType = core.DefenseTypeMelee
		config.ProcMask = core.ProcMaskMeleeMHSpecial
	}
	if ignoresArmor {
		config.Flags |= core.SpellFlagIgnoreResists
	}
	return unit.GetOrRegisterSpell(config)
}

func gymHit(sim *core.Simulation, spell *core.Spell, player *core.Unit, damage float64, periodic bool) {
	switch {
	case damage <= 0 || !player.IsEnabled():
	case periodic:
		spell.DealPeriodicDamage(sim, spell.CalcDamage(sim, player, damage, spell.OutcomeAlwaysHit))
	default:
		spell.CalcAndDealDamage(sim, player, damage, spell.OutcomeAlwaysHit)
	}
}

func gymHitRaid(sim *core.Simulation, spell *core.Spell, damage float64, periodic bool) {
	for _, player := range sim.Raid.AllPlayerUnits {
		gymHit(sim, spell, player, damage, periodic)
	}
}

// Everyone, or so many of the raid at random: each player here is hit as often as any one of the whole raid is.
func (encounter *gymEncounter) victims(sim *core.Simulation, raiders float64) []*core.Unit {
	players := sim.Raid.AllPlayerUnits
	if raiders == 0 {
		return players
	}
	chance := raiders / float64(max(encounter.RaidSize, len(players)))
	var hit []*core.Unit
	for _, player := range players {
		if sim.RandomFloat("Gym raider hit") < chance {
			hit = append(hit, player)
		}
	}
	return hit
}

// ---- the casts ----

// One of the encounter's abilities, and when it lands next.
type gymCast struct {
	*gymAbility
	unit            *core.Unit
	spell           *core.Spell
	dotSpell, burst *core.Spell
	castTime        time.Duration
	timer           *gymTimer // The one running, nil between its phases.
	base            time.Duration
	times           []time.Duration // The landings listed, from the pull.
	landed, brought int
	landsAt         time.Duration
	arrivesAt       time.Duration // When the adds it has called come.
	armed           int           // Counts what sets landsAt, so that an event waiting for an old one lets it pass.
	stacks          int
	dotOn           map[*core.Unit]int // Counts the dots a player got, for the last one replaces the one before.
}

// Reinforcements and the like: they come whatever the boss is doing.
func (ability *gymAbility) isEvent() bool {
	return ability.CastSeconds == 0 && ability.ChannelSeconds == 0 && ability.Target == "none" && len(ability.Summons) > 0
}

func (cast *gymCast) startsAt() time.Duration {
	if cast.landsAt == core.NeverExpires {
		return core.NeverExpires
	}
	return cast.landsAt - cast.castTime
}

// Starts the clock of its timer for a phase ("" from the pull), or stops one of another phase.
func (cast *gymCast) enterPhase(phase string, now time.Duration) bool {
	for i := range cast.Timers {
		timer := &cast.Timers[i]
		if timer.Phase != phase {
			continue
		}
		cast.timer, cast.base, cast.landed, cast.stacks = timer, now, 0, 0
		cast.times = cast.times[:0]
		for _, at := range timer.LandsAt {
			cast.times = append(cast.times, now+core.DurationFromSeconds(at))
		}
		cast.landsAt = cast.times[0]
		return true
	}
	if cast.timer != nil && cast.timer.Phase != "" {
		cast.timer, cast.landsAt = nil, core.NeverExpires
		return true
	}
	return false
}

// The next landing after one now: the next listed time (no sooner than its cast allows), or the steady interval.
func (cast *gymCast) schedule(now time.Duration) {
	cast.landed++
	switch {
	case cast.landed < len(cast.times):
		cast.landsAt = max(now+cast.castTime, cast.times[cast.landed])
	case cast.timer != nil && cast.timer.ThenEvery > 0:
		cast.landsAt = now + core.DurationFromSeconds(cast.timer.ThenEvery)
	default:
		cast.landsAt = core.NeverExpires
	}
}

func (ai *gymBossAI) land(sim *core.Simulation, cast *gymCast) {
	cast.schedule(sim.CurrentTime)
	damage := cast.Damage
	if cast.GrowsTo > 0 {
		damage *= float64(min(cast.stacks/cast.GrowsEvery+1, cast.GrowsTo))
		cast.stacks++
	}
	switch cast.Target {
	case "tank":
		if tank := cast.unit.CurrentTarget; tank != nil {
			gymHit(sim, cast.spell, tank, damage, false)
			ai.putDot(sim, cast, tank)
		}
	case "raid":
		for _, player := range ai.encounter.victims(sim, cast.Raiders) {
			if cast.WithinYards > 0 && player.DistanceFromTarget > cast.WithinYards {
				continue
			}
			gymHit(sim, cast.spell, player, damage, false)
			ai.putDot(sim, cast, player)
		}
	}
	if ticks := cast.Ticks; ticks != nil {
		for i := range ticks.Count {
			gymAfter(sim, sim.CurrentTime+core.DurationFromSeconds(ticks.FirstSeconds+float64(i)*ticks.EverySeconds), func(sim *core.Simulation) {
				for _, player := range ai.encounter.victims(sim, ticks.Raiders) {
					gymHit(sim, cast.spell, player, ticks.Damage, true)
				}
			})
		}
	}
	if len(cast.Summons) > 0 {
		cast.arrivesAt = sim.CurrentTime + core.DurationFromSeconds(cast.SummonDelay)
		nth := cast.brought
		cast.brought++
		gymAfter(sim, cast.arrivesAt, func(sim *core.Simulation) {
			cast.arrivesAt = core.NeverExpires
			ai.bring(sim, cast, nth)
		})
	}
}

func (ai *gymBossAI) putDot(sim *core.Simulation, cast *gymCast, player *core.Unit) {
	dot := cast.Dot
	if dot == nil || !player.IsEnabled() {
		return
	}
	cast.dotOn[player]++
	nth := cast.dotOn[player]
	lasts := dot.LastsSeconds[0]
	if dot.LastsSeconds[1] > lasts {
		lasts += sim.RandomFloat("Gym dispel") * (dot.LastsSeconds[1] - lasts)
	}
	after := func(seconds float64, do func(sim *core.Simulation)) {
		gymAfter(sim, sim.CurrentTime+core.DurationFromSeconds(seconds), func(sim *core.Simulation) {
			if cast.dotOn[player] == nth {
				do(sim)
			}
		})
	}
	if dot.Damage > 0 {
		for at := dot.EverySeconds; at <= lasts+0.0001; at += dot.EverySeconds {
			after(at, func(sim *core.Simulation) { gymHit(sim, cast.dotSpell, player, dot.Damage, true) })
		}
	}
	if burst := dot.Burst; burst != nil {
		after(lasts, func(sim *core.Simulation) {
			if burst.Raid {
				gymHitRaid(sim, cast.burst, burst.Damage, false)
			} else {
				gymHit(sim, cast.burst, player, burst.Damage, false)
			}
		})
	}
}

// Whoever casts: the boss, a mate or an add, each with a cast of its own at a time.
type gymCaster struct {
	target    *core.Target
	casts     []*gymCast
	casting   *gymCast
	busyUntil time.Duration
}

func (caster *gymCaster) reset() {
	caster.casting, caster.busyUntil = nil, 0
}

// Casts whatever is due, the longest waiting first, and sleeps until the next. An instant one leaves room for the next at
// once; a cast or a channel holds the rest back until it ends.
func (caster *gymCaster) run(sim *core.Simulation) {
	unit := &caster.target.Unit
	if caster.casting != nil {
		return // Its end wakes the caster. A swing can call this too.
	}
	for {
		if caster.busyUntil > sim.CurrentTime {
			unit.ExtendGCDUntil(sim, caster.busyUntil)
			return
		}
		var due *gymCast
		next := core.NeverExpires
		for _, cast := range caster.casts {
			if at := cast.startsAt(); at < next {
				due, next = cast, at
			}
		}
		if next > sim.CurrentTime {
			unit.ExtendGCDUntil(sim, next)
			return
		}
		target := unit.CurrentTarget
		if target == nil {
			target = sim.Raid.AllPlayerUnits[0] // Nobody holds it: a cast still needs somebody to be at.
		}
		if due.castTime > 0 {
			caster.casting = due
		}
		if !due.spell.Cast(sim, target) {
			caster.casting = nil
			unit.ExtendGCDUntil(sim, sim.CurrentTime+core.BossGCD)
			return
		}
		if due.castTime > 0 {
			return
		}
	}
}

// Drops a cast of a phase that is over.
func (caster *gymCaster) stop(sim *core.Simulation) {
	if caster.casting != nil && caster.casting.timer == nil && len(caster.casting.AtHealth) == 0 {
		caster.target.Interrupt(sim)
		caster.casting = nil
	}
	if caster.casting == nil {
		caster.target.SetGCDTimer(sim, sim.CurrentTime)
	}
}

func (ai *gymBossAI) registerCast(caster *gymCaster, cast *gymCast) {
	config := core.SpellConfig{
		ActionID:         core.ActionID{SpellID: cast.SpellID},
		SpellSchool:      gymSchools[cast.School],
		DefenseType:      core.DefenseTypeMagic,
		ProcMask:         core.ProcMaskSpellDamage,
		DamageMultiplier: 1,
		ThreatMultiplier: 1,
		Cast:             core.CastConfig{DefaultCast: core.Cast{CastTime: cast.castTime}, IgnoreHaste: true},
		ApplyEffects: func(sim *core.Simulation, _ *core.Unit, _ *core.Spell) {
			ai.land(sim, cast)
			if cast.ChannelSeconds > 0 {
				caster.busyUntil = sim.CurrentTime + core.DurationFromSeconds(cast.ChannelSeconds)
			}
			if cast.castTime > 0 {
				caster.casting = nil
				caster.target.ExtendGCDUntil(sim, max(sim.CurrentTime, caster.busyUntil))
			}
		},
	}
	if config.SpellSchool == core.SpellSchoolPhysical {
		config.DefenseType = core.DefenseTypeMelee
		config.ProcMask = core.ProcMaskMeleeMHSpecial
	}
	if cast.IgnoresArmor {
		config.Flags |= core.SpellFlagIgnoreResists
	}
	cast.spell = cast.unit.RegisterSpell(config)
}

// ---- the boss ----

type gymBossAI struct {
	encounter *gymEncounter
	boss      *core.Target
	caster    gymCaster
	casts     []*gymCast // Every caster's.
	events    []*gymCast
	pulses    []*core.Spell
	mates     map[string]*gymMateAI
	adds      map[string][]*gymAddSlot

	weapon     core.Weapon // His swing as the encounter was set up: a phase's is in proportion to it.
	phase      *gymPhase
	phaseCount int
	enraged    float64
}

func (ai *gymBossAI) Initialize(target *core.Target, _ *proto.Target) {
	ai.boss = target
	ai.caster.target = target
	ai.weapon = *target.AutoAttacks.MH()

	// The mates and adds among the targets. An add out of reach, or taken out of the encounter, still does its damage.
	ai.mates, ai.adds = map[string]*gymMateAI{}, map[string][]*gymAddSlot{}
	for _, other := range target.Env.Encounter.AllTargets {
		switch other := other.AI.(type) {
		case *gymMateAI:
			if other.encounter == ai.encounter && ai.mates[other.mate.Key] == nil {
				ai.mates[other.mate.Key] = other
			}
		case *gymAddAI:
			if other.encounter == ai.encounter && len(ai.adds[other.add.Key]) < other.add.Count {
				other.slot = &gymAddSlot{ai: ai, add: other.add}
				ai.adds[other.add.Key] = append(ai.adds[other.add.Key], other.slot)
			}
		}
	}
	for i := range ai.encounter.Adds {
		add := &ai.encounter.Adds[i]
		for len(ai.adds[add.Key]) < add.Count {
			slot := &gymAddSlot{ai: ai, add: add}
			slot.register(&target.Unit)
			ai.adds[add.Key] = append(ai.adds[add.Key], slot)
		}
	}

	for i := range ai.encounter.Pulses {
		pulse := &ai.encounter.Pulses[i]
		ai.pulses = append(ai.pulses, gymDamageSpell(&target.Unit, pulse.SpellID, 0, pulse.School, false))
	}
	for i := range ai.encounter.Abilities {
		cast := &gymCast{gymAbility: &ai.encounter.Abilities[i], dotOn: map[*core.Unit]int{}}
		if cast.Caster == "" || cast.isEvent() {
			ai.addCast(&ai.caster, cast)
		}
	}
}

// Takes the casts of a mate or an add, once that is there to cast them.
func (ai *gymBossAI) addCasts(caster *gymCaster, key string, slot int) {
	for i := range ai.encounter.Abilities {
		ability := &ai.encounter.Abilities[i]
		if ability.Caster == key && ability.CasterSlot == slot && !ability.isEvent() {
			ai.addCast(caster, &gymCast{gymAbility: ability, dotOn: map[*core.Unit]int{}})
		}
	}
}

func (ai *gymBossAI) addCast(caster *gymCaster, cast *gymCast) {
	cast.unit = &caster.target.Unit
	cast.castTime = core.DurationFromSeconds(cast.CastSeconds)
	ai.casts = append(ai.casts, cast)
	if cast.isEvent() {
		ai.events = append(ai.events, cast)
		return
	}
	ai.registerCast(caster, cast)
	caster.casts = append(caster.casts, cast)
	if dot := cast.Dot; dot != nil {
		cast.dotSpell = gymDamageSpell(cast.unit, cast.SpellID, gymTagDot, cast.School, cast.IgnoresArmor)
		if dot.Burst != nil {
			id := dot.Burst.SpellID
			if id == 0 {
				id = cast.SpellID
			}
			cast.burst = gymDamageSpell(cast.unit, id, gymTagBurst, cast.School, false)
		}
	}
}

// A share of his health left, as a time in this fight.
func gymHealthAt(sim *core.Simulation, share float64) time.Duration {
	return time.Duration((1 - share) * float64(sim.Duration))
}

func (ai *gymBossAI) Reset(sim *core.Simulation) {
	ai.boss.AutoAttacks.SetMH(ai.weapon)
	ai.boss.AutoAttacks.RandomizeMeleeTiming(sim)
	ai.caster.reset()
	ai.phase, ai.enraged = nil, 1
	for _, slots := range ai.adds {
		for _, slot := range slots {
			slot.up, slot.coming, slot.comesAt, slot.diesAt = false, false, core.NeverExpires, core.NeverExpires
		}
	}

	for _, cast := range ai.casts {
		cast.timer, cast.landsAt, cast.arrivesAt = nil, core.NeverExpires, core.NeverExpires
		cast.landed, cast.brought, cast.times = 0, 0, cast.times[:0]
		if len(cast.AtHealth) > 0 {
			for _, share := range cast.AtHealth {
				cast.times = append(cast.times, gymHealthAt(sim, share)+cast.castTime)
			}
			cast.landsAt = cast.times[0]
		} else {
			cast.enterPhase("", 0)
		}
	}
	for _, event := range ai.events {
		ai.arm(sim, event)
	}
	for i := range ai.encounter.Pulses {
		if ai.encounter.Pulses[i].Phase == "" {
			ai.startPulse(sim, i)
		}
	}
	for i := range ai.encounter.Adds {
		if add := &ai.encounter.Adds[i]; add.AtPull {
			for _, slot := range ai.adds[add.Key] {
				slot.comeAt(sim, 0)
			}
		}
	}
	if enrage := ai.encounter.Enrage; enrage != nil {
		gymAfter(sim, gymHealthAt(sim, enrage.AtHealth), func(_ *core.Simulation) {
			ai.enraged = enrage.Damage
			ai.setSwing()
		})
	}
	if len(ai.encounter.Phases) > 0 {
		ai.enter(sim, 0)
	}
}

// Waits for an event's next time.
func (ai *gymBossAI) arm(sim *core.Simulation, event *gymCast) {
	event.armed++
	if event.landsAt == core.NeverExpires {
		return
	}
	nth := event.armed
	gymAfter(sim, event.landsAt, func(sim *core.Simulation) {
		if event.armed == nth {
			ai.land(sim, event)
			ai.arm(sim, event)
		}
	})
}

func (ai *gymBossAI) startPulse(sim *core.Simulation, i int) {
	pulse, spell, during := &ai.encounter.Pulses[i], ai.pulses[i], ai.phaseCount
	var tick func(sim *core.Simulation)
	tick = func(sim *core.Simulation) {
		if pulse.Phase != "" && ai.phaseCount != during {
			return
		}
		gymHitRaid(sim, spell, pulse.Damage, true)
		gymAfter(sim, sim.CurrentTime+core.DurationFromSeconds(pulse.EverySeconds), tick)
	}
	gymAfter(sim, sim.CurrentTime+core.DurationFromSeconds(pulse.FirstSeconds), tick)
}

// Into a phase: his swing, the clocks of what belongs to it, and when it ends.
func (ai *gymBossAI) enter(sim *core.Simulation, i int) {
	last := ai.phase
	phase := &ai.encounter.Phases[i]
	ai.phase = phase
	ai.phaseCount++
	count := ai.phaseCount

	for _, cast := range ai.casts {
		if cast.enterPhase(phase.Key, sim.CurrentTime) && cast.isEvent() {
			ai.arm(sim, cast)
		}
	}
	for i := range ai.encounter.Pulses {
		if ai.encounter.Pulses[i].Phase == phase.Key {
			ai.startPulse(sim, i)
		}
	}
	ai.setSwing()
	if last != nil && last.DamageTaken > 0 {
		ai.boss.PseudoStats.DamageTakenMultiplier /= last.DamageTaken
	}
	if phase.DamageTaken > 0 {
		ai.boss.PseudoStats.DamageTakenMultiplier *= phase.DamageTaken
	}

	// Away only while an add of those he waits for is there to fight.
	away := phase.Away && slices.ContainsFunc(ai.adds[phase.UntilDead], func(slot *gymAddSlot) bool { return slot.target != nil })
	switch {
	case away:
		ai.boss.Disable(sim, true)
		ai.boss.DisableRaidDebuffs(sim)
	case !ai.boss.IsEnabled():
		ai.boss.Enable(sim)
		sim.Encounter.ScheduleAddRaidDebuffs(sim, ai.boss, true, 0, 0)
	case phase.Stunned:
		ai.boss.AutoAttacks.CancelAutoSwing(sim)
	case last != nil && last.Stunned:
		ai.boss.AutoAttacks.EnableAutoSwing(sim)
	}
	if last != nil && ai.boss.IsEnabled() {
		ai.caster.stop(sim)
	}

	next := i + 1
	if phase.Next != "" {
		next = slices.IndexFunc(ai.encounter.Phases, func(p gymPhase) bool { return p.Key == phase.Next })
	}
	over := func(at time.Duration) {
		gymAfter(sim, max(at, sim.CurrentTime), func(sim *core.Simulation) {
			if ai.phaseCount == count {
				ai.enter(sim, next)
			}
		})
	}
	switch {
	case next >= len(ai.encounter.Phases):
	case phase.LastsSeconds > 0:
		over(sim.CurrentTime + core.DurationFromSeconds(phase.LastsSeconds))
	case phase.UntilHealth > 0:
		over(gymHealthAt(sim, phase.UntilHealth))
	}
}

// An add has died: the phase that waited for the last of its kind is over.
func (ai *gymBossAI) addDied(sim *core.Simulation, add *gymAdd) {
	if ai.phase == nil || ai.phase.UntilDead != add.Key || slices.ContainsFunc(ai.adds[add.Key], func(slot *gymAddSlot) bool { return slot.up }) {
		return
	}
	if next := slices.IndexFunc(ai.encounter.Phases, func(p gymPhase) bool { return p.Key == ai.phase.Key }) + 1; next < len(ai.encounter.Phases) {
		ai.enter(sim, next)
	}
}

func (ai *gymBossAI) setSwing() {
	weapon, melee := ai.weapon, &ai.encounter.Melee
	if ai.phase != nil && ai.phase.Melee != nil {
		weapon.BaseDamageMin *= ai.phase.Melee.MinBaseDamage / melee.MinBaseDamage
		weapon.SwingSpeed *= ai.phase.Melee.SwingSeconds / melee.SwingSeconds
	}
	weapon.BaseDamageMin *= ai.enraged
	ai.boss.AutoAttacks.SetMH(weapon)
}

func (ai *gymBossAI) ExecuteCustomRotation(sim *core.Simulation) {
	if ai.phase != nil && ai.phase.Stunned {
		ai.boss.ExtendGCDUntil(sim, core.NeverExpires) // The next phase wakes him.
		return
	}
	ai.caster.run(sim)
}

func (cast *gymCast) count(key string, nth int) int {
	counts := cast.Summons[key]
	if len(counts) == 0 {
		return 0
	}
	return counts[min(nth, len(counts)-1)]
}

// The adds a cast has called, in the order the file lists them: a map's own order would change from run to run.
func (ai *gymBossAI) bring(sim *core.Simulation, cast *gymCast, nth int) {
	for i := range ai.encounter.Adds {
		add := &ai.encounter.Adds[i]
		left := cast.count(add.Key, nth)
		for _, slot := range ai.adds[add.Key] {
			if left > 0 && !slot.up && !slot.coming {
				slot.comeAt(sim, sim.CurrentTime)
				left--
			}
		}
	}
}

// When a cast next brings this add, for what looks ahead (Target.NextActiveAt): the free ones come in their order.
func (ai *gymBossAI) nextOf(slot *gymAddSlot) time.Duration {
	if slot.coming {
		return slot.comesAt
	}
	place := 0
	for _, other := range ai.adds[slot.add.Key] {
		if other == slot {
			break
		}
		if !other.up && !other.coming {
			place++
		}
	}
	next := core.NeverExpires
	run := core.DurationFromSeconds(slot.add.RunSeconds)
	for _, cast := range ai.casts {
		if cast.arrivesAt != core.NeverExpires {
			if cast.count(slot.add.Key, cast.brought-1) > place {
				next = min(next, cast.arrivesAt+run)
			}
		} else if cast.landsAt != core.NeverExpires && cast.count(slot.add.Key, cast.brought) > place {
			next = min(next, cast.landsAt+core.DurationFromSeconds(cast.SummonDelay)+run)
		}
	}
	return next
}

// ---- the mates ----

type gymMateAI struct {
	encounter *gymEncounter
	mate      *gymMate
	caster    gymCaster
}

// The boss comes first among the targets, so he is there when his mates are set up. An encounter put together otherwise
// has mates that stand there and do nothing.
func (ai *gymMateAI) Initialize(target *core.Target, _ *proto.Target) {
	ai.caster.target = target
	target.AutoAttacks.MHConfig().ActionID.Tag = ai.mate.NpcID
	if boss := gymBossOf(target, ai.encounter); boss != nil && boss.mates[ai.mate.Key] == ai {
		boss.addCasts(&ai.caster, ai.mate.Key, 0)
	}
}

func gymBossOf(target *core.Target, encounter *gymEncounter) *gymBossAI {
	for _, other := range target.Env.Encounter.AllTargets {
		if boss, ok := other.AI.(*gymBossAI); ok && boss.encounter == encounter && boss.boss != nil {
			return boss
		}
	}
	return nil
}

func (ai *gymMateAI) Reset(_ *core.Simulation) {
	ai.caster.reset()
}

func (ai *gymMateAI) ExecuteCustomRotation(sim *core.Simulation) {
	ai.caster.run(sim)
}

// ---- the adds ----

// The place of one add: it comes, does its damage while it lives, dies, and can come again.
type gymAddSlot struct {
	ai      *gymBossAI
	add     *gymAdd
	target  *core.Target // Nil for one that is no target of the encounter: the boss does its damage for it.
	spell   *core.Spell
	coming  bool // On its way to the boss.
	up      bool
	comesAt time.Duration
	diesAt  time.Duration
	lives   int
	holds   *core.Unit
}

func (slot *gymAddSlot) register(unit *core.Unit) {
	if pulse := slot.add.Pulse; pulse != nil {
		slot.spell = gymDamageSpell(unit, pulse.SpellID, 0, pulse.School, false)
	}
}

func (slot *gymAddSlot) comeAt(sim *core.Simulation, at time.Duration) {
	add := slot.add
	slot.lives++
	slot.coming = true
	slot.comesAt = at + core.DurationFromSeconds(add.RunSeconds)
	slot.diesAt = slot.comesAt + core.DurationFromSeconds(add.LifeSeconds)
	slot.holds = nil
	life := slot.lives
	if add.AtPull {
		slot.coming, slot.up = false, true
	} else {
		gymAfter(sim, slot.comesAt, func(sim *core.Simulation) {
			slot.coming, slot.up = false, true
			if slot.target != nil {
				slot.target.Enable(sim)
				sim.Encounter.ScheduleAddRaidDebuffs(sim, slot.target, true, 0, 0)
			}
		})
	}
	gymAfter(sim, slot.diesAt, slot.die)

	pulse := add.Pulse
	if pulse == nil {
		return
	}
	if pulse.On == "held" {
		slot.hold(sim)
	}
	var tick func(sim *core.Simulation)
	tick = func(sim *core.Simulation) {
		if slot.lives != life || (!slot.up && !slot.coming) {
			return
		}
		switch pulse.On {
		case "all":
			gymHitRaid(sim, slot.spell, pulse.Damage, true)
		case "some":
			for _, player := range slot.ai.encounter.victims(sim, pulse.Raiders) {
				gymHit(sim, slot.spell, player, pulse.Damage, false)
			}
		case "held":
			if slot.holds != nil {
				gymHit(sim, slot.spell, slot.holds, pulse.Damage, true)
			}
		}
		gymAfter(sim, sim.CurrentTime+core.DurationFromSeconds(pulse.EverySeconds), tick)
	}
	gymAfter(sim, at+core.DurationFromSeconds(pulse.FirstSeconds), tick)
}

// Takes hold of one of the raid that no other of its kind holds; mostly somebody the sim does not have.
func (slot *gymAddSlot) hold(sim *core.Simulation) {
	players := sim.Raid.AllPlayerUnits
	i := int(sim.RandomFloat("Gym raider held") * float64(max(slot.ai.encounter.RaidSize, len(players))))
	if i < len(players) && !slices.ContainsFunc(slot.ai.adds[slot.add.Key], func(other *gymAddSlot) bool {
		return other.up && other.holds == players[i] || other.coming && other.holds == players[i]
	}) {
		slot.holds = players[i]
	}
}

func (slot *gymAddSlot) die(sim *core.Simulation) {
	slot.up = false
	slot.diesAt = core.NeverExpires
	if slot.target != nil {
		slot.target.Die(sim, gymAddKillShare)
		slot.target.DisableRaidDebuffs(sim)
	}
	slot.ai.addDied(sim, slot.add)
}

type gymAddAI struct {
	encounter *gymEncounter
	add       *gymAdd
	target    *core.Target
	slot      *gymAddSlot // Nil when the encounter holds the add without its boss: then it never comes.
	caster    gymCaster
}

func (ai *gymAddAI) Initialize(target *core.Target, _ *proto.Target) {
	ai.target, ai.caster.target = target, target
	target.Schedule = ai
	target.AutoAttacks.MHConfig().ActionID.Tag = ai.add.NpcID
	if ai.slot != nil {
		ai.slot.target = target
		ai.slot.register(&target.Unit)
		ai.slot.ai.addCasts(&ai.caster, ai.add.Key, slices.Index(ai.slot.ai.adds[ai.add.Key], ai.slot))
	}
}

func (ai *gymAddAI) Reset(sim *core.Simulation) {
	ai.caster.reset()
	if ai.slot == nil || !ai.add.AtPull {
		ai.target.Disable(sim, true)
		ai.target.DisableRaidDebuffs(sim)
		return
	}
	// It died in the last iteration, and the sim brings no target back by itself.
	ai.target.Enable(sim)
	ai.target.ApplyRaidDebuffsAt(sim, 0)
}

func (ai *gymAddAI) NextActiveAt(_ *core.Simulation) time.Duration {
	if ai.slot == nil {
		return core.NeverExpires
	}
	return ai.slot.ai.nextOf(ai.slot)
}

func (ai *gymAddAI) DiesAt(sim *core.Simulation) time.Duration {
	if ai.target.IsEnabled() && ai.slot != nil {
		return ai.slot.diesAt
	}
	if at := ai.NextActiveAt(sim); at != core.NeverExpires {
		return at + core.DurationFromSeconds(ai.add.LifeSeconds)
	}
	return core.NeverExpires
}

func (ai *gymAddAI) ExecuteCustomRotation(sim *core.Simulation) {
	ai.caster.run(sim)
}
