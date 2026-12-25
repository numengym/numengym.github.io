package encounters

import (
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"strings"
	"time"

	"github.com/wowsims/forever/sim/core"
	"github.com/wowsims/forever/sim/core/proto"
	"github.com/wowsims/forever/sim/core/stats"
)

// Bosses played from data: each JSON file in gym_encounters is one encounter exported by Numen Gym's
// tools/export-encounter.mjs. One AI plays them all: hits on the tank or on the whole raid at set times, and adds that
// come with an ability and die after a set life. A new boss of that kind needs a new file and no Go.

//go:embed gym_encounters/*.json
var gymEncounterFiles embed.FS

// The chance that the raid's kill of an add is yours, as the Dynamic Adds preset has it.
const gymAddKillShare = dynamicAddKillSharePercent / 100.0

type gymEncounter struct {
	Format        string       `json:"format"`
	Version       int          `json:"version"`
	Raid          string       `json:"raid"`
	Name          string       `json:"name"`
	NpcID         int32        `json:"npcId"`
	MobType       string       `json:"mobType"`
	Level         int32        `json:"level"`
	MapDifficulty int32        `json:"mapDifficulty"`
	Health        float64      `json:"health"`
	Melee         gymMelee     `json:"melee"`
	Abilities     []gymAbility `json:"abilities"`
	Adds          []gymAdd     `json:"adds"`
}

// The swing before armor and before the content's creature melee mod.
type gymMelee struct {
	MinBaseDamage float64 `json:"minBaseDamage"`
	Spread        float64 `json:"spread"`
	AttackPower   float64 `json:"attackPower"`
	SwingSeconds  float64 `json:"swingSeconds"`
}

type gymAbility struct {
	SpellID     int32          `json:"spellId"`
	Name        string         `json:"name"`
	Target      string         `json:"target"` // "tank", "raid", or "none" for one that only brings adds.
	School      string         `json:"school"`
	Damage      float64        `json:"damage"` // Before armor and resistances.
	CastSeconds float64        `json:"castSeconds"`
	LandsAt     []float64      `json:"landsAt"`   // Seconds from the pull at which the cast ends.
	ThenEvery   float64        `json:"thenEvery"` // Seconds between landings after the last of those, 0 for no more.
	Summons     map[string]int `json:"summons"`
	SummonDelay float64        `json:"summonDelay"`
}

type gymAdd struct {
	Key         string    `json:"key"`
	Name        string    `json:"name"`
	NpcID       int32     `json:"npcId"`
	Count       int       `json:"count"` // How many can be up at once.
	Health      float64   `json:"health"`
	LifeSeconds float64   `json:"lifeSeconds"`
	Pulse       *gymPulse `json:"pulse"`
}

// What an add does while it lives: damage to the whole raid every so often.
type gymPulse struct {
	SpellID      int32   `json:"spellId"`
	Name         string  `json:"name"`
	School       string  `json:"school"`
	Damage       float64 `json:"damage"`
	FirstSeconds float64 `json:"firstSeconds"`
	EverySeconds float64 `json:"everySeconds"`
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

// Reads an export. A field this AI does not know is an error, so an export it would play only in part is refused.
func parseGymEncounter(data []byte) (*gymEncounter, error) {
	var file struct {
		gymEncounter
		Source string   `json:"source"`
		Key    string   `json:"key"`
		Notes  []string `json:"notes"`
	}
	decoder := json.NewDecoder(strings.NewReader(string(data)))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&file); err != nil {
		return nil, err
	}
	encounter := &file.gymEncounter
	if encounter.Format != "numen-gym-encounter" || encounter.Version != 1 {
		return nil, fmt.Errorf("unknown format %q version %d", encounter.Format, encounter.Version)
	}
	if _, ok := proto.MobType_value[encounter.MobType]; !ok {
		return nil, fmt.Errorf("unknown mob type %q", encounter.MobType)
	}
	adds := map[string]bool{}
	for _, add := range encounter.Adds {
		adds[add.Key] = true
		if add.LifeSeconds <= 0 || add.Count < 1 {
			return nil, fmt.Errorf("add %s needs a life and a count", add.Key)
		}
		if add.Pulse != nil {
			if _, ok := gymSchools[add.Pulse.School]; !ok || add.Pulse.EverySeconds <= 0 {
				return nil, fmt.Errorf("%s: bad school %q or interval", add.Pulse.Name, add.Pulse.School)
			}
		}
	}
	for _, ability := range encounter.Abilities {
		if _, ok := gymSchools[ability.School]; !ok {
			return nil, fmt.Errorf("%s: unknown school %q", ability.Name, ability.School)
		}
		if ability.Target != "tank" && ability.Target != "raid" && ability.Target != "none" {
			return nil, fmt.Errorf("%s: unknown target %q", ability.Name, ability.Target)
		}
		if len(ability.LandsAt) == 0 {
			return nil, fmt.Errorf("%s: no first time", ability.Name)
		}
		for key := range ability.Summons {
			if !adds[key] {
				return nil, fmt.Errorf("%s: unknown add %q", ability.Name, key)
			}
		}
	}
	return encounter, nil
}

