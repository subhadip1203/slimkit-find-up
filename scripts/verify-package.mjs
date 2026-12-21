// Packs the package, installs the tarball into an empty project, and loads it
// through both require() and import. Run after `npm run build`.
import {execSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const root = process.cwd();
const {name, peerDependencies = {}} = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const dir = mkdtempSync(join(tmpdir(), 'slimkit-pack-'));
const run = (command, cwd = dir) => execSync(command, {cwd, encoding: 'utf8', stdio: 'pipe'});

try {
	const tarball = run(`npm pack --silent --pack-destination "${dir}"`, root).trim().split('\n').pop();
	writeFileSync(join(dir, 'package.json'), '{"private":true}');
	const peers = Object.entries(peerDependencies).map(([peer, range]) => `"${peer}@${range}"`);
	run(`npm install --no-audit --no-fund "${join(dir, tarball)}" ${peers.join(' ')}`);

	writeFileSync(join(dir, 'check.cjs'), `
		const assert = require('node:assert');
		const cjs = require('${name}');
		import('${name}').then((esm) => {
			const named = Object.keys(esm).filter((key) => key !== 'default');
			for (const key of named) assert.ok(key in cjs, 'missing from require(): ' + key);
			console.log('require() and import OK:', Object.keys(esm).sort().join(', '));
		});
	`);
	process.stdout.write(run('node check.cjs'));
} finally {
	rmSync(dir, {recursive: true, force: true});
}
