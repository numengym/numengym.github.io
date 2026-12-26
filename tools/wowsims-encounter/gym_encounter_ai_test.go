package encounters

import (
	"fmt"
	"io/fs"
	"math"
	"reflect"
	"regexp"
	"strconv"
	"strings"
	"testing"

	"github.com/wowsims/forever/sim/core"
	"github.com/wowsims/forever/sim/core/proto"
	"github.com/wowsims/forever/sim/core/simsignals"
	"github.com/wowsims/forever/sim/core/stats"
)

// What landed on the players in one pull: seconds, damage and whom.
type gymTestHit struct {
	at, damage float64
	player     string
}

type gymTestPull struct {
	hits  map[string][]gymTestHit // By action, "id" or "id/tag", and "swing" for the boss's.
	lives map[int32][][2]float64  // When each target of an NPC id was there, those still up at the end included.
}

func gymTestEncounter(t testing.TB, key string) *gymEncounter {
	t.Helper()
	data, err := gymEncounterFiles.ReadFile("gym_encounters/" + key + ".json")
	if err != nil {
		t.Fatal(err)
	}
	encounter, err := parseGymEncounter(data)
	if err != nil {
		t.Fatal(err)
	}
	return encounter
}

// A pull of one boss with some warriors who do nothing, the first of them tanking him or not.
func gymTestSim(t testing.TB, key string, seconds float64, players int, tanking bool) *core.Simulation {
	encounter := gymTestEncounter(t, key)
	raid := &proto.Raid{Buffs: &proto.RaidBuffs{}, Debuffs: &proto.Debuffs{}}
	for i := range players {
		if i%5 == 0 {
			raid.Parties = append(raid.Parties, &proto.Party{Buffs: &proto.PartyBuffs{}})
		}
		party := raid.Parties[i/5]
		party.Players = append(party.Players, &proto.Player{
			Name: fmt.Sprintf("Warrior %d", i), Race: proto.Race_RaceOrc, Class: proto.Class_ClassWarrior, Equipment: &proto.EquipmentSpec{}, InFrontOfTarget: tanking && i == 0,
			Spec:     &proto.Player_DpsWarrior{DpsWarrior: &proto.DpsWarrior{Options: &proto.DpsWarrior_Options{ClassOptions: &proto.WarriorOptions{}}}},
			Rotation: &proto.APLRotation{}, Buffs: &proto.IndividualBuffs{}, Consumables: &proto.ConsumesSpec{},
		})
	}
	if tanking {
		raid.Tanks = []*proto.UnitReference{{Type: proto.UnitReference_Player, Index: 0}}
	}
	var targets []*proto.Target
	for _, preset := range core.PresetEncounters {
		if preset.Path == encounter.Raid+"/"+encounter.Name {
			for _, target := range preset.Targets {
				targets = append(targets, target.Target)
			}
		}
	}
	if len(targets) == 0 {
		t.Fatalf("no preset for %s", encounter.Name)
	}
	return core.NewSim(&proto.RaidSimRequest{
		Raid:       raid,
		Encounter:  &proto.Encounter{Duration: seconds, ExecuteProportion_20: 0.2, Targets: targets},
		SimOptions: &proto.SimOptions{RandomSeed: 1},
	}, simsignals.CreateSignals())
}

var gymTestLanded = regexp.MustCompile(`^\[(.*?)\] \[(.*?)\] \{(SpellID|OtherID): (\w+)(?:, Tag: (-?\d+))?[^}]*\} (?:tick )?\w+.* for ([\d.]+) damage`)

func gymTestRun(sim *core.Simulation) gymTestPull {
	pull := gymTestPull{map[string][]gymTestHit{}, map[int32][][2]float64{}}
	bosses := map[string]bool{}
	for _, target := range sim.Encounter.AllTargets {
		bosses[target.Label] = true
	}
	sim.Log = func(format string, args ...any) {
		if !strings.Contains(format, "(SpellSchool: %d). (Threat") {
			return // Not a hit: an idle player alone logs thousands of lines.
		}
		m := gymTestLanded.FindStringSubmatch(fmt.Sprintf(format, args...))
		if m == nil || !bosses[m[1]] {
			return
		}
		name := m[4]
		if m[3] == "OtherID" {
			name = "swing"
		} else if m[5] != "" && m[5] != "0" {
			name += "/" + m[5]
		}
		damage, _ := strconv.ParseFloat(m[6], 64)
		pull.hits[name] = append(pull.hits[name], gymTestHit{sim.CurrentTime.Seconds(), damage, m[2]})
	}
	sim.Reset()
	sim.PrePull()
	up := map[int32]float64{}
	look := func(end bool) {
		for _, target := range sim.Encounter.AllTargets {
			since, was := up[target.Index]
			if target.IsEnabled() && !was {
				up[target.Index] = sim.CurrentTime.Seconds()
			} else if was && (end || !target.IsEnabled()) {
				id := gymTestID(target)
				pull.lives[id] = append(pull.lives[id], [2]float64{since, sim.CurrentTime.Seconds()})
				delete(up, target.Index)
			}
		}
	}
	look(false)
	for !sim.Step() {
		look(false)
	}
	sim.CurrentTime = sim.Duration
	look(true)
	sim.Cleanup()
	return pull
}

