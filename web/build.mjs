import { cp, mkdir } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
await build({
  entryPoints: { app: 'app.mjs', worker: 'worker.mjs', maker: 'maker.mjs' },
  outdir: 'dist',
  bundle: true,
  minify: true,
  target: ['safari16.4', 'chrome110', 'firefox115'],
  format: 'iife',
});
