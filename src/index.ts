import {lstatSync, readdirSync, statSync, type Stats} from 'node:fs';
import {lstat, readdir, stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

/** Return this from a matcher to end the search immediately. */
export const findUpStop: unique symbol = Symbol('findUpStop');

export type Match = string | typeof findUpStop | undefined;
export type Matcher = (directory: string) => Match | Promise<Match>;
export type SyncMatcher = (directory: string) => Match;
export type PathType = 'file' | 'directory' | 'both';

export interface Options {
	/** Directory to start from. Default: `process.cwd()`. */
	readonly cwd?: URL | string;
	/** Last directory to search. Default: the filesystem root. */
	readonly stopAt?: URL | string;
	/** Kind of entry to match. Default: `'file'`. */
	readonly type?: PathType;
	/** Let symbolic links match the type of their target. Default: `true`. */
	readonly allowSymlinks?: boolean;
	/** Maximum matches for `findUpMultiple`. */
	readonly limit?: number;
}

export interface FindDownOptions {
	readonly cwd?: URL | string;
	/** Directory levels to descend below `cwd`. Default: `1`. */
	readonly depth?: number;
	readonly type?: PathType;
	readonly allowSymlinks?: boolean;
	/** Default: `'breadth'`, which finds the shallowest match first. */
	readonly strategy?: 'breadth' | 'depth';
}

type Query = {type: PathType; allowSymlinks: boolean};

const toPath = (value: URL | string | undefined): string =>
	value instanceof URL ? fileURLToPath(value) : value ?? '';

function toQuery({type = 'file', allowSymlinks = true}: {type?: PathType; allowSymlinks?: boolean}): Query {
	if (type !== 'file' && type !== 'directory' && type !== 'both') {
		throw new Error(`Invalid type specified: ${type}`);
	}

	return {type, allowSymlinks};
}

function matchesType(stats: Stats, type: PathType): boolean {
	return (type !== 'directory' && stats.isFile()) || (type !== 'file' && stats.isDirectory());
}

async function locate(directory: string, names: readonly string[], query: Query): Promise<string | undefined> {
	// Sequential, so the order of `names` decides between several matches.
	for (const name of names) {
		const candidate = path.resolve(directory, name);
		try {
			const stats = await (query.allowSymlinks ? stat : lstat)(candidate);
			if (matchesType(stats, query.type)) {
				return candidate;
			}
		} catch {
			// Missing or unreadable entries are simply not matches.
		}
	}

	return undefined;
}

function locateSync(directory: string, names: readonly string[], query: Query): string | undefined {
	for (const name of names) {
		const candidate = path.resolve(directory, name);
		try {
			const stats = (query.allowSymlinks ? statSync : lstatSync)(candidate);
			if (matchesType(stats, query.type)) {
				return candidate;
			}
		} catch {
			// Missing or unreadable entries are simply not matches.
		}
	}

	return undefined;
}

/** Yields `cwd` and each parent up to `stopAt` or the filesystem root. */
function * ancestors(options: Options): Generator<string> {
	let directory = path.resolve(toPath(options.cwd));
	const stopAt = path.resolve(directory, toPath(options.stopAt) || path.parse(directory).root);

	while (true) {
		yield directory;
		const parent = path.dirname(directory);
		if (directory === stopAt || parent === directory) {
			return;
		}

		directory = parent;
	}
}

type NameOrMatcher<M> = string | readonly string[] | M;

export async function findUpMultiple(name: NameOrMatcher<Matcher>, options: Options = {}): Promise<string[]> {
	const query = toQuery(options);
	const limit = options.limit ?? Number.POSITIVE_INFINITY;
	const matches: string[] = [];

	for (const directory of ancestors(options)) {
		let names: readonly string[];
		if (typeof name === 'function') {
			const result = await name(directory);
			if (result === findUpStop) {
				break;
			}

			names = result ? [result] : [];
		} else {
			names = typeof name === 'string' ? [name] : name;
		}

		const found = await locate(directory, names, query);
		if (found !== undefined) {
			matches.push(found);
		}

		if (matches.length >= limit) {
			break;
		}
	}

	return matches;
}

export function findUpMultipleSync(name: NameOrMatcher<SyncMatcher>, options: Options = {}): string[] {
	const query = toQuery(options);
	const limit = options.limit ?? Number.POSITIVE_INFINITY;
	const matches: string[] = [];

	for (const directory of ancestors(options)) {
		let names: readonly string[];
		if (typeof name === 'function') {
			const result = name(directory);
			if (result === findUpStop) {
				break;
			}

			names = result ? [result] : [];
		} else {
			names = typeof name === 'string' ? [name] : name;
		}

		const found = locateSync(directory, names, query);
		if (found !== undefined) {
			matches.push(found);
		}

		if (matches.length >= limit) {
			break;
		}
	}

	return matches;
}

export async function findUp(name: NameOrMatcher<Matcher>, options: Options = {}): Promise<string | undefined> {
	return (await findUpMultiple(name, {...options, limit: 1}))[0];
}

export function findUpSync(name: NameOrMatcher<SyncMatcher>, options: Options = {}): string | undefined {
	return findUpMultipleSync(name, {...options, limit: 1})[0];
}

type Pending = {directory: string; depth: number};

function prepareDown(name: string | readonly string[], options: FindDownOptions) {
	return {
		names: typeof name === 'string' ? [name] : name,
		query: toQuery(options),
		maxDepth: Math.max(0, options.depth ?? 1),
		depthFirst: options.strategy === 'depth',
		queue: [{directory: path.resolve(toPath(options.cwd)), depth: 0}] as Pending[],
	};
}

/**
 * Adds a directory's subdirectories to the work list. Depth-first pushes them to
 * the front (keeping their order), breadth-first appends them.
 */
function enqueue(
	queue: Pending[],
	parent: Pending,
	entries: Array<{name: string; isDirectory(): boolean}>,
	depthFirst: boolean,
): void {
	const children = entries
		.filter((entry) => entry.isDirectory())
		.map((entry) => ({directory: path.join(parent.directory, entry.name), depth: parent.depth + 1}));

	if (depthFirst) {
		queue.unshift(...children);
	} else {
		queue.push(...children);
	}
}

export async function findDown(
	name: string | readonly string[],
	options: FindDownOptions = {},
): Promise<string | undefined> {
	const {names, query, maxDepth, depthFirst, queue} = prepareDown(name, options);

	for (let next = queue.shift(); next; next = queue.shift()) {
		const found = await locate(next.directory, names, query);
		if (found !== undefined) {
			return found;
		}

		if (next.depth < maxDepth) {
			try {
				enqueue(queue, next, await readdir(next.directory, {withFileTypes: true}), depthFirst);
			} catch {
				// Skip directories that cannot be read.
			}
		}
	}

	return undefined;
}

export function findDownSync(name: string | readonly string[], options: FindDownOptions = {}): string | undefined {
	const {names, query, maxDepth, depthFirst, queue} = prepareDown(name, options);

	for (let next = queue.shift(); next; next = queue.shift()) {
		const found = locateSync(next.directory, names, query);
		if (found !== undefined) {
			return found;
		}

		if (next.depth < maxDepth) {
			try {
				enqueue(queue, next, readdirSync(next.directory, {withFileTypes: true}), depthFirst);
			} catch {
				// Skip directories that cannot be read.
			}
		}
	}

	return undefined;
}
