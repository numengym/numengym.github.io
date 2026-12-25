package encounters

import (
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
	"testing"

	"github.com/wowsims/forever/sim/core"
	"github.com/wowsims/forever/sim/core/proto"
	"github.com/wowsims/forever/sim/core/simsignals"
)

const gymGloomlurkerID int32 = 250070

// What landed on the player in one pull: seconds and damage by spell.
type gymHit struct{ at, damage float64 }

// A pull of Old Gloomlurker with a warrior in the raid, tanking him or not.
func newGymSim(seconds float64, tanking bool, seed int64) *core.Simulation {
	player := &proto.Player{
		Name: "Warrior", Race: proto.Race_RaceOrc, Class: proto.Class_ClassWarrior, Equipment: &proto.EquipmentSpec{}, InFrontOfTarget: tanking,
		Spec:     &proto.Player_DpsWarrior{DpsWarrior: &proto.DpsWarrior{Options: &proto.DpsWarrior_Options{ClassOptions: &proto.WarriorOptions{}}}},
		Rotation: &proto.APLRotation{},
	}
	raid := core.SinglePlayerRaidProto(player, &proto.PartyBuffs{}, &proto.RaidBuffs{}, &proto.Debuffs{})
	if tanking {
		raid.Tanks = []*proto.UnitReference{{Type: proto.UnitReference_Player, Index: 0}}
	}
	var targets []*proto.Target
	for _, preset := range core.PresetEncounters {
		if preset.Path == "Hyjal Summit/Old Gloomlurker" {
			for _, target := range preset.Targets {
				targets = append(targets, target.Target)
			}
		}
	}
	sim := core.NewSim(&proto.RaidSimRequest{
		Raid:       raid,
		Encounter:  &proto.Encounter{Duration: seconds, ExecuteProportion_20: 0.2, Targets: targets},
		SimOptions: &proto.SimOptions{RandomSeed: seed},
	}, simsignals.CreateSignals())
	return sim
}

// Runs a pull and collects the hits of the boss and his adds by spell id, and when each add came and went.
func gymPull(sim *core.Simulation) (hits map[int32][]gymHit, lives [][2]float64) {
	sim.Reset()
	hits = map[int32][]gymHit{}
	spells := map[string]int32{}
	for _, target := range sim.Encounter.AllTargets {
		for _, spell := range target.Spellbook {
			spells[spell.ActionID.String()] = spell.ActionID.SpellID
		}
	}
	landed := regexp.MustCompile(`(\{SpellID: \d+\}) (?:tick )?(?:Hit|Miss|Block|Crit|Tick).* for ([\d.]+) damage`)
	sim.Log = func(format string, args ...any) {
		if m := landed.FindStringSubmatch(fmt.Sprintf(format, args...)); m != nil {
			if id, ok := spells[m[1]]; ok {
				damage, _ := strconv.ParseFloat(m[2], 64)
				hits[id] = append(hits[id], gymHit{sim.CurrentTime.Seconds(), damage})
			}
		}
	}
	sim.PrePull()
	up := map[int32]float64{}
	for done := false; !done; {
		done = sim.Step()
		for _, target := range sim.Encounter.AllTargets[1:] {
			since, was := up[target.Index]
			if target.IsEnabled() && !was {
				up[target.Index] = sim.CurrentTime.Seconds()
			} else if !target.IsEnabled() && was {
				lives = append(lives, [2]float64{since, sim.CurrentTime.Seconds()})
				delete(up, target.Index)
			}
		}
	}
	sim.Cleanup()
	return hits, lives
}

func near(a, b float64) bool { return math.Abs(a-b) < 0.01 }

func checkTimes(t *testing.T, name string, got []gymHit, want ...float64) {
	t.Helper()
	if len(got) != len(want) {
		t.Fatalf("%s landed %d times (%v), want %v", name, len(got), got, want)
	}
	for i := range want {
		if !near(got[i].at, want[i]) {
			t.Errorf("%s %d landed at %.2f, want %.2f", name, i+1, got[i].at, want[i])
		}
	}
}

func TestGymGloomlurker(t *testing.T) {
	sim := newGymSim(160, true, 1)
	// Twice: the second pull has to start from the same place as the first.
	for pull := 1; pull <= 2; pull++ {
		hits, lives := gymPull(sim)
		// The exported times, then every 19 seconds.
		checkTimes(t, "Gruesome Wail", hits[1271848], 20.6, 41.2, 58.3, 77.7, 95.9, 116.6, 134.8, 153.8)
		checkTimes(t, "Mournful Blow", hits[1306438], 35.2, 70.4, 105.6, 140.8)
		if len(lives) != 3 || !near(lives[0][0], 33.4) || !near(lives[0][1], 63.4) || !near(lives[1][0], 77.1) || !near(lives[1][1], 107.1) || !near(lives[2][0], 120.8) || !near(lives[2][1], 150.8) {
			t.Errorf("Horrors lived %v, want 30 seconds each from 33.4, 77.1 and 120.8", lives)
		}
		for _, agony := range hits[1271868] {
			if !(agony.at > 33.4 && agony.at <= 63.41) && !(agony.at > 77.1 && agony.at <= 107.11) && !(agony.at > 120.8 && agony.at <= 150.81) {
				t.Errorf("Writhing Agony at %.2f with no Horror up", agony.at)
			}
			if agony.damage > 343.01 {
				t.Errorf("Writhing Agony hit for %.0f, more than its 343", agony.damage)
			}
		}
		if n := len(hits[1271868]); n < 27 || n > 30 {
			t.Errorf("Writhing Agony ticked %d times over 90 seconds of Horror, want one every 3", n)
		}
		// Physical hits go through armor: less than the full amount, and in the same share for both.
		wail, blow := hits[1271848][0].damage/1507, hits[1306438][0].damage/6475
		if wail >= 1 || wail < 0.25 || math.Abs(wail-blow) > 0.01 {
			t.Errorf("armor let through %.3f of a Wail and %.3f of a Blow", wail, blow)
		}
	}
}

func TestGymTankHitsOnlyTheTank(t *testing.T) {
	sim := newGymSim(100, false, 1)
	hits, _ := gymPull(sim)
	if len(hits[1306438]) > 0 || len(hits[1271848]) != 5 {
		t.Errorf("a raider took %d Mournful Blows and %d Wails, want 0 and 5", len(hits[1306438]), len(hits[1271848]))
	}
}

func TestGymSwingIsTunedOnce(t *testing.T) {
	config := core.GetPresetTargetWithID(gymGloomlurkerID).TunedConfig()
	if math.Abs(config.MinBaseDamage-2623) > 1 { // the trainer's own, which has the raid's 1.05 in it
		t.Errorf("min base damage %.1f after tuning, want 2623", config.MinBaseDamage)
	}
}

func TestGymExportIsReadStrictly(t *testing.T) {
	data, err := gymEncounterFiles.ReadFile("gym_encounters/gloomlurker.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, change := range [][2]string{{`"level"`, `"phases": [], "level"`}, {`"nature"`, `"mist"`}, {`"horror": 1`, `"ghost": 1`}, {`"version": 1`, `"version": 2`}} {
		if _, err := parseGymEncounter([]byte(strings.Replace(string(data), change[0], change[1], 1))); err == nil {
			t.Errorf("an export with %s was accepted", change[1])
		}
	}
}