func registerGymEncounter(encounter *gymEncounter) {
	boss := &core.PresetTarget{
		PathPrefix: encounter.Raid,
		Config: &proto.Target{
			Id:        encounter.NpcID,
			Name:      encounter.Name,
			Level:     encounter.Level,
			MobType:   proto.MobType(proto.MobType_value[encounter.MobType]),
			TankIndex: 0,
			Stats: stats.Stats{
				stats.Health:      encounter.Health,
				stats.Armor:       core.CreatureArmor(encounter.Level, proto.Class_ClassWarrior),
				stats.AttackPower: encounter.Melee.AttackPower,
			}.ToProtoArray(),
			SpellSchool:   proto.SpellSchool_SpellSchoolPhysical,
			SwingSpeed:    encounter.Melee.SwingSeconds,
			MinBaseDamage: encounter.Melee.MinBaseDamage,
			DamageSpread:  encounter.Melee.Spread,
			ParryHaste:    true,
			CanCrush:      true,
		},
		MapDifficulty: encounter.MapDifficulty,
		AI:            func() core.TargetAI { return &gymBossAI{encounter: encounter} },
	}
	core.AddPresetTarget(boss)

	paths := []string{boss.Path()}
	for i := range encounter.Adds {
		add := &encounter.Adds[i]
		preset := &core.PresetTarget{
			PathPrefix: encounter.Raid,
			Config: &proto.Target{
				Id:      add.NpcID,
				Name:    add.Name,
				Level:   encounter.Level,
				MobType: proto.MobType_MobTypeUnknown,
				// Nobody modelled here tanks it.
				TankIndex:       -1,
				SecondTankIndex: -1,
				DisabledAtStart: true,
				Stats: stats.Stats{
					stats.Health: add.Health,
					stats.Armor:  core.CreatureArmor(encounter.Level, proto.Class_ClassWarrior),
				}.ToProtoArray(),
				SpellSchool: proto.SpellSchool_SpellSchoolPhysical,
				SwingSpeed:  2,
			},
			AI: func() core.TargetAI { return &gymAddAI{add: add} },
		}
		core.AddPresetTarget(preset)
		for range add.Count {
			paths = append(paths, preset.Path())
		}
	}
	core.AddPresetEncounter(encounter.Name, paths)
}

// Damage to everyone in the raid that the sim has.
func gymHitRaid(sim *core.Simulation, spell *core.Spell, damage float64, periodic bool) {
	for _, player := range sim.Raid.AllPlayerUnits {
		if !player.IsEnabled() {
			continue
		}
		if periodic {
			spell.DealPeriodicDamage(sim, spell.CalcDamage(sim, player, damage, spell.OutcomeAlwaysHit))
		} else {
			spell.CalcAndDealDamage(sim, player, damage, spell.OutcomeAlwaysHit)
		}
	}
}

// One of the boss's abilities and when it lands next.
type gymCast struct {
	*gymAbility
	spell    *core.Spell
	castTime time.Duration
	landed   int
	landsAt  time.Duration
}

func (cast *gymCast) startsAt() time.Duration {
	if cast.landsAt == core.NeverExpires {
		return core.NeverExpires
	}
	return cast.landsAt - cast.castTime
}

