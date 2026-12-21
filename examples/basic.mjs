import path from 'node:path';
import {findUp, findUpMultiple, findUpStop, findDown} from '@slimkit/find-up';

console.log(await findUp('package.json'));
console.log(await findUpMultiple(['.gitignore', '.npmrc']));
console.log(await findUp('.git', {type: 'directory'}));

// Stop at the first node_modules boundary.
console.log(await findUp((directory) =>
	path.basename(directory) === 'node_modules' ? findUpStop : 'tsconfig.json'));

// Find the nearest ancestor that contains a given file in a direct child.
console.log(await findUp((directory) => findDown('index.ts', {cwd: directory, depth: 1})));
