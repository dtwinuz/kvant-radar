import { resolve } from 'node:path';

export default {
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700,
    rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), maktab: resolve(import.meta.dirname, 'maktab/index.html') } },
  },
};