func gymTestID(target *core.Target) int32 {
	switch ai := target.AI.(type) {
	case *gymBossAI:
		return ai.encounter.NpcID
	case *gymMateAI:
		return ai.mate.NpcID
	case *gymAddAI:
		return ai.add.NpcID
	}
	return 0
}

func gymNear(a, b float64) bool { return math.Abs(a-b) < 0.02 }

func gymTestTimes(t *testing.T, name string, got []gymTestHit, want ...float64) {
	t.Helper()
	ok := len(got) == len(want)
	for i := 0; ok && i < len(want); i++ {
		ok = gymNear(got[i].at, want[i])
	}
	if !ok {
		var at []float64
		for _, hit := range got {
			at = append(at, math.Round(hit.at*100)/100)
		}
		t.Errorf("%s landed at %v, want %v", name, at, want)
	}
}

func gymTestLives(t *testing.T, name string, got [][2]float64, want ...[2]float64) {
	t.Helper()
	ok := len(got) == len(want)
	for i := 0; ok && i < len(want); i++ {
		ok = gymNear(got[i][0], want[i][0]) && gymNear(got[i][1], want[i][1])
	}
	if !ok {
		t.Errorf("%s was there %v, want %v", name, got, want)
	}
}

// Every boss, twice in one sim: each ability with damage lands, on time the first time, the second pull starts from the
// same place as the first, and the same seed gives the same two pulls again.
func TestGymEveryBoss(t *testing.T) {
	files, _ := fs.Glob(gymEncounterFiles, "gym_encounters/*.json")
	if len(files) != 13 {
		t.Fatalf("%d bosses, want 13", len(files))
	}
	for _, file := range files {
		key := strings.TrimSuffix(strings.TrimPrefix(file, "gym_encounters/"), ".json")
		t.Run(key, func(t *testing.T) {
			const seconds = 240
			encounter := gymTestEncounter(t, key)
			sim := gymTestSim(t, key, seconds, 20, true)
			first, second := gymTestRun(sim), gymTestRun(sim)
			sim = gymTestSim(t, key, seconds, 20, true)
			if again, more := gymTestRun(sim), gymTestRun(sim); !reflect.DeepEqual(first, again) || !reflect.DeepEqual(second, more) {
				t.Error("the same seed gave another fight")
			}
			for _, pull := range []gymTestPull{first, second} {
				for _, ability := range encounter.Abilities {
					id := strconv.Itoa(int(ability.SpellID))
					tanked := ability.Caster == "" || ability.Target == "raid" // Nobody here holds a mate.
					if ability.Damage > 0 && tanked && len(pull.hits[id]) == 0 {
						t.Errorf("%s never hit", ability.Name)
					}
					if dot := ability.Dot; dot != nil && dot.Damage > 0 && len(pull.hits[id+"/1"]) == 0 {
						t.Errorf("%s never ticked", ability.Name)
					}
					if ability.Damage > 0 && tanked && ability.Raiders == 0 && len(ability.Timers) > 0 && ability.Timers[0].Phase == "" {
						// Another cast can hold it up by its length, never bring it forward.
						if late := pull.hits[id][0].at - ability.Timers[0].LandsAt[0]; late < -0.02 || late > 5 {
							t.Errorf("%s first landed %.2f seconds late", ability.Name, late)
						}
					}
				}
				for _, pulse := range encounter.Pulses {
					if len(pull.hits[strconv.Itoa(int(pulse.SpellID))]) == 0 {
						t.Errorf("%s never hit", pulse.Name)
					}
				}
				for _, add := range encounter.Adds {
					if add.InReach != (len(pull.lives[add.NpcID]) > 0) {
						t.Errorf("%s was there %v", add.Name, pull.lives[add.NpcID])
					}
				}
				if len(pull.hits["swing"]) < 20 {
					t.Errorf("he swung %d times", len(pull.hits["swing"]))
				}
			}
		})
	}
}

