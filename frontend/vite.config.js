import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The dev server proxies all /api requests to the FastAPI backend on :5055,
// so the frontend can call relative URLs and there are no CORS surprises.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5055',
        changeOrigin: true,
      },
    },
  },
})
