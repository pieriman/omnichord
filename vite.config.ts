import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base ensures GitHub Pages subpaths (/repo-name/) work cleanly
  base: './',
  plugins: [react(), tailwindcss()],
});
