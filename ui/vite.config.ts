import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: '../src/Deezerto.App/wwwroot',
    emptyOutDir: true,
    sourcemap: false,
  },
});