func TestGymGloomlurker(t *testing.T) {
	sim := gymTestSim(t, "gloomlurker", 160, 1, true)
	pull := gymTestRun(sim)
	// The exported times, then every 19 seconds.
	gymTestTimes(t, "Gruesome Wail", pull.hits["1271848"], 20.6, 41.2, 58.3, 77.7, 95.9, 116.6, 134.8, 153.8)
	gymTestTimes(t, "Mournful Blow", pull.hits["1306438"], 35.2, 70.4, 105.6, 140.8)
	// A Horror is out of reach, so no target, but its Writhing Agony ticks from 3 seconds after it came until it dies.
	if len(sim.Encounter.AllTargets) != 1 {
		t.Errorf("%d targets, want the boss alone", len(sim.Encounter.AllTargets))
	}
	var ticks []float64
	for _, came := range []float64{33.4, 77.1, 120.8} {
		for i := 1; i <= 9; i++ {
			ticks = append(ticks, came+3*float64(i))
		}
	}
	gymTestTimes(t, "Writhing Agony", pull.hits["1271867"], ticks...)
}

func TestGymPhasesByHealth(t *testing.T) {
	// 100 seconds, so a share of his health is that many seconds: Basaltus from 20.2 to 42.2, Astraea to 60, Vaelorian
	// to 73.5, Basaltus to 88.1, Astraea to the end.
	pull := gymTestRun(gymTestSim(t, "battalion", 100, 1, true))
	gymTestTimes(t, "Phasic Rend", pull.hits["1291146"], 47.2, 57.2, 90.1)
	// Ten seconds after each Rend, to the whole raid; the third would come after the end.
	gymTestTimes(t, "Phasic Rend's end", pull.hits["1294938/2"], 57.2, 67.2)
	// Chaos Brand at 6 seconds into Vaelorian's phases: eight ticks, one a second.
	gymTestTimes(t, "Chaos Brand", pull.hits["1290793/1"], 7, 8, 9, 10, 11, 12, 13, 14, 67, 68, 69, 70, 71, 72, 73, 74)
	gymTestLives(t, "Huntress", pull.lives[264133], [2]float64{25, 43})
	gymTestLives(t, "Treant Sapling", pull.lives[264138], [2]float64{86.5, 94.5})
}

func TestGymPhasesInACycle(t *testing.T) {
	// Fire to 45.1, frost to 91.3, fire to 136.4.
	pull := gymTestRun(gymTestSim(t, "stillwind", 130, 1, true))
	cold := pull.hits["1294273"]
	if len(cold) < 17 || cold[0].at < 49 || cold[len(cold)-1].at > 91.3 {
		t.Fatalf("Chilling Blade at %v", cold)
	}
	// Once more as hard with every other one, as in the log.
	if grown := cold[10].damage / cold[0].damage; math.Abs(grown-6) > 0.01 {
		t.Errorf("the eleventh Chilling Blade hit %.1f times as hard as the first", grown)
	}
	for _, hit := range pull.hits["1294269"] {
		if hit.at > 45.1 && hit.at < 91.3 {
			t.Errorf("Burning Blade at %.1f, in the frost phase", hit.at)
		}
	}
}

func TestGymRaidTurnsToTheHuntresses(t *testing.T) {
	sim := gymTestSim(t, "minderel", 150, 1, true)
	for pull := 1; pull <= 2; pull++ {
		sim.Reset()
		sim.PrePull()
		player := sim.Raid.AllPlayerUnits[0]
		seen := map[string]bool{}
		for !sim.Step() {
			at := sim.CurrentTime.Seconds()
			if at < 1 || at > 74 && at < 95 {
				continue
			}
			seen[fmt.Sprintf("%t %d", at < 75, gymTestID(sim.Encounter.AllTargets[player.CurrentTarget.Index]))] = true
		}
		sim.Cleanup()
		if !reflect.DeepEqual(seen, map[string]bool{"true 254161": true, "false 253861": true}) {
			t.Errorf("pull %d: before and after the Huntresses died the raid was on %v", pull, seen)
		}
	}
	pull := gymTestRun(sim)
	gymTestLives(t, "Huntresses", pull.lives[254161], [2]float64{0, 75}, [2]float64{0, 75})
	gymTestLives(t, "Elder Minderel", pull.lives[253861], [2]float64{75, 150})
}

