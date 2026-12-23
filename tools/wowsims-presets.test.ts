// Writes js/data/wowsims-presets.js and js/data/wowsims-rotations.js: every preset wowsims saves with its specs (gear
// sets, talents, rotations, settings, encounters and one-click builds). It loads wowsims' own spec definitions, so
// nothing is parsed by hand. It is a Vitest file because that is how wowsims resolves its modules and SIML files:
//   cp tools/wowsims-presets.test.ts ../forever/ui/ && cd ../forever
//   npm ci && make go-to-ts bin/wowsimcli   (or: go build -o bin/wowsimcli ./cmd/wowsimcli)
//   OUT=<this repo>/js/data npx vitest run --project vm ui/wowsims-presets.test.ts && rm ui/wowsims-presets.test.ts
import { execSync } from 'node:child_process';
import fs from 'node:fs';

import { Debuffs, IndividualBuffs, PartyBuffs, RaidBuffs } from '@generated/proto/buffs';
import { ConsumesSpec, Encounter, EquipmentSpec, ItemSwap, Race } from '@generated/proto/common';
import { SavedRotation } from '@generated/proto/ui';
import { it } from 'vitest';

const modules = import.meta.glob('./specs/*/*/spec.ts');
const presetModules = import.meta.glob('./specs/*/*/presets.ts');
const json = (type: any, value: any) => (value ? type.toJson(value) : undefined);
const raceName = (race: any) => (race ? Race[race] : undefined);
// Leaves out what is undefined or an empty list, so the files only state what wowsims does.
const lean = (o: any) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));

const gearOf = (g: any) => g && lean({ name: g.name, group: g.group, placeholder: g.devOnly || undefined, items: json(EquipmentSpec, g.gear)?.items });
const settingsOf = (s: any, name = s.name) =>
	lean({
		name,
		race: raceName(s.race),
		profession1: s.playerOptions?.profession1 || undefined,
		profession2: s.playerOptions?.profession2 || undefined,
		raidBuffs: json(RaidBuffs, s.raidBuffs),
		partyBuffs: json(PartyBuffs, s.partyBuffs),
		buffs: json(IndividualBuffs, s.buffs),
		debuffs: json(Debuffs, s.debuffs),
		consumables: json(ConsumesSpec, s.consumables),
		enableItemSwap: s.playerOptions?.enableItemSwap || undefined,
		itemSwap: json(ItemSwap, s.playerOptions?.itemSwap),
	});
// The fight around an encounter; its targets' stats stay wowsims' own.
const encounterOf = (e: any) => {
	const encounter = json(Encounter, e?.encounter);
	if (!encounter) return undefined;
	const targets = (encounter.targets || []).map((t: any) => lean({ name: t.name, mobType: t.mobType, creatureFamily: t.creatureFamily }));
	return lean({ name: e.name, duration: encounter.duration, targets, zoneId: encounter.zoneId, areaTypes: encounter.areaTypes, timeOfDay: encounter.timeOfDay, season: encounter.season, inWater: encounter.inWater });
};

it('writes the preset files', async () => {
	const presets: any = {};
	const rotations: any = {};
	for (const [path, load] of Object.entries(modules)) {
		const id = path.split('/').slice(2, 4).join('/');
		const def: any = ((await load()) as any).default;
		const { presets: p, defaults: d } = def;
		// A priority list by its name. "Simple" rotations are options wowsims turns into one of these: null.
		const lists: any = {};
		const rotationOf = (r: any) => {
			const rotation = json(SavedRotation, r?.rotation)?.rotation;
			if (!rotation?.priorityList?.length || rotation.type !== 'TypeAPL') return undefined;
			const same = Object.keys(lists).find(name => JSON.stringify(lists[name]) === JSON.stringify(rotation));
			if (same) return same;
			const name = lists[r.name] ? `${r.name} (build)` : r.name;
			lists[name] = rotation;
			return name;
		};
		const names = p.rotations.map(rotationOf).filter(Boolean);
		const defaults = settingsOf(
			{ race: d.other?.race, raidBuffs: d.raidBuffs, partyBuffs: d.partyBuffs, buffs: d.individualBuffs, debuffs: d.debuffs, consumables: d.consumables, playerOptions: d.other },
			'Default',
		);
		// A gear set a spec defines but does not list yet (the healer priest's pre-raid set) comes along as a placeholder.
		const module: any = await presetModules[path.replace('spec.ts', 'presets.ts')]?.();
		const unlisted = Object.values(module || {}).filter((g: any) => g?.gear?.items && !g.talents && !p.gear.some((o: any) => o.group === g.group && o.name === g.name));
		const settings = [defaults, ...(p.settings || []).map((s: any) => settingsOf(s))];
		presets[id] = lean({
			gear: [...p.gear.map(gearOf), ...unlisted.map((g: any) => ({ ...gearOf(g), placeholder: true }))],
			talents: p.talents.map((t: any) => ({ name: t.name, talents: t.data.talentsString })),
			rotations: names,
			settings: settings.filter((s, i) => !settings.slice(0, i).some(o => JSON.stringify({ ...o, name: '' }) === JSON.stringify({ ...s, name: '' }))),
			encounters: (p.encounters || []).map(encounterOf).filter(Boolean),
			builds: (p.builds || [])
				.map((b: any) => ({
					...lean({ name: b.name, group: b.group, items: gearOf(b.gear)?.items, talents: b.talents?.data?.talentsString, rotation: rotationOf(b.rotation), settings: b.settings && settingsOf(b.settings, b.name) }),
				}))
				.filter((b: any) => b.talents),
		});
		if (Object.keys(lists).length) rotations[id] = lists;
	}
	const sha = execSync('git rev-parse --short=7 HEAD').toString().trim();
	const write = (file: string, name: string, what: string, data: any) =>
		fs.writeFileSync(
			`${process.env.OUT}/${file}`,
			`// ${what}, by its ui/specs folder.\n// Generated by tools/wowsims-presets.test.ts from wowsims ${sha}; do not edit by hand.\nexport const ${name} = {\n${Object.entries(data)
				.map(([k, v]) => `  '${k}': ${JSON.stringify(v)},`)
				.join('\n')}\n};\n`,
		);
	write('wowsims-presets.js', 'WOWSIMS_PRESETS', 'The presets wowsims saves with each sim: gear sets, talents, settings, encounters and builds', presets);
	write('wowsims-rotations.js', 'WOWSIMS_ROTATIONS', 'The priority lists among them, by name (loaded when one is picked)', rotations);
}, 300000);
