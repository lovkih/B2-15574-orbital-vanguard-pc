import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    // PlayCanvas 2.25.0 WebGL engine (~2.18 MB raw / ~562 kB gzip) is isolated into its own vendor chunk.
    // Starter scaffold code itself is ~5.6 kB raw / ~2.5 kB gzip; threshold raised above engine chunk size intentionally.
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks: {
          playcanvas: ['playcanvas']
        }
      }
    }
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true
  }
});
