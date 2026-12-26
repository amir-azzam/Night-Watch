import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('./client'),
  publicDir: here('./public'),
  build: { outDir: here('./dist/client'), emptyOutDir: true, chunkSizeWarningLimit: 2000 },
  // shared/data/heroes.ts imports ../characters/heroes.json, one level above game/
  server: { fs: { allow: [here('..')] } },
});
