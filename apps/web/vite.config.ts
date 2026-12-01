import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { BUILD_ID, spendwiseServiceWorker } from './service-worker/plugin'

export default defineConfig({
  plugins: [react(), tailwindcss(), spendwiseServiceWorker()],
  define: {
    // Read by route-chunk.ts. `build-id.json` in the same build carries the
    // same value, so a page can see whether the server moved on.
    __SPENDWISE_BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    // Keep the chart and data libraries out of the entry chunk so the first
    // paint does not download the whole dashboard bundle.
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          data: ['@tanstack/react-query', '@supabase/supabase-js'],
        },
      },
    },
  },
})
