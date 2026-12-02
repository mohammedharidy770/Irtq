import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

const rootDir = import.meta.dirname;

export default defineConfig(() => {
  return {
    plugins: [
      {
        name: 'copy-static-pwa-and-data-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          if (!fs.existsSync(distDir)) return;

          const foldersToCopy = ['data', 'assets'];
          for (const folder of foldersToCopy) {
            const src = path.resolve(rootDir, folder);
            const dest = path.resolve(distDir, folder);
            if (fs.existsSync(src)) {
              fs.cpSync(src, dest, { recursive: true, force: true });
            }
          }

          const filesToCopy = ['manifest.json', 'service-worker.js'];
          for (const file of filesToCopy) {
            const src = path.resolve(rootDir, file);
            const dest = path.resolve(distDir, file);
            if (fs.existsSync(src)) {
              fs.copyFileSync(src, dest);
            }
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        input: {
          index: path.resolve(rootDir, 'index.html'),
          surah: path.resolve(rootDir, 'surah.html'),
          prayers: path.resolve(rootDir, 'prayers.html'),
          tasmee3: path.resolve(rootDir, 'tasmee3.html'),
          adhkar: path.resolve(rootDir, 'adhkar.html'),
          adhkarDetails: path.resolve(rootDir, 'adhkar-details.html'),
          achievements: path.resolve(rootDir, 'achievements.html'),
          settings: path.resolve(rootDir, 'settings.html'),
          favorites: path.resolve(rootDir, 'favorites.html'),
          notes: path.resolve(rootDir, 'notes.html'),
        },
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
