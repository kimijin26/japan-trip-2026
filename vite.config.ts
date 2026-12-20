import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Dev-only plugin that serves `private/seed-data.json` ONLY during `vite dev`.
 * Production builds (`vite build`) NEVER bundle any personal itinerary data.
 */
function devOnlyLocalSeedPlugin(): Plugin {
  return {
    name: 'dev-only-local-seed',
    configureServer(server) {
      server.middlewares.use('/__local-seed.json', (_req, res) => {
        const seedPath = path.resolve(__dirname, 'private/seed-data.json');
        if (!fs.existsSync(seedPath)) {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: 'private/seed-data.json not found' }));
          return;
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(fs.readFileSync(seedPath, 'utf-8'));
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), devOnlyLocalSeedPlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
});
