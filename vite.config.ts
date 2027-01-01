import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Writes sw.js with the list of built files, so that the app works offline after one visit. */
function serviceWorker(): Plugin {
  let out = '';
  return {
    name: 'zbll-service-worker',
    apply: 'build',
    configResolved: (config) => {
      out = join(config.root, config.build.outDir);
    },
    closeBundle: () => {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => relative(out, join(f.parentPath, f.name)).replaceAll('\\', '/'))
        .sort();
      const template = readFileSync('build/sw.js', 'utf8');
      const hash = createHash('sha256').update(template);
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
      const listed = files.filter((f) => f !== 'index.html');
      writeFileSync(
        join(out, 'sw.js'),
        template.replace('__VERSION__', `zbll-lab-${hash.digest('hex').slice(0, 12)}`).replace('__FILES__', JSON.stringify(listed)),
      );
    },
  };
}

// Relative addresses, so that the built app can live in any folder of a site.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker()],
  build: { license: { fileName: 'licenses/packages.md' } },
  server: { port: 5180, strictPort: true },
  preview: { port: 5180, strictPort: true },
  // Some tests check every algorithm, which takes a while on a slow machine.
  test: { testTimeout: 30_000 },
});