// The next landing after one now: the next listed time (no sooner than its cast allows), or the steady interval.
func (cast *gymCast) schedule(now time.Duration) {
	cast.landed++
	switch {
	case cast.landed < len(cast.LandsAt):
		cast.landsAt = max(now+cast.castTime, core.DurationFromSeconds(cast.LandsAt[cast.landed]))
	case cast.ThenEvery > 0:
		cast.landsAt = now + core.DurationFromSeconds(cast.ThenEvery)
	default:
		cast.landsAt = core.NeverExpires
	}
}

type gymBossAI struct {
	encounter *gymEncounter
	boss      *core.Target
	casts     []*gymCast
	adds      map[string][]*gymAddAI
}

func (ai *gymBossAI) Initialize(target *core.Target, _ *proto.Target) {
	ai.boss = target
	ai.adds = map[string][]*gymAddAI{}
	for _, other := range target.Env.Encounter.AllTargets {
		if add, ok := other.AI.(*gymAddAI); ok {
			add.boss = ai
			ai.adds[add.add.Key] = append(ai.adds[add.add.Key], add)
		}
	}
	for i := range ai.encounter.Abilities {
		cast := &gymCast{gymAbility: &ai.encounter.Abilities[i]}
		cast.castTime = core.DurationFromSeconds(cast.CastSeconds)
		cast.spell = ai.registerCast(cast)
		ai.casts = append(ai.casts, cast)
	}
}

func (ai *gymBossAI) registerCast(cast *gymCast) *core.Spell {
	school := gymSchools[cast.School]
	config := core.SpellConfig{
		ActionID:         core.ActionID{SpellID: cast.SpellID},
		SpellSchool:      school,
		DefenseType:      core.DefenseTypeMagic,
		ProcMask:         core.ProcMaskSpellDamage,
		DamageMultiplier: 1,
		ThreatMultiplier: 1,
		Cast:             core.CastConfig{DefaultCast: core.Cast{CastTime: cast.castTime}, IgnoreHaste: true},
		ApplyEffects: func(sim *core.Simulation, tank *core.Unit, spell *core.Spell) {
			cast.schedule(sim.CurrentTime)
			switch {
			case cast.Damage <= 0:
			case cast.Target == "raid":
				gymHitRaid(sim, spell, cast.Damage, false)
			case cast.Target == "tank" && ai.boss.CurrentTarget != nil:
				spell.CalcAndDealDamage(sim, tank, cast.Damage, spell.OutcomeAlwaysHit)
			}
			ai.summon(sim, cast)
		},
	}
	if school == core.SpellSchoolPhysical {
		config.DefenseType = core.DefenseTypeMelee
		config.ProcMask = core.ProcMaskMeleeMHSpecial
	}
	return ai.boss.RegisterSpell(config)
}

func (ai *gymBossAI) summon(sim *core.Simulation, cast *gymCast) {
	// In the order the file lists the adds: a map's own order would change from run to run.
	for i := range ai.encounter.Adds {
		key := ai.encounter.Adds[i].Key
		count := cast.Summons[key]
		if count == 0 {
			continue
		}
		sim.AddPendingAction(core.NewDelayedAction(core.DelayedActionOptions{
			DoAt: sim.CurrentTime + core.DurationFromSeconds(cast.SummonDelay),
			OnAction: func(sim *core.Simulation) {
				left := count
				for _, add := range ai.adds[key] {
					if left > 0 && !add.target.IsEnabled() {
						add.spawn(sim)
						left--
					}
				}
			},
		}))
	}
}

// When the next summon brings this add, for what looks ahead (Target.NextActiveAt): the free ones come in their order.
func (ai *gymBossAI) nextSpawnOf(add *gymAddAI) time.Duration {
	place := 0
	for _, other := range ai.adds[add.add.Key] {
		if other == add {
			break
		}
		if !other.target.IsEnabled() {
			place++
		}
	}
	next := core.NeverExpires
	for _, cast := range ai.casts {
		if cast.Summons[add.add.Key] > place && cast.landsAt != core.NeverExpires {
			next = min(next, cast.landsAt+core.DurationFromSeconds(cast.SummonDelay))
		}
	}
	return next
}

func (ai *gymBossAI) Reset(sim *core.Simulation) {
	ai.boss.AutoAttacks.RandomizeMeleeTiming(sim)
	for _, cast := range ai.casts {
		cast.landed = 0
		cast.landsAt = core.DurationFromSeconds(cast.LandsAt[0])
	}
}

