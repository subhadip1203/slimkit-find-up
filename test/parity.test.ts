import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import * as original from 'find-up';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import * as slim from '../src/index.js';

let root: string;
let cwd: string;

beforeAll(() => {
	root = mkdtempSync(path.join(tmpdir(), 'slimkit-find-up-'));
	const files = [
		'marker', 'a/marker', 'a/other', 'a/b/c/leaf',
		'a/down/x/target', 'a/down/y/z/deep', 'a/down/y/target',
	];
	for (const file of files) {
		const full = path.join(root, file);
		mkdirSync(path.dirname(full), {recursive: true});
		writeFileSync(full, '');
	}

	cwd = path.join(root, 'a/b/c');
});

afterAll(() => rmSync(root, {recursive: true, force: true}));

const cases: Array<[string, any, () => Record<string, unknown>]> = [
	['one name', 'marker', () => ({})],
	['ordered names', ['other', 'marker'], () => ({})],
	['missing', 'does-not-exist-anywhere', () => ({stopAt: root})],
	['directory', 'b', () => ({type: 'directory', stopAt: root})],
	['both', 'b', () => ({type: 'both', stopAt: root})],
	['directory as file', 'b', () => ({stopAt: root})],
	['relative stopAt', 'marker', () => ({stopAt: '..'})],
	['relative path name', 'down/x/target', () => ({stopAt: root})],
	['limit', 'marker', () => ({limit: 1, stopAt: root})],
	['URL cwd', 'marker', () => ({cwd: pathToFileURL(path.join(root, 'a'))})],
];

describe('findUp parity', () => {
	for (const [title, name, options] of cases) {
		it(title, async () => {
			const settings = {cwd, stopAt: root, ...options()};
			const expected = await original.findUpMultiple(name, settings);
			expect(await slim.findUpMultiple(name, settings)).toEqual(expected);
			expect(slim.findUpMultipleSync(name, settings)).toEqual(expected);
			expect(await slim.findUp(name, settings)).toBe(await original.findUp(name, settings));
			expect(slim.findUpSync(name, settings)).toBe(original.findUpSync(name, settings));
		});
	}

	it('supports matchers and findUpStop', async () => {
		const matcher = (directory: string) => {
			if (directory === path.join(root, 'a')) {
				return 'marker';
			}

			return path.basename(directory) === 'b' ? directory : undefined;
		};

		const settings = {cwd, stopAt: root, type: 'both'} as const;
		expect(slim.findUpMultipleSync(matcher, settings)).toEqual(original.findUpMultipleSync(matcher, settings));
		expect(await slim.findUpMultiple(async (d) => matcher(d), settings))
			.toEqual(await original.findUpMultiple(async (d) => matcher(d), settings));

		const visited: string[] = [];
		expect(slim.findUpSync((directory) => {
			visited.push(directory);
			return slim.findUpStop;
		}, {cwd})).toBeUndefined();
		expect(visited).toEqual([cwd]);
	});

	it('terminates when stopAt is not an ancestor', async () => {
		const options = {cwd, stopAt: path.join(root, 'elsewhere')};
		expect(slim.findUpMultipleSync('no-such-file-zzz', options)).toEqual([]);
		expect(await slim.findUp('no-such-file-zzz', options)).toBeUndefined();
	});

	it('rejects an invalid type', async () => {
		await expect(slim.findUp('marker', {type: 'link' as never})).rejects.toThrow('Invalid type');
		expect(() => slim.findDownSync('marker', {type: 'link' as never})).toThrow('Invalid type');
	});
});

describe('findDown parity', () => {
	const variants = [
		{depth: 0}, {depth: 1}, {depth: 2}, {depth: 5},
		{depth: 5, strategy: 'depth'}, {depth: 5, type: 'both'},
	] as const;

	for (const variant of variants) {
		it(JSON.stringify(variant), async () => {
			for (const name of ['target', 'deep', 'marker', ['nope', 'other'], 'y']) {
				const options = {cwd: path.join(root, 'a'), ...variant};
				const expected = await original.findDown(name, options);
				expect(await slim.findDown(name, options)).toBe(expected);
				expect(slim.findDownSync(name, options)).toBe(original.findDownSync(name, options));
			}
		});
	}
});
