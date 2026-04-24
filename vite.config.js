import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import pkg from './package.json' with { type: 'json' }

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    // 供 src/analytics.js 读取应用版本
    __APP_VERSION__: JSON.stringify(pkg.version || '0.0.0'),
  },
  server: {
    host: '0.0.0.0',  // 允许局域网访问
    port: 5173,
  },
})
