// Writes js/data/wowsims-consumables.js: what wowsims' consumable picker offers each spec, in its order. It runs wowsims'
// own picker rules on its own spec definitions and database, so no rule is copied by hand. Run it like
// tools/wowsims-presets.test.ts (which see):
//   cp tools/wowsims-consumables.test.ts ../forever/ui/ && cd ../forever && npm ci && make ui/generated/proto/api.ts
//   OUT=<this repo>/js/data npx vitest run --project vm ui/wowsims-consumables.test.ts && rm ui/wowsims-consumables.test.ts
import { execSync } from 'node:child_process';
import fs from 'node:fs';

import { iconEnumValues } from '@features/inputs/icon_input_values';
import { consumeConfigs } from '@features/settings/components/ConsumesPicker/utils';
import { HandType, Profession, WeaponType } from '@generated/proto/common';
import i18n from '@i18n/config';
import { Database } from '@sim/proto/database';
import { consumableOrderOf, orderedByEp } from '@sim/settings/consumables';
import { makeIndividualSim, serveRealDatabase } from '@testing/sim/individual_sim';
import { it, vi } from 'vitest';

import english from '../assets/locales/en/translation.json';

vi.mock('@sim/workers/worker_pool', async () => (await import('@testing/sim/worker_pool')).idleWorkerPool());

const modules = import.meta.glob('./specs/*/*/spec.ts');

it('writes the consumables file', async () => {
	serveRealDatabase();
	i18n.addResourceBundle('en', 'translation', english, true, true);
	const specs: any = {};
	const used = new Set<number>();
	for (const [path, load] of Object.entries(modules)) {
		const def: any = ((await load()) as any).default;
		const { player } = await makeIndividualSim({ spec: def.spec, config: def });
		player.setEpWeights(def.defaults.epWeights);
		// Every profession: which one an item needs goes in the file, for the trainer to ask of your character.
		vi.spyOn(player, 'hasProfession').mockReturnValue(true);
		const db = Database.getSync();
		const configs: any = consumeConfigs(player, db);
		const keep = (ids: number[]) => (ids.forEach(id => used.add(id)), ids);
		const offered = (config: any): number[] =>
			keep(config.values(player).filter((v: any) => v.value && (!v.showWhen || v.showWhen(player))).map((v: any) => v.value));
		// The imbues of every kind of weapon a hand can hold; the trainer keeps those that fit yours.
		const forAnyWeapon = (config: any): number[] => {
			const found = new Set<number>();
			for (const weaponType of Object.values(WeaponType).filter(v => typeof v === 'number') as WeaponType[])
				for (const handType of [HandType.HandTypeOneHand, HandType.HandTypeTwoHand, HandType.HandTypeMainHand, HandType.HandTypeOffHand]) {
					const spy = vi.spyOn(player, 'getEquippedItem').mockReturnValue({ item: { weaponType, handType } } as any);
					offered(config).forEach(id => found.add(id));
					spy.mockRestore();
				}
			return config.values(player).map((v: any) => v.value).filter((id: number) => found.has(id));
		};
		const toggles = (list: any[]): number[] =>
			keep(orderedByEp(list.filter(t => t.showWhen(player)), (t: any) => t.consumable, consumableOrderOf(player)).map((t: any) => t.consumable.id));
		// The elixir and scroll slots by the stat they give, as ConsumesPicker's byStat: each stat's exclusive groups in
		// turn, and a stat the database has one elixir or scroll of is a toggle, after the lists.
		const byStat = new Map<string, any[]>();
		for (const c of [...configs.elixirs, ...configs.scrolls]) byStat.set(c.tooltip, [...(byStat.get(c.tooltip) || []), c]);
		const stats: any[] = [];
		const sole: number[] = [];
		for (const [label, group] of byStat) {
			const all = group.flatMap(c => iconEnumValues(c, player).map((v: any) => v.value));
			const ids = group.flatMap(offered);
			if (!ids.length) continue;
			if (all.length === 1) sole.push(ids[0]);
			else stats.push([label, ids, [...new Set(all.map(id => db.getConsumable(id)?.groupKey).filter(Boolean))]]);
		}
		const named = (list: any[]) =>
			list.map(c => [c.tooltip, offered(c), [db.getConsumable(c.values(player)[1].value)?.groupKey]]).filter(([, ids]: any) => ids.length);
		// Every food, and the ones another beats at everything (hidden until "Show all food").
		const food = offered(configs.food);
		const { sim } = player;
		sim.setFilters({ ...sim.getFilters(), showAllFood: true });
		const allFood = offered(configs.food);
		sim.setFilters({ ...sim.getFilters(), showAllFood: false });
		specs[path.split('/').slice(2, 4).join('/')] = {
			offensive: offered(configs.offensivePotion),
			defensive: offered(configs.defensivePotion),
			resource: offered(configs.resourcePotion),
			conjured: offered(configs.conjured),
			flask: offered(configs.flask),
			stats,
			sole,
			food,
			moreFood: allFood.filter(id => !food.includes(id)),
			chili: configs.dragonbreathChili ? toggles([configs.dragonbreathChili]) : [],
			foodGroups: named(configs.foodGroups),
			explosive: offered(configs.explosive),
			explosiveExtras: toggles(configs.explosiveExtras),
			imbue: forAnyWeapon(configs.mhImbue),
			weaponImbue: forAnyWeapon(configs.mhWeaponImbue),
			offImbue: forAnyWeapon(configs.ohImbue),
			offWeaponImbue: forAnyWeapon(configs.ohWeaponImbue),
			holidayGroups: named(configs.holidayGroups),
			holiday: toggles(configs.holiday),
			miscGroups: named(configs.miscGroups),
			misc: [...toggles(configs.miscOffensive), ...toggles(configs.miscDefensive)],
		};
	}
	// What the picker asks of an item: the profession it needs, the weapons its enchant goes on (the client's masks), and
	// its exclusive group (one pick of a group counts).
	const info: any = {};
	for (const c of Database.getSync().getConsumables()) {
		if (!used.has(c.id) && !c.groupKey) continue;
		const o: any = {};
		if (c.requiredProfession) o.prof = [Profession[c.requiredProfession], c.reqProfRank];
		if (c.weaponSubclassMask) o.weapons = c.weaponSubclassMask;
		if (c.weaponInventoryTypeMask) o.hands = c.weaponInventoryTypeMask;
		if (c.groupKey) o.group = c.groupKey;
		if (Object.keys(o).length) info[c.id] = o;
	}
	const sha = execSync('git rev-parse --short=7 HEAD').toString().trim();
	const lines = (o: any) => Object.entries(o).map(([k, v]) => `  '${k}': ${JSON.stringify(v)},`).join('\n');
	fs.writeFileSync(
		`${process.env.OUT}/wowsims-consumables.js`,
		`// What wowsims' consumable picker offers each spec (by its ui/specs folder), best first by the spec's stat weights.\n// Generated by tools/wowsims-consumables.test.ts from wowsims ${sha}; do not edit by hand.\nexport const WOWSIMS_CONSUMABLES = {\n${lines(specs)}\n};\n// What an item asks: prof (profession, rank), weapons and hands (the masks of the weapons it goes on), group (one counts).\nexport const CONSUMABLE_INFO = {\n${lines(info)}\n};\n`,
	);
}, 300000);
