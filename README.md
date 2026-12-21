# @slimkit/find-up

> Find files and directories by walking up parent directories. A zero-dependency, drop-in replacement for [`find-up`](https://github.com/sindresorhus/find-up) 8.

- **Zero runtime dependencies**
- Works with both `require()` (CommonJS) and `import` (ESM) — `find-up` itself is ESM only
- Full TypeScript types included
- Same named exports — swap the import and go

## Install

```sh
npm install @slimkit/find-up
```

## Usage

```js
import {findUp, findUpSync} from '@slimkit/find-up';

await findUp('package.json');                 //=> '/home/ada/project/package.json'
findUpSync(['.eslintrc', 'package.json']);    // first name wins within a directory
await findUp('.git', {type: 'directory'});
```

CommonJS:

```js
const {findUp} = require('@slimkit/find-up');
```

## API

| Function | Returns |
| --- | --- |
| `findUp(name \| names \| matcher, options?)` | The nearest match, or `undefined`. |
| `findUpMultiple(name \| names \| matcher, options?)` | Every match, nearest first. |
| `findDown(name \| names, options?)` | The first match below `cwd`, or `undefined`. |

Each has a `Sync` variant. A matcher receives a directory and returns a path, `undefined` to keep going, or `findUpStop` to end the search.

### `findUp` options

| Option | Default | Description |
| --- | --- | --- |
| `cwd` | `process.cwd()` | Start directory (string or `file:` URL). |
| `stopAt` | filesystem root | Last directory to search. |
| `type` | `'file'` | `'file'`, `'directory'` or `'both'`. |
| `allowSymlinks` | `true` | Let links match the type of their target. |
| `limit` | unlimited | Maximum matches for `findUpMultiple`. |

### `findDown` options

`cwd`, `type`, `allowSymlinks`, plus `depth` (default `1`) and `strategy` (`'breadth'` or `'depth'`). Symlinked directories are not descended into.

## Differences from `find-up`

- When `stopAt` is not an ancestor of `cwd`, the search ends at the filesystem root (`find-up` 8.0.0 keeps looping).
- Also works with `require()` and on Node.js 18.

## Development

```sh
npm install
npm run build
npm run typecheck
npm test
npm run test:pack
```

## License

MIT