func (ai *gymBossAI) ExecuteCustomRotation(sim *core.Simulation) {
	target := ai.boss.CurrentTarget
	if target == nil {
		if len(sim.Raid.AllPlayerUnits) == 0 {
			return
		}
		target = sim.Raid.AllPlayerUnits[0]
	}
	// Whatever is due, the longest waiting first. An instant one leaves room for the next at once; a cast holds the rest
	// back until it ends.
	for {
		var due *gymCast
		next := core.NeverExpires
		for _, cast := range ai.casts {
			if at := cast.startsAt(); at < next {
				due, next = cast, at
			}
		}
		if next > sim.CurrentTime {
			ai.boss.ExtendGCDUntil(sim, next)
			return
		}
		if !due.spell.Cast(sim, target) {
			ai.boss.ExtendGCDUntil(sim, sim.CurrentTime+core.BossGCD)
			return
		}
		if due.castTime > 0 {
			ai.boss.ExtendGCDUntil(sim, sim.CurrentTime+due.castTime)
			return
		}
	}
}

type gymAddAI struct {
	add    *gymAdd
	target *core.Target
	boss   *gymBossAI // Nil when the encounter holds the add without its boss: then it never comes.
	pulse  *core.Spell
	diesAt time.Duration
}

func (ai *gymAddAI) Initialize(target *core.Target, _ *proto.Target) {
	ai.target = target
	target.Schedule = ai
	target.AutoAttacks.MHConfig().ActionID.Tag = ai.add.NpcID
	if pulse := ai.add.Pulse; pulse != nil {
		ai.pulse = target.RegisterSpell(core.SpellConfig{
			ActionID:         core.ActionID{SpellID: pulse.SpellID},
			SpellSchool:      gymSchools[pulse.School],
			DefenseType:      core.DefenseTypeMagic,
			ProcMask:         core.ProcMaskSpellDamage,
			DamageMultiplier: 1,
			ThreatMultiplier: 1,
			ApplyEffects: func(sim *core.Simulation, _ *core.Unit, spell *core.Spell) {
				gymHitRaid(sim, spell, pulse.Damage, true)
			},
		})
	}
}

func (ai *gymAddAI) Reset(sim *core.Simulation) {
	ai.target.Disable(sim, true)
	ai.target.DisableRaidDebuffs(sim)
	ai.diesAt = core.NeverExpires
}

func (ai *gymAddAI) spawn(sim *core.Simulation) {
	ai.target.Enable(sim)
	sim.Encounter.ScheduleAddRaidDebuffs(sim, ai.target, true, 0, 0)
	ai.diesAt = sim.CurrentTime + core.DurationFromSeconds(ai.add.LifeSeconds)
	if ai.pulse != nil {
		ai.target.ExtendGCDUntil(sim, sim.CurrentTime+core.DurationFromSeconds(ai.add.Pulse.FirstSeconds))
	}
	sim.AddPendingAction(core.NewDelayedAction(core.DelayedActionOptions{
		DoAt: ai.diesAt,
		OnAction: func(sim *core.Simulation) {
			ai.target.Die(sim, gymAddKillShare)
			ai.target.DisableRaidDebuffs(sim)
			ai.diesAt = core.NeverExpires
		},
	}))
}

func (ai *gymAddAI) NextActiveAt(_ *core.Simulation) time.Duration {
	if ai.boss == nil {
		return core.NeverExpires
	}
	return ai.boss.nextSpawnOf(ai)
}

func (ai *gymAddAI) DiesAt(sim *core.Simulation) time.Duration {
	if ai.target.IsEnabled() {
		return ai.diesAt
	}
	if at := ai.NextActiveAt(sim); at != core.NeverExpires {
		return at + core.DurationFromSeconds(ai.add.LifeSeconds)
	}
	return core.NeverExpires
}

func (ai *gymAddAI) ExecuteCustomRotation(sim *core.Simulation) {
	if ai.pulse == nil {
		ai.target.ExtendGCDUntil(sim, sim.CurrentTime+core.BossGCD)
		return
	}
	ai.pulse.Cast(sim, sim.Raid.AllPlayerUnits[0])
	ai.target.ExtendGCDUntil(sim, sim.CurrentTime+core.DurationFromSeconds(ai.add.Pulse.EverySeconds))
}
