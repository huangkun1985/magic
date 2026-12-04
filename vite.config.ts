import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // The web edition is served from a sub-folder (https://<user>.github.io/<repo>/): relative asset
  // paths work there and anywhere else without knowing the repo name.
  base: mode === 'web' ? './' : '/',
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8787' },
  },
}));
