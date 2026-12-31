import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { build } from 'esbuild';

// The suites are independent and simulate many days, so they run side by side.
const suites = ['city', 'city-scene', 'city-growth', 'city-balance', 'city-expansion'];
await mkdir('.cache', { recursive: true });
await build({ entryPoints: suites.map(name => `tests/${name}.test.ts`), outdir: '.cache', outExtension: { '.js': '.mjs' }, bundle: true, platform: 'node', format: 'esm', logLevel: 'warning' });
const results = await Promise.all(suites.map(name => new Promise(resolve => {
  let output = ''; const child = spawn(process.execPath, [`.cache/${name}.test.mjs`]);
  child.stdout.on('data', data => { output += data; }); child.stderr.on('data', data => { output += data; });
  child.on('close', code => { process.stdout.write(output); resolve(code); });
})));
if (results.some(code => code !== 0)) process.exit(1);
