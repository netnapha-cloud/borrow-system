import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // build ออกไปที่โฟลเดอร์หลัก เพื่อให้คัดลอกลง htdocs แล้วใช้งานได้เลย
  build: { outDir: '..', emptyOutDir: false, chunkSizeWarningLimit: 900 },
  server: {
    proxy: {
      '/api': { target: 'http://localhost/borrow-system', changeOrigin: true },
      '/uploads': { target: 'http://localhost/borrow-system', changeOrigin: true },
    },
  },
})