func TestGymStunnedAndWeak(t *testing.T) {
	sim := gymTestSim(t, "nythus", 120, 1, true)
	pull := gymTestRun(sim)
	for _, hit := range pull.hits["swing"] {
		if hit.at > 87.2 && hit.at < 97.2 {
			t.Errorf("he swung at %.1f, stunned", hit.at)
		}
	}
	for range 2 {
		sim.Reset()
		sim.PrePull()
		for !sim.Step() {
			want := 1.0
			at := sim.CurrentTime.Seconds()
			if at > 87.21 && at < 97.19 {
				want = 2
			}
			if got := sim.Encounter.AllTargets[0].PseudoStats.DamageTakenMultiplier; (at < 87.19 || at > 97.21 || want == 2) && got != want {
				t.Fatalf("at %.1f he took %.2f times the damage, want %.0f", at, got, want)
			}
		}
		sim.Cleanup()
	}
}

func TestGymSoulsAtHealthMarks(t *testing.T) {
	// 200 seconds: marks at 34.4, 89.6 and 144.8, a 3 second cast each time, then the souls are torn out.
	pull := gymTestRun(gymTestSim(t, "kathris", 200, 20, true))
	for _, hit := range pull.hits["1286298/2"] {
		if after := []float64{hit.at - 42.4, hit.at - 97.6, hit.at - 152.8}; !gymNear(after[0], 0) && !gymNear(after[1], 0) && !gymNear(after[2], 0) {
			t.Errorf("Fractured Soul burst at %.2f", hit.at)
		}
	}
}

func TestGymTankHitsOnlyTheTank(t *testing.T) {
	pull := gymTestRun(gymTestSim(t, "gloomlurker", 100, 1, false))
	if len(pull.hits["1306438"]) > 0 || len(pull.hits["1271848"]) != 5 {
		t.Errorf("a raider took %d Mournful Blows and %d Wails, want 0 and 5", len(pull.hits["1306438"]), len(pull.hits["1271848"]))
	}
}

// An ability on some of the raid hits each player as often as one raider in twenty is hit, whether the sim has one or all.
func TestGymRaidersAreHitInProportion(t *testing.T) {
	for _, players := range []int{1, 20} {
		sim := gymTestSim(t, "ancientOfDecay", 100, players, false)
		hits, pulls := 0, 2000/players
		for range pulls {
			for _, hit := range gymTestRun(sim).hits["1258747/1"] {
				if hit.at > 0 {
					hits++
				}
			}
		}
		// Five Mycoses (the sixth, at 101, is too late), three raiders each, dispelled after 5 to 12 seconds: ticks at 1, 2 and so on, 8 on
		// average.
		if got, want := float64(hits)/float64(pulls*players), 5*3/20.0*8.0; math.Abs(got-want) > 0.4 {
			t.Errorf("%d players: %.2f ticks each, want %.2f", players, got, want)
		}
	}
}

func TestGymSwingIsTunedOnce(t *testing.T) {
	config := core.GetPresetTargetWithID(250070).TunedConfig()
	if math.Abs(config.MinBaseDamage-2623) > 1 { // the trainer's own, which has the raid's 1.05 in it
		t.Errorf("min base damage %.1f after tuning, want 2623", config.MinBaseDamage)
	}
}

func TestGymArmorOfTheCreatureClass(t *testing.T) {
	for id, want := range map[int32]float64{249787: 3022, 250070: 3731} {
		if got := core.GetPresetTargetWithID(id).Config.Stats[stats.Armor]; got != want {
			t.Errorf("%d has %.0f armor, want %.0f", id, got, want)
		}
	}
}

func TestGymExportIsReadStrictly(t *testing.T) {
	data, err := gymEncounterFiles.ReadFile("gym_encounters/battalion.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, change := range [][2]string{{`"level"`, `"weather": 1, "level"`}, {`"school": "fire"`, `"school": "mist"`}, {`"archer": [`, `"ghost": [`}, {`"version": 2`, `"version": 1`}, {`"phase": "v1"`, `"phase": "v9"`}, {`"target": "tank"`, `"target": "pet"`}} {
		changed := strings.Replace(string(data), change[0], change[1], 1)
		if changed == string(data) {
			t.Fatalf("%s is not in the export", change[0])
		}
		if _, err := parseGymEncounter([]byte(changed)); err == nil {
			t.Errorf("an export with %s was accepted", change[1])
		}
	}
}
