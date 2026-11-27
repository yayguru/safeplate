import { execSync } from 'node:child_process';
import { build } from 'esbuild';
execSync('node tools/gen-assets.mjs', { stdio: 'inherit' });
await build({ entryPoints: ['worker/src/index.ts'], bundle: true, format: 'esm', target: 'es2022', outfile: 'release/worker.js', minify: false, platform: 'neutral', mainFields: ['module', 'main'] });
console.log('bundled release/worker.js');
